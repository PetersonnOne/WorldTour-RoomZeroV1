import test from 'node:test';
import assert from 'node:assert/strict';
import {encodePcmWave,inspectPcmWave} from '../src/audio/pcm-wave.ts';
import {decodeWaveInput,MetaTranscription,TranscriptionUnavailable} from '../server/transcription.ts';
test('voice accepts bounded mono PCM and rejects forged type, duration, metadata and remote media',()=>{
  const wave=encodePcmWave(new Float32Array(24000));assert.equal(inspectPcmWave(wave)?.seconds,1);
  assert.ok(decodeWaveInput(Buffer.from(wave).toString('base64')));
  assert.equal(decodeWaveInput(Buffer.from(encodePcmWave(new Float32Array(24000*30))).toString('base64'))?.length,1440044);
  for(const offset of [0,4,8,12,16,20,22,24,28,32,34,36,40]){const bad=wave.slice();bad[offset]^=1;assert.equal(inspectPcmWave(bad),null);}
  assert.equal(decodeWaveInput('https://example.com/audio.wav'),null);assert.equal(decodeWaveInput('data:audio/wav;base64,'+Buffer.from(wave).toString('base64')),null);
  assert.throws(()=>encodePcmWave(new Float32Array(24000*31)));
  assert.throws(()=>encodePcmWave(new Float32Array(24000).fill(NaN)));
});
test('transcription is separately disabled and enforces fixed routing, bounded output and privacy preferences',async()=>{
  const saved={enabled:process.env.ROOM_ZERO_ENABLE_PAID_AI,voice:process.env.ROOM_ZERO_ENABLE_VOICE,key:process.env.OPENROUTER_API_KEY},original=globalThis.fetch;
  process.env.ROOM_ZERO_ENABLE_PAID_AI='true';process.env.OPENROUTER_API_KEY='unit-test-placeholder';process.env.ROOM_ZERO_ENABLE_VOICE='false';
  let calls=0;globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://openrouter.ai/api/v1/audio/transcriptions');const body=JSON.parse(String(options?.body));assert.equal(body.model,'meta/muse-voice-transcribe-1.0');assert.deepEqual(body.provider,{data_collection:'deny'});assert.ok(decodeWaveInput(body.input_audio.data));return new Response(JSON.stringify({text:'What should I inspect?'}));};
  const provider=new MetaTranscription(),context={sessionId:'test',revision:0,requestId:'clip',signal:AbortSignal.timeout(2000),timeoutMs:2000};
  try{
    await assert.rejects(provider.transcribe(encodePcmWave(new Float32Array(24000)),context));assert.equal(calls,0);
    process.env.ROOM_ZERO_ENABLE_VOICE='true';assert.equal(await provider.transcribe(encodePcmWave(new Float32Array(24000)),context),'What should I inspect?');assert.equal(calls,1);
    globalThis.fetch=async()=>new Response(JSON.stringify({text:'x'.repeat(1001)}));await assert.rejects(provider.transcribe(encodePcmWave(new Float32Array(24000)),context));
    globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:'Unsupported audio format'}}),{status:400});
    await assert.rejects(provider.transcribe(encodePcmWave(new Float32Array(24000)),context),error=>error instanceof TranscriptionUnavailable&&error.status===400&&error.category==='audio-format'&&!error.message.includes('Unsupported'));
  }finally{globalThis.fetch=original;for(const [name,value] of Object.entries({ROOM_ZERO_ENABLE_PAID_AI:saved.enabled,ROOM_ZERO_ENABLE_VOICE:saved.voice,OPENROUTER_API_KEY:saved.key})){if(value===undefined)delete process.env[name];else process.env[name]=value;}}
});
