import test from 'node:test';
import assert from 'node:assert/strict';
import {PcmCapture,type CaptureState} from '../src/audio/pcm-capture.ts';
import {inspectPcmWave} from '../src/audio/pcm-wave.ts';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
test('release while permission is pending stops a late-granted microphone and never starts a recorder',async()=>{
  let release:(stream:MediaStream)=>void=()=>{},requested:()=>void=()=>{},stops=0,contexts=0;
  const pending=new Promise<MediaStream>(resolve=>{release=resolve;}),ready=new Promise<void>(resolve=>{requested=resolve;});
  const states:CaptureState[]=[],capture=new PcmCapture('/audio/capture-worklet.js',state=>states.push(state),()=>{}, {
    getStream:()=>{requested();return pending;},createContext:()=>{contexts++;throw new Error('Must not start');},createNode:()=>{throw new Error('Must not start');},
  });
  const starting=capture.start();await ready;assert.equal(await capture.stop(true),null);
  release({getTracks:()=>[{stop(){stops++;}}]} as unknown as MediaStream);
  assert.equal(await starting,false);assert.equal(stops,1);assert.equal(contexts,0);assert.deepEqual(states,['permission','idle']);
});
test('denied microphone permission falls back without an audio context or media request retry',async()=>{
  let calls=0;const states:CaptureState[]=[],capture=new PcmCapture('/audio/capture-worklet.js',state=>states.push(state),()=>{}, {
    getStream:async()=>{calls++;throw new Error('Denied');},createContext:()=>{throw new Error('Must not start');},createNode:()=>{throw new Error('Must not start');},
  });
  assert.equal(await capture.start(),false);assert.equal(calls,1);assert.deepEqual(states,['permission','unavailable']);assert.equal(await capture.stop(false),null);
});
test('a granted live track has a recording indicator during audio-graph setup and can be cancelled there',async()=>{
  let finish:()=>void=()=>{},entered:()=>void=()=>{},stops=0;
  const ready=new Promise<void>(resolve=>{entered=resolve;}),loading=new Promise<void>(resolve=>{finish=resolve;});
  const states:CaptureState[]=[],track={readyState:'live',stop(){stops++;this.readyState='ended';}};
  const context={sampleRate:24000,state:'running',audioWorklet:{addModule(){entered();return loading;}},async close(){this.state='closed';}};
  const capture=new PcmCapture('/audio/capture-worklet.js',state=>states.push(state),()=>{}, {getStream:async()=>({getTracks:()=>[track]}) as unknown as MediaStream,createContext:()=>context as unknown as AudioContext,createNode(){throw new Error('Cancelled before node creation');}});
  const start=capture.start();await ready;assert.equal(states.at(-1),'recording');await capture.stop(false);finish();
  assert.equal(await start,false);assert.equal(stops,1);assert.equal(states.at(-1),'idle');
});
test('release stops live tracks before delivering a bounded clip and closes audio resources once',async()=>{
  let stops=0,closes=0,ports=0;
  const track={readyState:'live',stop(){stops++;this.readyState='ended';}};
  const port={onmessage:null as ((event:{data:unknown})=>void)|null,postMessage(){assert.equal(track.readyState,'ended');this.onmessage?.({data:{done:true}});},close(){ports++;}};
  const context={sampleRate:24000,state:'running',audioWorklet:{async addModule(){}},destination:{},createMediaStreamSource(){return {connect(){}};},async resume(){},async close(){closes++;this.state='closed';}};
  const capture=new PcmCapture('/audio/capture-worklet.js',()=>{},()=>{}, {getStream:async()=>({getTracks:()=>[track]}) as unknown as MediaStream,createContext:()=>context as unknown as AudioContext,createNode:()=>({port,connect(){},disconnect(){}}) as unknown as AudioWorkletNode});
  assert.equal(await capture.start(),true);
  for(let i=0;i<12;i++)port.onmessage?.({data:{samples:new Float32Array(2048)}});
  const wave=await capture.stop(true);assert.ok(wave);assert.equal(inspectPcmWave(wave)?.samples,24576);assert.equal(stops,1);assert.equal(closes,1);assert.equal(ports,1);assert.equal(await capture.stop(false),null);
});
test('the shipped audio worklet cannot collect more than thirty seconds',async()=>{
  let Processor:any,total=0,limits=0;
  class Base{port={onmessage:(_event:unknown)=>{},postMessage(message:{samples?:Float32Array;limit?:boolean}){total+=message.samples?.length??0;if(message.limit)limits++;}};}
  runInNewContext(await readFile(new URL('../public/audio/capture-worklet.js',import.meta.url),'utf8'),{AudioWorkletProcessor:Base,Float32Array,registerProcessor(_name:string,constructor:unknown){Processor=constructor;}});
  const recorder=new Processor();for(let i=0;i<6000;i++)recorder.process([[new Float32Array(128)]]);
  assert.equal(total,24000*30);assert.equal(limits,1);assert.equal(recorder.process([[new Float32Array(128)]]),false);
});
