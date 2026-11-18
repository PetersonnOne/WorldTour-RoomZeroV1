// Explicit bounded live check; the fixture is local synthetic speech, never a mic.
import {readFile,writeFile} from 'node:fs/promises';
import {encodePcmWave,inspectPcmWave} from '../src/audio/pcm-wave.ts';
import {MetaTranscription,TranscriptionUnavailable} from '../server/transcription.ts';
if(!process.argv.includes('--allow-paid'))throw new Error('Use --allow-paid for this bounded live check');
if(!process.env.OPENROUTER_API_KEY?.trim())throw new Error('Configure the ignored server-only .env first');
const ledgerPath='artifacts/meta-voice-evaluation-ledger.json';
let attempts=0;
try{const ledger=JSON.parse(await readFile(ledgerPath,'utf8'));if(!Number.isSafeInteger(ledger.attempts)||ledger.attempts<0)throw new Error('Invalid ledger');attempts=ledger.attempts;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
if(attempts>=2)throw new Error('The two-attempt voice smoke budget has been reached');
const source=await readFile('artifacts/voice-fixture-source.wav');
if(source.length<44||source.length>2_000_000||source.toString('ascii',0,4)!=='RIFF'||source.toString('ascii',8,12)!=='WAVE'||source.readUInt32LE(4)!==source.length-8)throw new Error('Expected the local bounded WAV fixture');
let format:Buffer|undefined,data:Buffer|undefined;
for(let cursor=12,chunks=0;cursor+8<=source.length&&chunks<100;chunks++){
  const name=source.toString('ascii',cursor,cursor+4),size=source.readUInt32LE(cursor+4),end=cursor+8+size;
  if(end>source.length)throw new Error('Invalid fixture chunk');
  if(name==='fmt '){if(format)throw new Error('Duplicate format');format=source.subarray(cursor+8,end);}
  if(name==='data'){if(data)throw new Error('Duplicate audio');data=source.subarray(cursor+8,end);}
  cursor=end+(size%2);
}
if(!format||format.length<16||format.readUInt16LE(0)!==1||format.readUInt16LE(2)!==1||format.readUInt32LE(4)!==24000||format.readUInt16LE(14)!==16||!data||data.length%2)throw new Error('Fixture must be mono PCM16 at 24 kHz');
const samples=new Float32Array(data.length/2);for(let i=0;i<samples.length;i++)samples[i]=data.readInt16LE(i*2)/32768;
const wave=encodePcmWave(samples),info=inspectPcmWave(wave)!;
process.env.ROOM_ZERO_ENABLE_PAID_AI='true';process.env.ROOM_ZERO_ENABLE_VOICE='true';
await writeFile(ledgerPath,JSON.stringify({attempts:attempts+1,limit:2},null,2));
const started=performance.now();
let report:Record<string,unknown>;
try{
  const text=await new MetaTranscription().transcribe(wave,{sessionId:'synthetic-smoke',revision:0,requestId:'synthetic-'+(attempts+1),signal:AbortSignal.timeout(10000),timeoutMs:10000});
  const passed=/inspect|examine/i.test(text)&&/next/i.test(text);
  report={status:passed?'passed':'review-needed',model:'meta/muse-voice-transcribe-1.0',fixture:'OS-generated synthetic English phrase; no microphone',expected:'What should I inspect next?',text,durationSeconds:info.seconds,elapsedMs:Math.round(performance.now()-started),attempt:attempts+1,limits:'one short fixture; two total attempts across reruns',billing:'Actual billed amount not returned by this adapter; not a 30-turn latency/quality evaluation'};
  if(!passed)process.exitCode=1;
}catch(error){
  report={status:'failed',model:'meta/muse-voice-transcribe-1.0',fixture:'local synthetic speech; no microphone',durationSeconds:info.seconds,elapsedMs:Math.round(performance.now()-started),attempt:attempts+1,reason:'Provider, timeout or bounded-output failure; no automatic retry',...(error instanceof TranscriptionUnavailable?{httpStatus:error.status,category:error.category}:{})};process.exitCode=1;
}
await writeFile('artifacts/meta-voice-live-evaluation.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
