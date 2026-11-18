import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTour,newTour,travellerIdentity } from '../src/case/tour-core.ts';
import { STOP_IDS,PROFILE_IDS } from '../src/case/tour-content.ts';
import { WorldTourSession } from '../src/application/world-tour-session.ts';

test('tourist display identity is bounded plain text with a safe optional role',()=>{
  const identity=travellerIdentity('  <Ada>\n Family  ','family');
  assert.equal(identity.name,'Ada Family');assert.equal(identity.label,'family');
  assert.equal(travellerIdentity('x'.repeat(200),'administrator').name.length,32);
  assert.equal(travellerIdentity(null,{}).label,'individual');
  assert.equal(travellerIdentity('','mother').name,'My journey');
});
test('unique discoveries, bank protection and proof requirement prevent farming/bypass',()=>{
  let s=newTour();
  for(const stop of STOP_IDS){s=advanceTour(s,{type:'go',stop}).state;s=advanceTour(s,{type:'interact'}).state;}
  assert.equal(s.carried,80);assert.equal(s.credits,20);
  const duplicate=advanceTour(s,{type:'interact'});assert.equal(duplicate.accepted,false);assert.equal(duplicate.state,s);
  s=advanceTour(s,{type:'bank'}).state;assert.equal(s.banked,80);assert.equal(s.carried,0);
  assert.equal(advanceTour(s,{type:'depart'}).accepted,false);
  const cell=advanceTour(s,{type:'cell'}).state;assert.equal(cell.banked,80);assert.equal(cell.credits,15);
  assert.equal(advanceTour(cell,{type:'depart'},true).state.departed,true);
});
test('freeze prevents theft, pause suspends timers, thaw resumes with a readable escape interval',()=>{
  let s=newTour();s=advanceTour(s,{type:'go',stop:'market'}).state;s=advanceTour(s,{type:'interact'}).state;
  s=advanceTour(s,{type:'pulse'}).state;assert.equal(s.encounter,'frozen');assert.equal(s.charges,1);
  const energy=s.carried;
  s=advanceTour(s,{type:'pause',value:true}).state;
  assert.equal(advanceTour(s,{type:'tick',seconds:1}).state,s);
  s=advanceTour(s,{type:'pause',value:false}).state;
  for(let i=0;i<4;i++)s=advanceTour(s,{type:'tick',seconds:1}).state;
  assert.equal(s.encounter,'approaching');assert.equal(s.remaining,6);assert.equal(s.carried,energy);
  s=advanceTour(s,{type:'go',stop:'gate'}).state;assert.equal(s.encounter,'escaped');
});
test('theft preserves discoveries, recovery restores departure viability without farming',()=>{
  let s=newTour();
  for(const stop of ['arrival','market','quay'] as const){s=advanceTour(s,{type:'go',stop}).state;s=advanceTour(s,{type:'interact'}).state;}
  for(let i=0;i<12;i++)s=advanceTour(s,{type:'tick',seconds:1}).state;
  assert.equal(s.encounter,'robbed');assert.equal(s.carried,60);assert.equal(s.collected.length,3);
  s=advanceTour(s,{type:'go',stop:'gate'}).state;s=advanceTour(s,{type:'interact'}).state;s=advanceTour(s,{type:'bank'}).state;
  assert.equal(s.banked,70);
  s=advanceTour(s,{type:'go',stop:'arrival'}).state;s=advanceTour(s,{type:'recover'}).state;
  assert.equal(s.carried,10);assert.equal(advanceTour(s,{type:'recover'}).accepted,false);
  s=advanceTour(s,{type:'go',stop:'gate'}).state;s=advanceTour(s,{type:'bank'}).state;
  assert.equal(s.banked,80);
});
test('invalid time steps, empty equipment and safe workspace cannot trigger theft',()=>{
  let s=newTour();assert.equal(advanceTour(s,{type:'pulse'}).accepted,false);
  for(const seconds of [NaN,Infinity,-1,0,30])assert.equal(advanceTour(s,{type:'tick',seconds}).accepted,false);
  for(const stop of ['arrival','market','quay'] as const){s=advanceTour(s,{type:'go',stop}).state;s=advanceTour(s,{type:'interact'}).state;}
  s=advanceTour(s,{type:'lab'}).state;const carried=s.carried;
  for(let i=0;i<30;i++)s=advanceTour(s,{type:'tick',seconds:1}).state;
  assert.equal(s.carried,carried);assert.equal(s.remaining,12);
});
test('application couples departure to genuine case rules and resets all profiles cleanly',()=>{
  for(const profile of PROFILE_IDS){
    const session=new WorldTourSession();session.reset(profile,'Ada family','family');
    assert.equal(session.investigate({type:'inspect',evidence:'emitter'}).accepted,false);
    assert.equal(session.dispatch({type:'lab'}).accepted,false);
    for(const stop of STOP_IDS){session.dispatch({type:'go',stop});session.dispatch({type:'interact'});}
    session.dispatch({type:'bank'});assert.equal(session.dispatch({type:'depart'}).accepted,false);
    session.dispatch({type:'lab'});
    for(const evidence of ['emitter','shutter','receiver'] as const)session.investigate({type:'inspect',evidence});
    const proof={type:'reconstruct' as const,shutter:{x:0,z:0,yaw:Math.PI/2},receiver:{x:.28,z:0,yaw:0}};
    assert.equal(session.investigate(proof).accepted,false);
    session.investigate({type:'time',value:1});session.investigate(proof);session.investigate({type:'confront'});
    session.investigate({type:'deduce',theory:'shutter-open'});assert.equal(session.investigation.state.resolved,true);
    session.dispatch({type:'tour'});assert.equal(session.dispatch({type:'depart'}).accepted,true);
    session.reset();assert.equal(session.state.collected.length,0);assert.equal(session.state.banked,0);
    assert.equal(session.investigation.state.resolved,false);assert.equal(session.state.encounter,'waiting');
  }
});
test('relaxed encounters extend reaction time without free ammunition or rewards',()=>{
  let s=newTour();s=advanceTour(s,{type:'assist',value:true}).state;
  s=advanceTour(s,{type:'go',stop:'market'}).state;s=advanceTour(s,{type:'interact'}).state;
  assert.equal(s.remaining,60);const reward=s.carried;
  s=advanceTour(s,{type:'pulse'}).state;assert.equal(s.remaining,8);assert.equal(s.charges,1);assert.equal(s.carried,reward);
  assert.equal(advanceTour(s,{type:'pulse'}).accepted,false);
});
