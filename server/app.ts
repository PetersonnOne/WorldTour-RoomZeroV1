import { createServer } from 'node:http';
import { randomBytes,timingSafeEqual } from 'node:crypto';
import { initialState, transition, type CaseState } from '../src/case/case-core.ts';
import { parseCommand } from './command-schema.ts';
import { selectStatement } from './dialogue.ts';
import { JourneyService } from './journey-service.ts';

type Session={state:CaseState; expires:number; requests:number; busy:boolean};
export function createApi(origin='https://localhost:8081',shutdownToken?:string) {
  if(shutdownToken&&!/^[a-f0-9]{64}$/.test(shutdownToken))throw new Error('Invalid development ownership token');
  const sessions=new Map<string,Session>();
  const rates=new Map<string,{until:number;count:number}>();
  const journeys=new JourneyService();
  // Hard per-process ceiling; public deployment requires durable accounting.
  let dialogueRequests=0;
  const reap=()=>{
    const now=Date.now();
    for(const [key,value] of sessions) if(value.expires<now) sessions.delete(key);
    for(const [key,value] of rates) if(value.until<now) rates.delete(key);
  };
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type','application/json');
    const reply=(code:number,value:unknown)=>{ if(res.destroyed||res.writableEnded)return;res.writeHead(code); res.end(JSON.stringify(value)); };
    reap();
    if(req.url==='/api/dev/shutdown'&&shutdownToken){
      const token=req.headers.authorization?.replace(/^Bearer /,'')??'';
      if(req.method!=='POST'||req.headers.origin!==origin||!/^Bearer [a-f0-9]{64}$/.test(req.headers.authorization??'')||token.length!==shutdownToken.length||!timingSafeEqual(Buffer.from(token),Buffer.from(shutdownToken))){reply(403,{error:'Request not allowed'});return;}
      res.once('finish',()=>{server.close();server.closeAllConnections();});reply(200,{stopped:true});return;
    }
    if(req.url==='/api/health' && req.method==='GET') { reply(200,{status:'ok',mode:'local-development',voiceEnabled:process.env.ROOM_ZERO_ENABLE_PAID_AI==='true'&&process.env.ROOM_ZERO_ENABLE_VOICE==='true'&&Boolean(process.env.OPENROUTER_API_KEY?.trim())}); return; }
    if(req.method!=='POST' || req.headers.origin!==origin) { reply(403,{error:'Request not allowed'}); return; }
    const ip=req.socket.remoteAddress ?? 'unknown';
    if(!rates.has(ip) && rates.size>=1000) { reply(429,{error:'Try again later'}); return; }
    const rate=rates.get(ip) ?? {until:Date.now()+60_000,count:0};
    rate.count++; rates.set(ip,rate);
    if(rate.count>60) { reply(429,{error:'Try again later'}); return; }
    if(req.headers['content-type']!=='application/json') { reply(415,{error:'JSON required'}); return; }
    let body:unknown;
    try {
      const chunks:Buffer[]=[]; let size=0;
      for await(const chunk of req) {
        const limit=req.url==='/api/journey/transcribe'?1920512:8192;
        size+=Buffer.byteLength(chunk); if(size>limit) { reply(413,{error:'Request too large'}); return; }
        chunks.push(Buffer.from(chunk));
      }
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch { reply(400,{error:'Invalid request'}); return; }
    if(!body || typeof body!=='object' || Array.isArray(body)) { reply(400,{error:'Object required'}); return; }
    const input=body as Record<string,unknown>;
    if(req.url?.startsWith('/api/journey/')){
      const cancellation=new AbortController();
      const cancel=()=>{if(!res.writableEnded)cancellation.abort();};res.once('close',cancel);
      try{const result=await journeys.handle(req.url,req.headers.authorization,input,cancellation.signal);reply(result.status,result.body);}
      catch{reply(503,{error:'Local guide unavailable'});}
      finally{res.removeListener('close',cancel);}
      return;
    }
    if(req.url==='/api/session') {
      if(Object.keys(input).length || sessions.size>=100) { reply(400,{error:'Cannot create session'}); return; }
      const token=randomBytes(32).toString('hex');
      sessions.set(token,{state:initialState(),expires:Date.now()+1_800_000,requests:0,busy:false});
      reply(201,{token,state:initialState()}); return;
    }
    const token=/^Bearer [a-f0-9]{64}$/.test(req.headers.authorization??'')?req.headers.authorization!.slice(7):'';
    const session=sessions.get(token);
    if(!session) { reply(401,{error:'Session expired'}); return; }
    if(session.busy) { reply(409,{error:'Turn in progress'}); return; }
    if(++session.requests>120) { reply(429,{error:'Session limit reached'}); return; }
    if(input.revision!==session.state.revision) { reply(409,{error:'Stale revision'}); return; }
    session.expires=Date.now()+1_800_000;
    if(req.url==='/api/action') {
      if(Object.keys(input).sort().join(',')!=='command,revision') { reply(400,{error:'Invalid action'}); return; }
      const command=parseCommand(input.command);
      if(!command) { reply(400,{error:'Invalid command'}); return; }
      const result=transition(session.state,command); session.state=result.state;
      reply(200,result); return;
    }
    if(req.url==='/api/dialogue') {
      if(Object.keys(input).sort().join(',')!=='question,revision' || typeof input.question!=='string' || input.question.length>1000) { reply(400,{error:'Invalid question'}); return; }
      if(session.state.paused || session.state.resolved) { reply(409,{error:'Investigation not active'}); return; }
      if(++dialogueRequests>100) { reply(429,{error:'Local evaluation limit reached'}); return; }
      const statements=session.state.proved
        ? ['Your reconstruction shows my closed-shutter account was wrong.','The matching logs require the shutter to have been open at 21:14.']
        : ['I said the shutter was closed at 21:14. Test that account against the instruments.','Show me what you can prove with the recorded pulse.'];
      session.busy=true;
      try {
        const selected=await selectStatement(input.question,statements,AbortSignal.timeout(6000));
        reply(200,{statement:statements[selected],revision:session.state.revision,mode:process.env.ROOM_ZERO_ENABLE_PAID_AI==='true' && process.env.OPENROUTER_API_KEY ? 'meta-selection' : 'authored'});
      } catch { reply(200,{statement:statements[0],revision:session.state.revision,mode:'authored-fallback'}); }
      finally { session.busy=false; }
      return;
    }
    reply(404,{error:'Not found'});
  });
  server.requestTimeout=15_000;
  server.headersTimeout=10_000;
  server.maxRequestsPerSocket=150;
  return server;
}
