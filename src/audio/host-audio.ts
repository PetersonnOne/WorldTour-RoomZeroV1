import { RecordedSpeech } from '../providers/recorded-speech.js';
import { HOST_WELCOME } from '../application/compass-hints.js';

export const WELCOME = HOST_WELCOME;

type Note = Readonly<{
  pitch: number;
  endPitch?: number;
  offset: number;
  duration: number;
  volume: number;
  wave?: OscillatorType;
}>;

const CUES = {
  compass: [{pitch:830.61,endPitch:987.77,offset:0,duration:.11,volume:.025,wave:'triangle'}],
  record: [{pitch:659.25,offset:0,duration:.26,volume:.035}],
  proof: [{pitch:440,offset:0,duration:.26,volume:.065},{pitch:659.25,offset:.09,duration:.26,volume:.065}],
  portal: [{pitch:523.25,offset:0,duration:.26,volume:.065},{pitch:783.99,offset:.09,duration:.26,volume:.065}],
  vita: [
    {pitch:392,offset:0,duration:.18,volume:.045},
    {pitch:587.33,offset:.065,duration:.21,volume:.05},
    {pitch:880,offset:.13,duration:.28,volume:.043},
  ],
  lumen: [
    {pitch:810,endPitch:240,offset:0,duration:.085,volume:.08,wave:'triangle'},
    {pitch:245,endPitch:125,offset:0,duration:.075,volume:.035},
  ],
  freeze: [
    {pitch:287,endPitch:141,offset:0,duration:.145,volume:.056,wave:'triangle'},
    {pitch:1174.66,offset:.025,duration:.21,volume:.035},
    {pitch:1567.98,offset:.059,duration:.24,volume:.024},
  ],
  warning: [{pitch:329.63,offset:0,duration:.13,volume:.045,wave:'triangle'},{pitch:440,offset:.16,duration:.15,volume:.04,wave:'triangle'}],
  retry: [{pitch:277.18,endPitch:220,offset:0,duration:.14,volume:.025,wave:'triangle'}],
} satisfies Record<string, readonly Note[]>;

export class HostAudio {
  private speech = new RecordedSpeech();
  private context?: AudioContext;
  private effects?: GainNode;
  private enabled = false;
  private request?: AbortController;
  private score?: HTMLAudioElement;
  private playingScore = false;
  private musicEnabled = true;
  private effectsEnabled = true;
  private ducked = false;
  private mood: 'travel' | 'investigate' | 'danger' = 'travel';
  private action?: HTMLAudioElement;
  private mediaNodes=new WeakMap<HTMLAudioElement,MediaElementAudioSourceNode>();
  get soundEnabled(): boolean { return this.enabled; }
  get musicOn(): boolean { return this.musicEnabled; }
  get effectsOn(): boolean { return this.effectsEnabled; }

  toggleEffects(): void {
    this.effectsEnabled = !this.effectsEnabled;
    if (this.effects) this.effects.gain.value = Number(this.enabled && this.effectsEnabled);
  }

  duck(speaking: boolean): void { this.ducked = speaking; this.mix(); }

  setMood(mood: 'travel' | 'investigate' | 'danger'): void {
    this.mood = mood;
    this.mix();
  }

  toggleMusic(active: boolean): void {
    this.musicEnabled = !this.musicEnabled;
    this.syncMusic(active);
  }

  private mix(): void {
    const duck = this.ducked ? .18 : 1;
    if (this.score) this.score.volume = (this.mood === 'investigate' ? .11 : .22) * duck;
    if (this.action) this.action.volume = (this.mood === 'danger' ? .30 : this.mood === 'travel' ? .07 : 0) * duck;
  }

