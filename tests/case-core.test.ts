import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVIDENCE, initialState, transition, reconstructs } from '../src/case/case-core.ts';
const arrangement={shutter:{x:0,z:0,yaw:Math.PI/2},receiver:{x:.28,z:0,yaw:0}};
const inspected=()=>EVIDENCE.reduce((s,evidence)=>transition(s,{type:'inspect',evidence}).state,initialState());
test('cannot skip investigation, proof or confrontation',()=>{
  const state=initialState();
  for (const command of [{type:'confront'},{type:'deduce',theory:'shutter-open'},{type:'reconstruct',...arrangement}] as const) {
    assert.equal(transition(state,command).accepted,false);
    assert.strictEqual(transition(state,command).state,state);
  }
});
test('proof requires actual arrangement AND matching time',()=>{
  const state=inspected();
  assert.equal(transition(state,{type:'reconstruct',...arrangement}).accepted,false);
  const timed=transition(state,{type:'time',value:1}).state;
  assert.equal(transition(timed,{type:'reconstruct',...arrangement,shutter:{x:0,z:0,yaw:0}}).accepted,false);
  assert.equal(transition(timed,{type:'reconstruct',...arrangement}).state.proved,true);
});
test('a complete supported deduction works and duplicates do not award progress',()=>{
  let state=transition(inspected(),{type:'time',value:1}).state;
  state=transition(state,{type:'reconstruct',...arrangement}).state;
  assert.equal(transition(state,{type:'reconstruct',...arrangement}).state.revision,state.revision);
  state=transition(state,{type:'confront'}).state;
  assert.equal(transition(state,{type:'deduce',theory:'sensor-broken'}).accepted,false);
  state=transition(state,{type:'deduce',theory:'shutter-open'}).state;
  assert.equal(state.resolved,true);
  assert.equal(transition(state,{type:'time',value:0}).accepted,false);
});
test('pause freezes progress; resume restores a valid path',()=>{
  const paused=transition(inspected(),{type:'pause',value:true}).state;
  assert.equal(transition(paused,{type:'time',value:1}).accepted,false);
  assert.equal(transition(transition(paused,{type:'pause',value:false}).state,{type:'time',value:1}).accepted,true);
});
test('nonfinite poses, angular wrap and tolerance boundaries',()=>{
  assert.equal(reconstructs({...arrangement.shutter,x:NaN},arrangement.receiver),false);
  assert.equal(reconstructs({...arrangement.shutter,yaw:Math.PI*2+Math.PI/2},arrangement.receiver),true);
  assert.equal(reconstructs({...arrangement.shutter,x:.06},arrangement.receiver),false);
  assert.equal(reconstructs(arrangement.shutter,{...arrangement.receiver,yaw:Math.PI}),false);
});
test('duplicate observations and invalid time cannot mutate the original state',()=>{
  const state=inspected();
  assert.equal(transition(state,{type:'inspect',evidence:'emitter'}).state.observed.length,3);
  assert.equal(transition(state,{type:'time',value:99}).accepted,false);
  assert.deepEqual(initialState().observed,[]);
});
