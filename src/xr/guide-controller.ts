import type {UIKitMLAsset} from '@iwsdk/core';
import type {WorldTourSession} from '../application/world-tour-session.js';
import {subscribeGuideQuestions} from '../application/guide-questions.js';
import {guideStatements,authoredGuide,type GuideAction,type GuideReply} from '../case/guide-content.js';
import {GuideConnection} from '../providers/guide-connection.js';
import {PcmCapture,type CaptureState} from '../audio/pcm-capture.js';
import {RecordedSpeech} from '../providers/recorded-speech.js';
import type {SpeechPlaybackProvider} from '../providers/contracts.js';
type InputSide='left'|'right'|'both'|null;

export class GuideController{
  private connection=new GuideConnection();
  private active:AbortController|null=null;
  private capabilityActive:AbortController|null=null;
  private sequence=0;
  private opened=false;
  private online=false;
  private voiceAvailable=false;
  private voiceEnabled=false;
  private voiceHolding=false;
  private voiceSide:InputSide=null;
  private capture:PcmCapture;
  private readInputSide:()=>InputSide;
  private speech:SpeechPlaybackProvider=new RecordedSpeech();
  private listenEnabled=false;
  private cleanup:(()=>void)[]=[];
  constructor(privatePanel:UIKitMLAsset,privateJourney:WorldTourSession,onOpen:(open:boolean)=>void,onAction:(action:GuideAction)=>void,readInputSide:()=>InputSide){
    this.panel=privatePanel;this.journey=privateJourney;this.onOpen=onOpen;this.onAction=onAction;
    this.readInputSide=readInputSide;
    this.capture=new PcmCapture(`${import.meta.env.BASE_URL}audio/capture-worklet.js`,state=>this.captureState(state),()=>{void this.releaseVoice();});
    this.bind('guide-toggle',()=>this.toggle());
    this.bind('guide-evidence',()=>{void this.ask('What evidence should I inspect?');});
    this.bind('guide-next',()=>{void this.ask('What should I test next?');});
    this.bind('guide-city',()=>{void this.ask('Tell me about this city and its sources.');});
    this.bind('guide-online',()=>{void this.setOnline(!this.online);});
    this.bind('guide-voice-toggle',()=>{
      this.cancel();
      if(!this.online||!this.voiceAvailable){this.captureState('unavailable');return;}
      this.voiceEnabled=!this.voiceEnabled;this.voiceLabel();
    });
    this.bind('guide-listen',()=>{
      this.cancel();
      if(!this.listenEnabled&&!this.speech.available()){this.panel.requireElementById('guide-voice-status').setProperties({text:'Sarah voice unavailable. Captions remain available.'});return;}
      this.listenEnabled=!this.listenEnabled;this.panel.requireElementById('guide-listen-label').setProperties({text:this.listenEnabled?'Read replies: on':'Read replies: off'});
      this.panel.requireElementById('guide-voice-status').setProperties({text:this.listenEnabled?'Sarah voice enabled for the next reply. Microphone stopped.':'Sarah voice off. Microphone stopped.'});
    });
    const held=this.panel.requireElementById('guide-voice-hold');
    const down=()=>{void this.beginVoice();},up=()=>{void this.releaseVoice();},cancel=()=>this.cancel();
    held.addEventListener('pointerdown',down);held.addEventListener('pointerup',up);held.addEventListener('pointercancel',cancel);
    window.addEventListener('pointerup',up);window.addEventListener('blur',cancel);
    const visibility=()=>{if(document.hidden)this.cancel();};document.addEventListener('visibilitychange',visibility);
    this.cleanup.push(()=>{held.removeEventListener('pointerdown',down);held.removeEventListener('pointerup',up);held.removeEventListener('pointercancel',cancel);window.removeEventListener('pointerup',up);window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',visibility);});
    this.cleanup.push(subscribeGuideQuestions(question=>{void this.ask(question);}));
    this.cleanup.push(this.journey.subscribe(()=>this.cancel()),this.journey.investigation.subscribe(()=>this.cancel()));
  }
  private panel:UIKitMLAsset;
  private journey:WorldTourSession;
  private onOpen:(open:boolean)=>void;
  private onAction:(action:GuideAction)=>void;
  toggle():void{this.setOpen(!this.opened);}
  close():void{this.setOpen(false);}
  cancel():void{const busy=Boolean(this.active)||this.voiceHolding;this.active?.abort();this.active=null;this.sequence++;this.voiceHolding=false;this.speech.stop();void this.capture.stop(false);if(busy)this.captureState('idle');}
  update(leftHeld:boolean,rightHeld:boolean):void{if(this.voiceHolding&&this.voiceSide&&!(this.voiceSide==='left'?leftHeld:rightHeld))void this.releaseVoice();}
  reset():void{this.cancel();this.connection.reset();this.onAction('none');this.close();this.panel.requireElementById('guide-answer').setProperties({text:'Ask about the evidence, your next step or the city context.'});this.panel.requireElementById('guide-question').setProperties({text:'Choose a question or use the browser text fallback.'});this.panel.requireElementById('guide-mode').setProperties({text:this.online?'Online selected. Authored fallback is available.':'Authored guide. No online model request.'});}
  dispose():void{this.cancel();this.capabilityActive?.abort();for(const cleanup of this.cleanup)cleanup();this.cleanup=[];}
  private setOpen(open:boolean):void{
    this.cancel();this.opened=open;this.onOpen(open);if(open)this.onAction('none');
    this.panel.requireElementById('guide-toggle-label').setProperties({text:open?'Close guide':'Talk / guide'});
  }
  private voiceLabel():void{this.panel.requireElementById('guide-voice-toggle-label').setProperties({text:this.voiceEnabled?'Allow voice: on':'Allow voice: off'});}
  private captureState(state:CaptureState):void{
    this.panel.requireElementById('guide-voice-status').setProperties({text:state==='recording'?'RECORDING / release to send / maximum 30 seconds':state==='permission'?'Awaiting microphone permission. Keep holding; release cancels.':state==='unavailable'?'Voice unavailable. Use a preset or typed question.':'Microphone stopped. No recording is saved.',backgroundColor:state==='recording'?'#7b342a':'#e4d4b1',color:state==='recording'?'#fff4de':'#253c49'});
  }
  private async setOnline(online:boolean):Promise<void>{
    this.capabilityActive?.abort();this.capabilityActive=null;
    this.cancel();this.online=online;this.voiceEnabled=false;this.voiceAvailable=false;this.voiceLabel();this.onAction('none');
    this.captureState('idle');
    this.panel.requireElementById('guide-answer').setProperties({text:'Ask about the evidence, your next step or the city context.'});
    this.panel.requireElementById('guide-online-label').setProperties({text:online?'Online AI: on':'Online AI: off'});
    this.panel.requireElementById('guide-mode').setProperties({text:online?'Online selected. Authored fallback remains available.':'Authored guide. Questions stay on this device.'});
    if(!online)return;
    const controller=new AbortController();this.capabilityActive=controller;
    try{const available=await this.connection.voiceAvailable(controller.signal);if(this.capabilityActive!==controller||controller.signal.aborted||!this.online)return;this.voiceAvailable=available;this.panel.requireElementById('guide-voice-status').setProperties({text:available?'Optional voice is available. Allow it, then hold the recording control.':'Voice is unavailable on this connection. Presets and typing still work.'});}
    catch{if(this.capabilityActive===controller&&!controller.signal.aborted)this.captureState('unavailable');}
    finally{if(this.capabilityActive===controller)this.capabilityActive=null;}
  }
  private async beginVoice():Promise<void>{
    if(!this.opened||!this.online||!this.voiceEnabled||!this.voiceAvailable){this.panel.requireElementById('guide-voice-status').setProperties({text:'Enable online mode and allow voice before holding this control.'});return;}
    const side=this.readInputSide();if(side==='both'){this.panel.requireElementById('guide-voice-status').setProperties({text:'Use one hand for the recording control.'});return;}
    this.cancel();this.voiceHolding=true;this.voiceSide=side;const sequence=this.sequence;
    const started=await this.capture.start();if(sequence===this.sequence&&!started)this.voiceHolding=false;
  }
  private async releaseVoice():Promise<void>{
    if(!this.voiceHolding)return;this.voiceHolding=false;const sequence=this.sequence;
    const wav=await this.capture.stop(true);if(sequence!==this.sequence||!this.opened||!this.online)return;
    if(!wav){this.panel.requireElementById('guide-voice-status').setProperties({text:'No usable recording. Hold to speak, or choose a preset.'});return;}
    const controller=new AbortController();this.active=controller;
    this.panel.requireElementById('guide-voice-status').setProperties({text:'Microphone stopped. Transcribing the explicit recording...'});
    try{const question=await this.connection.transcribe(wav,this.journey,controller.signal);if(sequence!==this.sequence||controller.signal.aborted)return;this.panel.requireElementById('guide-voice-status').setProperties({text:'Transcript received. Microphone stopped.'});await this.ask(question);}
    catch{if(sequence===this.sequence&&!controller.signal.aborted)this.captureState('unavailable');}
    finally{if(sequence===this.sequence)this.active=null;}
  }
  private async ask(question:string):Promise<void>{
    if(!this.opened)this.setOpen(true);
    this.cancel();const controller=new AbortController();this.active=controller;const sequence=this.sequence;
    const statements=guideStatements(this.journey.state,this.journey.investigation.state);
    this.panel.requireElementById('guide-question').setProperties({text:question.length>240?question.slice(0,240)+'...':question});
    this.panel.requireElementById('guide-answer').setProperties({text:this.online?'Checking the available records...':'Comparing the authored records...'});
    let reply:GuideReply;
    try{reply=this.online?await this.connection.ask(question,this.journey,controller.signal):authoredGuide(question,statements);}
    catch{if(controller.signal.aborted||sequence!==this.sequence)return;reply={...authoredGuide(question,statements),mode:'authored-fallback'};}
    if(controller.signal.aborted||sequence!==this.sequence||!this.opened)return;
    this.active=null;
    this.panel.requireElementById('guide-answer').setProperties({text:reply.text});
    this.panel.requireElementById('guide-mode').setProperties({text:reply.mode==='meta-selected'?'AI selected an authored reply using validated chapter context.':reply.mode==='authored-fallback'?'Authored fallback. The online guide did not complete this turn.':'Authored guide. No online model request.'});
    this.panel.requireElementById('guide-action').setProperties({text:reply.action==='show-emitter'?'Suggestion: inspect the highlighted emitter after closing the guide and resuming.':reply.action==='show-receiver'?'Suggestion: inspect the highlighted receiver after closing the guide and resuming.':reply.action==='show-source'?'Suggestion: review City stories and the linked browser field guide.':reply.action==='show-notebook'?'Suggestion: review the Notebook. Claims and proved conclusions stay separate.':'This reply does not change your evidence, equipment or completion.'});
    this.onAction(reply.action);
    if(this.listenEnabled){
      const reader=new AbortController();this.active=reader;
      this.panel.requireElementById('guide-voice-status').setProperties({text:'Sarah speaking / microphone stopped / captions stay visible.'});
      const result=await this.speech.play(reply.text,{sessionId:'local-playback',revision:this.journey.state.revision,requestId:crypto.randomUUID(),signal:reader.signal,timeoutMs:30000});
      if(sequence!==this.sequence||reader.signal.aborted||!this.opened)return;
      this.active=null;this.panel.requireElementById('guide-voice-status').setProperties({text:result==='unavailable'?'Sarah voice unavailable. Captions remain available.':'Sarah voice stopped. Microphone stopped.'});
    }
  }
  private bind(id:string,listener:()=>void):void{const element=this.panel.requireElementById(id);element.name=id;element.addEventListener('click',listener);this.cleanup.push(()=>element.removeEventListener('click',listener));}
}