  toggleSound(active: boolean): void {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.unlockCues();
      if (!this.score) {
        this.score = new Audio(`${import.meta.env.BASE_URL}audio/room-zero-score.mp3`);
        this.score.loop = true;
        this.score.volume = .24;
        this.score.preload = 'none';
        this.action = new Audio(`${import.meta.env.BASE_URL}audio/room-zero-action.mp3`);
        this.action.loop = true;
        this.action.preload = 'none';
        this.mix();
      }
    }
    if (this.effects) this.effects.gain.value = Number(this.enabled && this.effectsEnabled);
    this.syncMusic(active);
  }

  syncMusic(active: boolean): void {
    const score=this.score;
    const play=this.enabled && this.musicEnabled && active;
    if (this.effects) this.effects.gain.value = Number(this.enabled && this.effectsEnabled && active);
    if (!score || play===this.playingScore) return;
    this.playingScore=play;
    if(play){
      void score.play().catch(() => undefined);
      void this.action?.play().catch(() => undefined);
    }else{
      score.pause();
      this.action?.pause();
    }
  }

  private unlockCues(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.effects = this.context.createGain();
        this.effects.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch {
      // Both interactions and captions remain available.
    }
  }

  async welcome(): Promise<boolean> {
    this.stopSpeech();
    if (this.speech.available()) {
      const request = new AbortController();
      this.request = request;
      const result = await this.speech.play(WELCOME, {
        sessionId: 'room-zero-intro', requestId: 'welcome', revision: 0,
        signal: request.signal, timeoutMs: 15000,
      });
      if (this.request === request) this.request = undefined;
      return result === 'spoken';
    }
    return false;
  }

  async announce(text:string):Promise<void> {
    this.stopSpeech();
    if(!this.enabled||!this.speech.available())return;
    const request=new AbortController();this.request=request;
    this.duck(true);
    try {await this.speech.play(text,{sessionId:'room-zero-events',requestId:'event',revision:0,signal:request.signal,timeoutMs:45000});}
    finally {if(this.request===request){this.request=undefined;this.duck(false);}}
  }

  recordingMix():{stream:MediaStream;tap:(audio:HTMLAudioElement)=>()=>void;close:()=>void} {
    this.unlockCues();
    const context=this.context,effects=this.effects;
    if(!context||!effects)throw Error('Audio recording unavailable');
    const output=context.createMediaStreamDestination();effects.connect(output);
    const tap=(audio:HTMLAudioElement)=>{
      let source=this.mediaNodes.get(audio);
      if(!source){source=context.createMediaElementSource(audio);source.connect(context.destination);this.mediaNodes.set(audio,source);}
      source.connect(output);
      return()=>{try{source!.disconnect(output);}catch{/* Already disconnected. */}};
    };
    const cleanup=[this.score,this.action].filter((audio):audio is HTMLAudioElement=>Boolean(audio)).map(tap);
    let closed=false;
    return {stream:output.stream,tap,close:()=>{if(closed)return;closed=true;try{effects.disconnect(output);}catch{/* Teardown. */}for(const close of cleanup)close();for(const track of output.stream.getTracks())track.stop();}};
  }

  chime(kind: keyof typeof CUES = 'portal', delay = 0): void {
    const {context,effects} = this;
    if (!this.enabled || context?.state !== 'running' || !effects) return;
    const start = context.currentTime + delay;
    const notes: readonly Note[] = CUES[kind];
    for (const cue of notes) {
      const time = start + cue.offset;
      const note = context.createOscillator();
      const gain = context.createGain();
      note.type = cue.wave ?? 'sine';
      note.frequency.setValueAtTime(cue.pitch, time);
      if (cue.endPitch) note.frequency.exponentialRampToValueAtTime(cue.endPitch, time + cue.duration);
      gain.gain.setValueAtTime(.001, time);
      gain.gain.exponentialRampToValueAtTime(cue.volume, time + Math.min(.03,cue.duration*.12));
      gain.gain.exponentialRampToValueAtTime(.001, time + cue.duration - .008);
      note.connect(gain).connect(effects);
      note.onended = () => { note.disconnect(); gain.disconnect(); };
      note.start(time);
      note.stop(time + cue.duration);
    }
  }

  stopSpeech(): void {
    this.request?.abort();
    this.request = undefined;
    this.speech.stop();
    this.duck(false);
  }

  dispose(): void {
    this.stopSpeech();
    this.score?.pause();
    this.score?.removeAttribute('src');
    this.score?.load();
    this.score=undefined;
    this.action?.pause();
    this.action?.removeAttribute('src');
    this.action?.load();
    this.action=undefined;
    this.effects?.disconnect();
    this.effects=undefined;
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
  }
}
