import {randomBytes,createHash} from 'node:crypto';
import {WorldTourSession} from '../src/application/world-tour-session.ts';
import {PROFILE_IDS,type ProfileId} from '../src/case/tour-content.ts';
import {exactKeys,parseCommand,parseTourCommand} from '../src/case/command-validation.ts';
import {MAX_EVENTS,type SavedEvent} from '../src/application/journey-checkpoint.ts';
import {guideStatements,authoredGuide} from '../src/case/guide-content.ts';
import {selectStatement} from './dialogue.ts';
import {decodeWaveInput,MetaTranscription} from './transcription.ts';
import {inspectPcmWave} from '../src/audio/pcm-wave.ts';
import type {TranscriptionProvider} from '../src/providers/contracts.ts';

type Reply={status:number;body:unknown};
type Turn={revision:number;requestId:string;statementId:number;mode:'authored'|'meta-selected'|'authored-fallback'};
type Transcript={revision:number;requestId:string;text:string};
type Session={id:string;journey:WorldTourSession;revision:number;expires:number;requests:number;aiAttempts:number;audioSeconds:number;busy:boolean;last?:{id:string;hash:string;base:number;revision:number};turns:Map<string,{hash:string;reply:Turn}>;voiceTurns:Map<string,{hash:string;revision:number;reply?:Transcript}>};
export class JourneyService{
  private sessions=new Map<string,Session>();
  private paidAttempts=0;
  private choose:typeof selectStatement;
  private transcription:TranscriptionProvider;
  constructor(selector:typeof selectStatement=selectStatement,transcription:TranscriptionProvider=new MetaTranscription()){this.choose=selector;this.transcription=transcription;}
  async handle(path:string,authorization:string|undefined,input:Record<string,unknown>,signal:AbortSignal):Promise<Reply>{
    const reply=(status:number,body:unknown):Reply=>({status,body});
    const now=Date.now();for(const [token,session] of this.sessions)if(session.expires<now&&!session.busy)this.sessions.delete(token);
    if(path==='/api/journey/session'){
      if(!exactKeys(input,['profile'])||!PROFILE_IDS.includes(input.profile as ProfileId))return reply(400,{error:'Invalid profile'});
      if(this.sessions.size>=100)return reply(429,{error:'Local session limit reached'});
      const token=randomBytes(32).toString('hex'),journey=new WorldTourSession();journey.reset(input.profile as ProfileId);
      this.sessions.set(token,{id:randomBytes(16).toString('hex'),journey,revision:0,expires:now+1800000,requests:0,aiAttempts:0,audioSeconds:0,busy:false,turns:new Map(),voiceTurns:new Map()});
      return reply(201,{token,revision:0});
    }
    const session=this.sessions.get(/^Bearer [a-f0-9]{64}$/.test(authorization??'')?authorization!.slice(7):'');
    if(!session)return reply(401,{error:'Session expired'});
    if(session.busy)return reply(409,{error:'Turn in progress'});
    if(++session.requests>120)return reply(429,{error:'Local session request limit reached'});
    if(!Number.isSafeInteger(input.revision)||(input.revision as number)<0)return reply(400,{error:'Invalid revision'});
    session.expires=now+1800000;
    if(path==='/api/journey/sync'){
      if(!exactKeys(input,['revision','requestId','events'])||typeof input.requestId!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(input.requestId)||!Array.isArray(input.events)||input.events.length<1||input.events.length>128)return reply(400,{error:'Invalid event batch'});
      const hash=createHash('sha256').update(JSON.stringify(input.events)).digest('hex');
      if(session.last?.id===input.requestId){
        return session.last.hash===hash&&session.last.base===input.revision?reply(200,{revision:session.last.revision}):reply(409,{error:'Request identity conflict'});
      }
      if(input.revision!==session.revision)return reply(409,{error:'Stale revision'});
      if(session.journey.eventCount+input.events.length>MAX_EVENTS)return reply(429,{error:'Local journey history limit reached'});
      const events:SavedEvent[]=[];
      for(const event of input.events){
        if(!event||typeof event!=='object'||Array.isArray(event)||!exactKeys(event,['target','command']))return reply(400,{error:'Invalid event'});
        const command=event.target==='case'?parseCommand(event.command):event.target==='tour'?parseTourCommand(event.command):null;
        if(!command)return reply(400,{error:'Invalid command'});
        events.push({target:event.target,command} as SavedEvent);
      }
      const candidate=session.journey.fork();
      for(const event of events){const result=event.target==='tour'?candidate.dispatch(event.command):candidate.investigate(event.command);if(!result.accepted)return reply(422,{error:'Event does not follow the current case rules'});}
      session.journey=candidate;const base=session.revision;session.revision++;
      session.last={id:input.requestId,hash,base,revision:session.revision};return reply(200,{revision:session.revision});
    }
    if(path==='/api/journey/transcribe'){
      if(!exactKeys(input,['revision','requestId','audio'])||typeof input.requestId!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(input.requestId))return reply(400,{error:'Invalid recording request'});
      if(process.env.ROOM_ZERO_ENABLE_PAID_AI!=='true'||process.env.ROOM_ZERO_ENABLE_VOICE!=='true')return reply(503,{error:'Voice is disabled; use a preset or typed question'});
      if(input.revision!==session.revision)return reply(409,{error:'Stale revision'});
      const wav=decodeWaveInput(input.audio);if(!wav)return reply(400,{error:'Expected a short mono PCM WAV recording'});
      const hash=createHash('sha256').update(wav).digest('hex');
      const previous=session.voiceTurns.get(input.requestId);
      if(previous)return previous.hash!==hash||previous.revision!==input.revision?reply(409,{error:'Recording identity conflict'}):previous.reply?reply(200,previous.reply):reply(409,{error:'Recording already processed; no retry was charged'});
      const seconds=inspectPcmWave(wav)!.seconds;
      if(session.aiAttempts>=20||session.audioSeconds+seconds>180)return reply(429,{error:'Local voice session limit reached'});
      // Keep hashes for deduplication, but only the newest transcript in memory.
      for(const receipt of session.voiceTurns.values())delete receipt.reply;
      const receipt:{hash:string;revision:number;reply?:Transcript}={hash,revision:session.revision};session.voiceTurns.set(input.requestId,receipt);
      session.busy=true;session.aiAttempts++;session.audioSeconds+=seconds;
      try{
        const text=await this.transcription.transcribe(wav,{sessionId:session.id,revision:session.revision,requestId:input.requestId,signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),timeoutMs:10000});
        if(typeof text!=='string'||!text.trim()||text.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)||signal.aborted)throw new Error('Invalid transcript');
        const transcript:Transcript={revision:session.revision,requestId:input.requestId,text:text.trim()};receipt.reply=transcript;return reply(200,transcript);
      }catch{return reply(503,{error:'Voice turn did not complete; use a preset or typed question'});}
      finally{session.busy=false;}
    }
    if(path==='/api/journey/dialogue'){
      if(!exactKeys(input,['revision','requestId','question'])||typeof input.requestId!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(input.requestId)||typeof input.question!=='string'||!input.question.trim()||input.question.length>1000)return reply(400,{error:'Invalid question'});
      const hash=createHash('sha256').update(input.question).digest('hex');
      const previous=session.turns.get(input.requestId);
      if(previous)return previous.hash===hash&&previous.reply.revision===input.revision?reply(200,previous.reply):reply(409,{error:'Question identity conflict'});
      if(input.revision!==session.revision)return reply(409,{error:'Stale revision'});
      const statements=guideStatements(session.journey.state,session.journey.investigation.state),fallback=authoredGuide(input.question,statements);
      let selected=statements.findIndex(statement=>statement.text===fallback.text),mode:'authored'|'meta-selected'|'authored-fallback'='authored';
      session.busy=true;
      try{
        if(process.env.ROOM_ZERO_ENABLE_PAID_AI==='true'&&process.env.OPENROUTER_API_KEY?.trim()){
          if(this.paidAttempts>=100||session.aiAttempts>=20)mode='authored-fallback';
          else{this.paidAttempts++;session.aiAttempts++;try{const choice=await this.choose(input.question,statements.map(statement=>statement.text),AbortSignal.any([signal,AbortSignal.timeout(6000)]));if(!Number.isInteger(choice)||choice<0||choice>=statements.length)throw new Error('Invalid selection');selected=choice;mode='meta-selected';}catch{mode='authored-fallback';}}
        }
        const turn:Turn={revision:session.revision,requestId:input.requestId,statementId:selected,mode};session.turns.set(input.requestId,{hash,reply:turn});return reply(200,turn);
      }finally{session.busy=false;}
    }
    return reply(404,{error:'Not found'});
  }
}
