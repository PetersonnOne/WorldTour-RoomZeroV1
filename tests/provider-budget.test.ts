import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {execFile} from 'node:child_process';
import {sqliteProviderBudget} from '../server/sqlite-provider-budget.ts';
import {installProviderBudget,memoryProviderBudget,reserveProviderAttempt} from '../server/provider-budget.ts';
async function temporary(t){
  const base=resolve(tmpdir()),folder=await mkdtemp(join(base,'room-zero-budget-'));
  t.after(async()=>{const target=resolve(folder);assert.ok(target.startsWith(base+sep+'room-zero-budget-'));await rm(target,{recursive:true,force:true});});return join(folder,'budget.sqlite');
}
const clock=()=>new Date('2026-11-15T12:00:00Z');
test('paid attempt capacity survives restart and a UTC day rollover is explicit',async t=>{
  const file=await temporary(t);let now=clock(),budget=sqliteProviderBudget(file,()=>now);
  try{for(let i=0;i<99;i++)assert.equal(budget.reserve(),true);}finally{budget.close?.();}
  budget=sqliteProviderBudget(file,()=>now);
  try{assert.equal(budget.reserve(),true);assert.equal(budget.reserve(),false);budget.close?.();assert.equal(budget.reserve(),false);}finally{budget.close?.();}
  now=new Date('2026-11-16T00:00:00Z');budget=sqliteProviderBudget(file,()=>now);try{assert.equal(budget.reserve(),true);}finally{budget.close?.();}
});
test('audio capacity persists and invalid durations do not consume text capacity',async t=>{
  const file=await temporary(t);let budget=sqliteProviderBudget(file,clock);
  try{for(const seconds of [-1,NaN,Infinity,30.01])assert.equal(budget.reserve(seconds),false);for(let i=0;i<20;i++)assert.equal(budget.reserve(30),true);assert.equal(budget.reserve(.1),false);}finally{budget.close?.();}
  budget=sqliteProviderBudget(file,clock);try{assert.equal(budget.reserve(1),false);for(let i=0;i<80;i++)assert.equal(budget.reserve(),true);assert.equal(budget.reserve(),false);}finally{budget.close?.();}
});
test('concurrent processes share one atomic provider ceiling',async t=>{
  const file=await temporary(t),initial=sqliteProviderBudget(file,clock);initial.close?.();
  const moduleUrl=new URL('../server/sqlite-provider-budget.ts',import.meta.url).href;
  const source='import {sqliteProviderBudget} from '+JSON.stringify(moduleUrl)+';const budget=sqliteProviderBudget(process.argv[1],()=>new Date("2026-11-15T12:00:00Z"));let granted=0;for(let i=0;i<40;i++)if(budget.reserve())granted++;budget.close();console.log(granted);';
  const counts=await Promise.all(Array.from({length:4},()=>new Promise<number>((resolveCount,reject)=>execFile(process.execPath,['--experimental-strip-types','--input-type=module','-e',source,file],{windowsHide:true,timeout:60000},(error,stdout)=>error?reject(error):resolveCount(Number(stdout.trim()))))));
  assert.ok(counts.every(n=>Number.isInteger(n)&&n>=0&&n<=40));const granted=counts.reduce((sum,n)=>sum+n,0);assert.ok(granted>0&&granted<=100);
  // Lock contention may safely deny capacity. No granted attempt may be lost or exceed the shared ceiling.
  const budget=sqliteProviderBudget(file,clock);try{for(let i=granted;i<100;i++)assert.equal(budget.reserve(),true);assert.equal(budget.reserve(),false);}finally{budget.close?.();}
});
test('a damaged or failing budget never opens a paid fallback',async t=>{
  const file=await temporary(t);await writeFile(file,'not a SQLite database');assert.throws(()=>sqliteProviderBudget(file,clock));
  installProviderBudget({reserve(){throw new Error('Disk unavailable');}});try{assert.equal(reserveProviderAttempt(),false);}finally{installProviderBudget(memoryProviderBudget());}
});
