export const MAX_AUDIO_SECONDS=30;
export const VOICE_SAMPLE_RATE=24000;
export const MAX_WAVE_BYTES=44+VOICE_SAMPLE_RATE*2*MAX_AUDIO_SECONDS;
export type WaveInfo=Readonly<{sampleRate:16000|24000;samples:number;seconds:number}>;
// A deliberately narrow, metadata-free RIFF profile shared by capture and server.
export function inspectPcmWave(bytes:Uint8Array):WaveInfo|null{
  if(bytes.byteLength<44||bytes.byteLength>MAX_WAVE_BYTES)return null;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tag=(offset:number,value:string)=>[...value].every((character,index)=>view.getUint8(offset+index)===character.charCodeAt(0));
  if(!tag(0,'RIFF')||!tag(8,'WAVE')||!tag(12,'fmt ')||!tag(36,'data')||view.getUint32(4,true)!==bytes.length-8||view.getUint32(16,true)!==16)return null;
  const rate=view.getUint32(24,true),size=view.getUint32(40,true);
  if(view.getUint16(20,true)!==1||view.getUint16(22,true)!==1||![16000,24000].includes(rate)||view.getUint32(28,true)!==rate*2||view.getUint16(32,true)!==2||view.getUint16(34,true)!==16||size!==bytes.length-44||size%2)return null;
  const samples=size/2,seconds=samples/rate;
  return seconds>=.15&&seconds<=MAX_AUDIO_SECONDS?{sampleRate:rate as 16000|24000,samples,seconds}:null;
}
export function encodePcmWave(samples:Float32Array,rate:16000|24000=VOICE_SAMPLE_RATE):Uint8Array{
  if(![16000,24000].includes(rate)||samples.length<rate*.15||samples.length>rate*MAX_AUDIO_SECONDS)throw new Error('Recording duration is out of bounds');
  const bytes=new Uint8Array(44+samples.length*2),view=new DataView(bytes.buffer);
  const tag=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  tag(0,'RIFF');view.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){
    if(!Number.isFinite(samples[i]))throw new Error('Recording contains invalid samples');
    const sample=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,Math.round(sample*(sample<0?32768:32767)),true);
  }
  return bytes;
}
