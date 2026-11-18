import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../server/command-schema.ts';
test('reject forged progress flags, unknown commands and prototype keys',()=>{
  for (const v of [{type:'confront',solved:true},{type:'unlock-ending'},null,[],JSON.parse('{"type":"confront","__proto__":{}}')]) assert.equal(parseCommand(v),null);
});
test('reject nonfinite, oversized and incomplete poses',()=>{
  for (const p of [{x:Infinity,z:0,yaw:0},{x:200,z:0,yaw:0},{x:0,z:0}]) assert.equal(parseCommand({type:'reconstruct',shutter:p,receiver:{x:0,z:0,yaw:0}}),null);
});
test('accept only known evidence, times, and exact command shape',()=>{
  assert.deepEqual(parseCommand({type:'inspect',evidence:'emitter'}),{type:'inspect',evidence:'emitter'});
  assert.equal(parseCommand({type:'inspect',evidence:'secret'}),null);
  assert.equal(parseCommand({type:'time',value:'1'}),null);
});
