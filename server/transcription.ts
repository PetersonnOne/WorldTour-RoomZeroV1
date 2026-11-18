import type {TranscriptionProvider,RequestContext} from '../src/providers/contracts.ts';
import {inspectPcmWave,MAX_WAVE_BYTES} from '../src/audio/pcm-wave.ts';
import {reserveProviderAttempt} from './provider-budget.ts';
export class TranscriptionUnavailable extends Error{
  status:number;category:string;
  constructor(status:number,category:string){super('Transcription unavailable');this.status=status;this.category=category;}
}

export function decodeWaveInput(value:unknown):Uint8Array|null{
  if(typeof value!=='string'||value.length>Math.ceil(MAX_WAVE_BYTES/3)*4||!value.length||value.length%4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return null;
  const bytes=Buffer.from(value,'base64');if(bytes.toString('base64')!==value||!inspectPcmWave(bytes))return null;return bytes;
}
export class MetaTranscription implements TranscriptionProvider{
  readonly id='meta/muse-voice-transcribe-1.0';
  async transcribe(wav:Uint8Array,context:RequestContext):Promise<string>{
    const info=inspectPcmWave(wav),key=process.env.OPENROUTER_API_KEY?.trim();
    if(!info||!key||process.env.ROOM_ZERO_ENABLE_PAID_AI!=='true'||process.env.ROOM_ZERO_ENABLE_VOICE!=='true')throw new Error('Voice service disabled');
    context.signal.throwIfAborted();
    if(!reserveProviderAttempt(info.seconds))throw new Error('Local provider budget reached');
    const response=await fetch('https://openrouter.ai/api/v1/audio/transcriptions',{
      method:'POST',signal:AbortSignal.any([context.signal,AbortSignal.timeout(Math.max(1,Math.min(context.timeoutMs,10000)))]),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model:this.id,input_audio:{data:Buffer.from(wav).toString('base64'),format:'wav'},response_format:'json',provider:{data_collection:'deny'}}),
    });
    const reader=response.body?.getReader();if(!reader)throw new Error('Transcription missing');
    let size=0,text='';const decoder=new TextDecoder();
    try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>16384){await reader.cancel();throw new Error('Transcript response too large');}text+=decoder.decode(item.value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
    let result;try{result=JSON.parse(text);}catch{throw new TranscriptionUnavailable(response.status,'invalid-response');}
    if(!response.ok){
      const message=typeof result?.error?.message==='string'?result.error.message:'';
      const category=response.status===401?'authentication':response.status===402?'credit-limit':response.status===429?'rate-limit':response.status===404?'routing':/format|encoding|wav|sample/i.test(message)?'audio-format':/model|provider|route/i.test(message)?'model-routing':'request-or-provider';
      throw new TranscriptionUnavailable(response.status,category);
    }
    if(!result||typeof result.text!=='string'||result.text.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(result.text))throw new Error('Transcript out of bounds');
    const transcript=result.text.trim();if(!transcript)throw new Error('No speech recognised');return transcript;
  }
}
