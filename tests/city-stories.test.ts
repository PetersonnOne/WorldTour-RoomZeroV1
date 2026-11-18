import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTour,newTour } from '../src/case/tour-core.ts';
import { CITY_STORIES } from '../src/case/london-content.ts';
import { WorldTourSession } from '../src/application/world-tour-session.ts';
const instruments={shutter:{x:0,z:0,yaw:0},receiver:{x:.18,z:.21,yaw:0}};
test('optional city source checks cannot be farmed or replace the main investigation',()=>{
  let s=newTour();assert.equal(advanceTour(s,{type:'stories'}).accepted,false);
  s=advanceTour(s,{type:'interact'}).state;s=advanceTour(s,{type:'stories'}).state;
  assert.equal(advanceTour(s,{type:'insight',answer:'supported'}).accepted,false);
  assert.equal(s.credits,5);
  s=advanceTour(s,{type:'insight',answer:'correct'}).state;
  assert.deepEqual(s.insights,['arrival']);assert.equal(s.credits,7);assert.equal(s.carried,20);
  assert.equal(advanceTour(s,{type:'insight',answer:'correct'}).accepted,false);
  assert.equal(advanceTour(s,{type:'depart'}).accepted,false);
  assert.ok(Object.values(CITY_STORIES).every(story=>story.source.startsWith('https://')));
});
test('reading a collected city story suspends encounter time and preserves proof gating',()=>{
  let s=newTour();s=advanceTour(s,{type:'go',stop:'market'}).state;s=advanceTour(s,{type:'interact'}).state;
  s=advanceTour(s,{type:'stories'}).state;const remaining=s.remaining;
  s=advanceTour(s,{type:'tick',seconds:1}).state;assert.equal(s.remaining,remaining);
  s=advanceTour(s,{type:'tour'}).state;s=advanceTour(s,{type:'tick',seconds:1}).state;assert.equal(s.remaining,remaining-1);
});
test('sourced city notes survive validated checkpoint replay and stay distinct from testimony',()=>{
  const session=new WorldTourSession();session.dispatch({type:'interact'});session.dispatch({type:'stories'});session.dispatch({type:'insight',answer:'correct'});
  assert.equal(session.journal.find(entry=>entry.id==='city:arrival')?.category,'Sourced city fact');
  const restored=new WorldTourSession();assert.ok(restored.restore(session.checkpoint(instruments)));
  assert.deepEqual(restored.state.insights,['arrival']);assert.equal(restored.investigation.state.proved,false);
  assert.equal(restored.journal.find(entry=>entry.id==='city:arrival')?.category,'Sourced city fact');
});
