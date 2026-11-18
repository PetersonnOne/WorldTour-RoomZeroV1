import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldTourSession } from '../src/application/world-tour-session.ts';
import { decodeCheckpoint, MAX_CHECKPOINT_BYTES } from '../src/application/journey-checkpoint.ts';
import { STOP_IDS } from '../src/case/tour-content.ts';
const instruments={shutter:{x:0,z:0,yaw:Math.PI/2},receiver:{x:.28,z:0,yaw:0}};
function solve(session:WorldTourSession){
  for(const stop of STOP_IDS){session.dispatch({type:'go',stop});session.dispatch({type:'interact'});}
  session.dispatch({type:'bank'});session.dispatch({type:'lab'});
  for(const evidence of ['emitter','shutter','receiver'] as const)session.investigate({type:'inspect',evidence});
  session.investigate({type:'time',value:1});session.investigate({type:'reconstruct',...instruments});
  session.investigate({type:'confront'});session.investigate({type:'deduce',theory:'shutter-open'});
}
test('local checkpoint restores genuine actions, journal, instruments and profile while paused',()=>{
  const source=new WorldTourSession();source.reset('writer');solve(source);
  const target=new WorldTourSession();assert.deepEqual(target.restore(source.checkpoint(instruments)),instruments);
  assert.equal(target.state.profile,'writer');assert.equal(target.state.banked,80);
  assert.equal(target.investigation.state.resolved,true);assert.equal(target.state.paused,true);
  assert.equal(target.journal.some(entry=>entry.id==='outcome'),true);
  assert.equal(target.dispatch({type:'tour'}).accepted,false);
  target.dispatch({type:'pause',value:false});target.dispatch({type:'tour'});
  assert.equal(target.dispatch({type:'depart'}).accepted,true);
});
test('invalid replay is atomic and cannot inject completion or duplicate rewards',()=>{
  const session=new WorldTourSession();session.dispatch({type:'interact'});
  const text=session.checkpoint(instruments),state=session.state,caseState=session.investigation.state;
  const duplicate=JSON.parse(text);duplicate.events.push({target:'tour',command:{type:'interact'}});
  assert.equal(session.restore(JSON.stringify(duplicate)),null);
  assert.equal(session.state,state);assert.equal(session.investigation.state,caseState);
  const forged=JSON.parse(text);forged.events.push({target:'case',command:{type:'deduce',theory:'shutter-open'}});
  assert.equal(session.restore(JSON.stringify(forged)),null);assert.equal(session.state,state);
  const rawFlag=JSON.parse(text);rawFlag.resolved=true;assert.equal(decodeCheckpoint(JSON.stringify(rawFlag)),null);
});
test('checkpoint syntax, chapter, nested keys and size are bounded',()=>{
  const session=new WorldTourSession(),original=JSON.parse(session.checkpoint(instruments));
  for(const mutate of [
    (v:any)=>{v.chapter='future-city';},(v:any)=>{v.version=2;},
    (v:any)=>{v.events=[{target:'tour',command:{type:'bank',banked:80}}];},
    (v:any)=>{v.events=[{target:'tour',command:{type:'tick',seconds:1000}}];},
    (v:any)=>{v.instruments.shutter.x=10;},(v:any)=>{v.traveller.name='<script>';},
    (v:any)=>{v.events=[{target:'case',command:JSON.parse('{"type":"confront","__proto__":{}}')}];},
  ]){const value=structuredClone(original);mutate(value);assert.equal(decodeCheckpoint(JSON.stringify(value)),null);}
  assert.equal(decodeCheckpoint(' '.repeat(MAX_CHECKPOINT_BYTES+1)),null);
  assert.equal(decodeCheckpoint('{'),null);
});
test('replay preserves quarter-second thaw/theft boundaries and never catches up offline time',()=>{
  const session=new WorldTourSession();session.dispatch({type:'go',stop:'market'});session.dispatch({type:'interact'});session.dispatch({type:'pulse'});
  for(let i=0;i<19;i++)session.dispatch({type:'tick',seconds:.25});
  const restored=new WorldTourSession();assert.ok(restored.restore(session.checkpoint(instruments)));
  assert.equal(restored.state.encounter,session.state.encounter);assert.equal(restored.state.remaining,session.state.remaining);
  assert.equal(restored.state.carried,session.state.carried);assert.equal(restored.state.paused,true);
});
test('save/reset/profile changes do not contaminate the saved action stream',()=>{
  const session=new WorldTourSession();session.dispatch({type:'interact'});
  const saved=session.checkpoint(instruments);session.reset('tourist','Ada','family');
  assert.equal(JSON.parse(session.checkpoint(instruments)).events.length,0);
  assert.equal(session.restore(saved)!==null,true);assert.equal(session.state.profile,'detective');
  assert.deepEqual(session.state.collected,['arrival']);
});
