import {encodePcmWave,VOICE_SAMPLE_RATE} from './pcm-wave.ts';
export type CaptureState='idle'|'permission'|'recording'|'unavailable';
type Capture={closed:boolean;started:boolean;stream?:MediaStream;context?:AudioContext;node?:AudioWorkletNode;chunks:Float32Array[];samples:number;timer?:ReturnType<typeof setTimeout>;flushed:Promise<void>;flush:()=>void};
export type CaptureEnvironment={
  getStream:()=>Promise<MediaStream>;
  createContext:()=>AudioContext;
  createNode:(context:AudioContext)=>AudioWorkletNode;
};
export class PcmCapture{
  private active:Capture|null=null;
  private environment:CaptureEnvironment;
  private moduleUrl:string;
  private onState:(state:CaptureState)=>void;
  private onLimit:()=>void;
  constructor(moduleUrl:string,onState:(state:CaptureState)=>void,onLimit:()=>void,environment?:CaptureEnvironment){
    this.moduleUrl=moduleUrl;this.onState=onState;this.onLimit=onLimit;
    this.environment=environment??{
      getStream:()=>navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false}),
      createContext:()=>new AudioContext({sampleRate:VOICE_SAMPLE_RATE}),
      createNode:context=>new AudioWorkletNode(context,'room-zero-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}),
    };
  }
  async start():Promise<boolean>{
    void this.stop(false);
    let flush=()=>{};const flushed=new Promise<void>(resolve=>{flush=resolve;});
    const capture:Capture={closed:false,started:false,chunks:[],samples:0,flushed,flush};this.active=capture;this.onState('permission');
    try{
      const stream=await this.environment.getStream();
      if(this.active!==capture||capture.closed){for(const track of stream.getTracks())track.stop();return false;}
      capture.stream=stream;
      // A live browser track must have an indicator even while the graph warms.
      capture.timer=setTimeout(()=>{if(this.active===capture)this.onLimit();},30000);this.onState('recording');
      const context=this.environment.createContext();capture.context=context;
      if(context.sampleRate!==VOICE_SAMPLE_RATE||!context.audioWorklet)throw new Error('Required PCM capture unavailable');
      await context.audioWorklet.addModule(this.moduleUrl);
      if(this.active!==capture||capture.closed)return false;
      const node=this.environment.createNode(context);capture.node=node;
      node.port.onmessage=event=>{
        if(capture.closed)return;
        const message=event.data;
        if(message?.samples instanceof Float32Array){
          const chunk=message.samples;
          if(chunk.length>2048||capture.samples+chunk.length>VOICE_SAMPLE_RATE*30){void this.stop(false);this.onState('unavailable');return;}
          capture.chunks.push(chunk);capture.samples+=chunk.length;
        }
        if(message?.done)capture.flush();
        if(message?.limit&&this.active===capture)this.onLimit();
      };
      context.createMediaStreamSource(stream).connect(node);node.connect(context.destination);
      await context.resume();if(this.active!==capture||capture.closed)return false;
      capture.started=true;return true;
    }catch{
      if(this.active===capture){this.active=null;this.close(capture);this.onState('unavailable');}
      return false;
    }
  }
  async stop(deliver:boolean):Promise<Uint8Array|null>{
    const capture=this.active;if(!capture)return null;this.active=null;
    if(capture.timer)clearTimeout(capture.timer);
    for(const track of capture.stream?.getTracks()??[])track.stop();
    this.onState('idle');
    if(!deliver||!capture.started||!capture.node){this.close(capture);return null;}
    capture.node.port.postMessage('stop');
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      await Promise.race([capture.flushed,new Promise<void>(resolve=>{timer=setTimeout(resolve,300);})]);
      this.close(capture,false);
      const samples=new Float32Array(capture.samples);let cursor=0;
      for(const chunk of capture.chunks){samples.set(chunk,cursor);cursor+=chunk.length;}
      capture.chunks=[];
      return encodePcmWave(samples);
    }catch{return null;}
    finally{if(timer)clearTimeout(timer);this.close(capture);}
  }
  private close(capture:Capture,discard=true):void{
    if(!capture.closed){
      capture.closed=true;if(capture.timer)clearTimeout(capture.timer);
      for(const track of capture.stream?.getTracks()??[])if(track.readyState!=='ended')track.stop();
      if(capture.node){capture.node.port.onmessage=null;capture.node.port.close();capture.node.disconnect();}
      if(capture.context&&capture.context.state!=='closed')void capture.context.close().catch(()=>{});
    }
    if(discard)capture.chunks=[];
  }
}
