import test from 'node:test';
import assert from 'node:assert/strict';
import {DeviceSpeech,type DeviceSpeechEnvironment} from '../src/providers/device-speech.ts';
const context=(signal:AbortSignal)=>({sessionId:'local',revision:0,requestId:'reply',signal,timeoutMs:1000});
test('device readout refuses remote-only voices and never starts synthesis without a local voice',async()=>{
  let calls=0;const playback=new DeviceSpeech({voices:()=>[{localService:false,lang:'en-US'} as SpeechSynthesisVoice],utterance:()=>{calls++;throw new Error('Must not create');},speak:()=>{calls++;},cancel:()=>{}});
  assert.equal(playback.available(),false);assert.equal(await playback.play('A permitted reply',context(new AbortController().signal)),'unavailable');assert.equal(calls,0);
});
test('cancelled or superseded readout cannot finish or cancel the next reply',async()=>{
  const spoken:SpeechSynthesisUtterance[]=[];let cancellations=0;
  const environment:DeviceSpeechEnvironment={voices:()=>[{localService:true,lang:'en-US'} as SpeechSynthesisVoice],utterance:text=>({text,onend:null,onerror:null}) as unknown as SpeechSynthesisUtterance,speak:utterance=>{spoken.push(utterance);},cancel:()=>{cancellations++;}};
  const playback=new DeviceSpeech(environment),firstController=new AbortController(),secondController=new AbortController();
  const first=playback.play('First reply',context(firstController.signal)),lateEnd=spoken[0].onend;
  const second=playback.play('Second reply',context(secondController.signal));assert.equal(await first,'cancelled');assert.equal(cancellations,1);
  lateEnd?.call(spoken[0],{} as SpeechSynthesisEvent);firstController.abort();assert.equal(cancellations,1);
  assert.equal(spoken[1].voice?.localService,true);spoken[1].onend?.call(spoken[1],{} as SpeechSynthesisEvent);assert.equal(await second,'spoken');
  const aborted=new AbortController();aborted.abort();assert.equal(await playback.play('Stale reply',context(aborted.signal)),'cancelled');assert.equal(spoken.length,2);
});


test('a browser output failure clears queued audio and keeps the captions fallback',async()=>{
  let cancellations=0;const playback=new DeviceSpeech({voices:()=>[{localService:true,lang:'en-US'} as SpeechSynthesisVoice],utterance:text=>({text}) as SpeechSynthesisUtterance,speak:()=>{throw new Error('Device failed');},cancel:()=>{cancellations++;}});
  assert.equal(await playback.play('A permitted reply',context(new AbortController().signal)),'unavailable');assert.equal(cancellations,1);playback.stop();assert.equal(cancellations,1);
});
