import type {SpeechPlaybackProvider,RequestContext} from './contracts.js';
type Outcome='spoken'|'cancelled'|'unavailable';
export type DeviceSpeechEnvironment={voices:()=>readonly SpeechSynthesisVoice[];utterance:(text:string)=>SpeechSynthesisUtterance;speak:(utterance:SpeechSynthesisUtterance)=>void;cancel:()=>void};
// Optional browser-reported local voices only. Never falls back to a remote voice.
export class DeviceSpeech implements SpeechPlaybackProvider{
  readonly id='device-local';
  private environment:DeviceSpeechEnvironment|null;
  private current:SpeechSynthesisUtterance|null=null;
  private finishCurrent:((outcome:Outcome)=>void)|null=null;
  constructor(environment?:DeviceSpeechEnvironment){
    this.environment=environment??(typeof window!=='undefined'&&'speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined'?{voices:()=>window.speechSynthesis.getVoices(),utterance:text=>new SpeechSynthesisUtterance(text),speak:utterance=>window.speechSynthesis.speak(utterance),cancel:()=>window.speechSynthesis.cancel()}:null);
  }
  private voice():SpeechSynthesisVoice|undefined{return this.environment?.voices().find(voice=>voice.localService&&/^en(?:-|$)/i.test(voice.lang));}
  available():boolean{try{return Boolean(this.voice());}catch{return false;}}
  async play(text:string,context:RequestContext):Promise<Outcome>{
    this.stop();if(context.signal.aborted)return 'cancelled';
    if(!text||text.length>700||!Number.isFinite(context.timeoutMs))return 'unavailable';
    let voice:SpeechSynthesisVoice|undefined;try{voice=this.voice();}catch{return 'unavailable';}
    const environment=this.environment;if(!voice||!environment)return 'unavailable';
    return new Promise<Outcome>(resolve=>{
      let utterance:SpeechSynthesisUtterance;try{utterance=environment.utterance(text);}catch{resolve('unavailable');return;}
      let settled=false,timer:ReturnType<typeof setTimeout>;
      const abort=()=>{if(this.current===utterance)this.stop();};
      const finish=(outcome:Outcome)=>{
        if(settled)return;settled=true;clearTimeout(timer);context.signal.removeEventListener('abort',abort);
        utterance.onend=null;utterance.onerror=null;
        if(this.current===utterance){this.current=null;this.finishCurrent=null;}
        resolve(outcome);
      };
      this.current=utterance;this.finishCurrent=finish;
      utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=1;utterance.volume=.8;
      utterance.onend=()=>finish('spoken');utterance.onerror=()=>finish('unavailable');
      context.signal.addEventListener('abort',abort,{once:true});
      timer=setTimeout(()=>{if(this.current===utterance)this.stop();},Math.max(1,Math.min(context.timeoutMs,30000)));
      try{environment.speak(utterance);}catch{finish('unavailable');try{environment.cancel();}catch{/* Preserve captions if the browser output queue fails. */}}
    });
  }
  stop():void{
    const finish=this.finishCurrent;if(!finish)return;finish('cancelled');
    try{this.environment?.cancel();}catch{/* Captions remain the complete fallback. */}
  }
}
