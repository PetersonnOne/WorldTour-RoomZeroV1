import test from 'node:test';
import assert from 'node:assert/strict';
import {GuideConnection} from '../src/providers/guide-connection.ts';
import {WorldTourSession} from '../src/application/world-tour-session.ts';

test('guide transport sends semantic events and anonymous profile, never a completion snapshot or saved display name',async()=>{
  const original=globalThis.fetch,packets:{url:string;body:Record<string,unknown>}[]=[];
  const journey=new WorldTourSession();journey.reset('tourist','Private family','family');journey.dispatch({type:'interact'});
  try{
    globalThis.fetch=async(url,options)=>{
      const body=JSON.parse(String(options?.body));packets.push({url:String(url),body});
      return new Response(JSON.stringify(String(url).endsWith('/session')?{token:'a'.repeat(64),revision:0}:String(url).endsWith('/sync')?{revision:1}:{revision:1,requestId:body.requestId,statementId:0,mode:'authored'}));
    };
    const reply=await new GuideConnection().ask('What is the mission?',journey,AbortSignal.timeout(1000));
    assert.equal(reply.mode,'authored');assert.equal(packets.length,3);
    assert.deepEqual(packets[0].body,{profile:'tourist'});
    assert.deepEqual(packets[1].body.events,[{target:'tour',command:{type:'interact'}}]);
    assert.doesNotMatch(JSON.stringify(packets),/Private family|resolved|roomMesh|camera/);
    assert.equal(journey.state.collected.length,1);assert.equal(journey.investigation.state.resolved,false);
  }finally{globalThis.fetch=original;}
});
test('a response from a prior profile cannot become a current guide reply',async()=>{
  const original=globalThis.fetch,journey=new WorldTourSession(),connection=new GuideConnection();
  let release:(response:Response)=>void=()=>{},ready:()=>void=()=>{},requestId='';
  const atDialogue=new Promise<void>(resolve=>{ready=resolve;});
  try{
    globalThis.fetch=async(url,options)=>String(url).endsWith('/session')?new Response(JSON.stringify({token:'b'.repeat(64),revision:0})):new Promise<Response>(resolve=>{requestId=JSON.parse(String(options?.body)).requestId;release=resolve;ready();});
    const pending=connection.ask('What next?',journey,AbortSignal.timeout(1000));
    await atDialogue;journey.reset('writer');release(new Response(JSON.stringify({revision:0,requestId,statementId:0,mode:'authored'})));
    await assert.rejects(pending,/Journey changed/);assert.equal(journey.state.profile,'writer');assert.equal(journey.state.collected.length,0);
  }finally{globalThis.fetch=original;}
});
