import type {WorldTourSession} from '../application/world-tour-session.js';
import {guideStatements,type GuideReply} from '../case/guide-content.ts';
import {exactKeys} from '../case/command-validation.ts';
import type {SavedEvent} from '../application/journey-checkpoint.js';
import {inspectPcmWave} from '../audio/pcm-wave.ts';
type Context={epoch:number;token:string;revision:number;cursor:number};

export class GuideConnection{
  private context:Context|null=null;
  private operation=0;
  private inFlight=false;
  reset():void{this.operation++;this.inFlight=false;this.context=null;}
  async voiceAvailable(signal:AbortSignal):Promise<boolean>{return (await this.request('health',undefined,signal)).voiceEnabled===true;}
  async ask(question:string,journey:WorldTourSession,callerSignal:AbortSignal):Promise<GuideReply>{
    const statements=guideStatements(journey.state,journey.investigation.state);
    return this.run(journey,callerSignal,async(context,signal)=>{
      const requestId=crypto.randomUUID();
      const result=await this.request('dialogue',{revision:context.revision,requestId,question},signal,context.token);
      if(!exactKeys(result,['revision','requestId','statementId','mode'])||result.revision!==context.revision||result.requestId!==requestId||!Number.isInteger(result.statementId)||!['authored','meta-selected','authored-fallback'].includes(result.mode as string))throw new Error('Invalid guide reply');
      const selected=statements[result.statementId as number];if(!selected)throw new Error('Unknown guide statement');
      return {text:selected.text,action:selected.action,mode:result.mode as GuideReply['mode']};
    });
  }
  async transcribe(wav:Uint8Array,journey:WorldTourSession,callerSignal:AbortSignal):Promise<string>{
    if(!inspectPcmWave(wav))throw new Error('Invalid recording');
    let binary='';for(let cursor=0;cursor<wav.length;cursor+=32768)binary+=String.fromCharCode(...wav.subarray(cursor,cursor+32768));
    const audio=btoa(binary);
    return this.run(journey,callerSignal,async(context,signal)=>{
      const requestId=crypto.randomUUID(),result=await this.request('transcribe',{revision:context.revision,requestId,audio},signal,context.token);
      if(!exactKeys(result,['revision','requestId','text'])||result.revision!==context.revision||result.requestId!==requestId||typeof result.text!=='string'||!result.text.trim()||result.text.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(result.text))throw new Error('Invalid transcript');
      return result.text.trim();
    });
  }
  private async run<T>(journey:WorldTourSession,callerSignal:AbortSignal,action:(context:Context,signal:AbortSignal)=>Promise<T>):Promise<T>{
    // One deadline covers session creation, every replay batch and the model turn.
    const signal=AbortSignal.any([callerSignal,AbortSignal.timeout(10000)]);
    if(!journey.historyComplete)throw new Error('Local history limit reached');
    const operation=++this.operation;if(this.inFlight)this.context=null;this.inFlight=true;
    const epoch=journey.epoch,tourRevision=journey.state.revision,caseRevision=journey.investigation.state.revision;
    const events=journey.eventLog;
    const unchanged=()=>{if(operation!==this.operation||signal.aborted||journey.epoch!==epoch||journey.state.revision!==tourRevision||journey.investigation.state.revision!==caseRevision)throw new Error('Journey changed');};
    try{
      if(!this.context||this.context.epoch!==epoch){
        const created=await this.request('session',{profile:journey.state.profile},signal);
        unchanged();
        if(!exactKeys(created,['token','revision'])||typeof created.token!=='string'||!/^[a-f0-9]{64}$/.test(created.token)||created.revision!==0)throw new Error('Invalid guide session');
        this.context={epoch,token:created.token,revision:0,cursor:0};
      }
      const context=this.context;
      while(context.cursor<events.length){
        const batch:SavedEvent[]=[];
        while(context.cursor+batch.length<events.length&&batch.length<128){
          const next:SavedEvent=events[context.cursor+batch.length];
          if(batch.length&&new TextEncoder().encode(JSON.stringify([...batch,next])).byteLength>7000)break;
          batch.push(next);
        }
        const result=await this.request('sync',{revision:context.revision,requestId:crypto.randomUUID(),events:batch},signal,context.token);
        unchanged();if(!exactKeys(result,['revision'])||result.revision!==context.revision+1)throw new Error('Invalid guide revision');
        context.revision=result.revision as number;context.cursor+=batch.length;
      }
      const result=await action(context,signal);unchanged();return result;
    }catch(error){if(operation===this.operation)this.context=null;throw error;}finally{if(operation===this.operation)this.inFlight=false;}
  }
  private async request(path:'session'|'sync'|'dialogue'|'transcribe'|'health',body:unknown,signal:AbortSignal,token?:string):Promise<Record<string,unknown>>{
    const controller=new AbortController(),abort=()=>controller.abort();
    if(signal.aborted)controller.abort();signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,10000);
    try{
      const headers:Record<string,string>={'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
      const response=await fetch(path==='health'?'/api/health':'/api/journey/'+path,{method:path==='health'?'GET':'POST',headers,body:JSON.stringify(body),signal:controller.signal,credentials:'omit',cache:'no-store'});
      if(!response.ok)throw new Error('Guide service unavailable');
      const reader=response.body?.getReader();if(!reader)throw new Error('Guide response missing');
      const decoder=new TextDecoder();let text='',size=0;
      try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>32768){await reader.cancel();throw new Error('Guide response too large');}text+=decoder.decode(item.value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
      const result=JSON.parse(text);if(!result||typeof result!=='object'||Array.isArray(result))throw new Error('Invalid guide response');return result;
    }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
  }
}
