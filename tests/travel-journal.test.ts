import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, transition } from '../src/case/case-core.ts';
import { advanceTour, newTour } from '../src/case/tour-core.ts';
import { journalEntries, journalPage } from '../src/case/travel-journal.ts';
import { WorldTourSession } from '../src/application/world-tour-session.ts';

test('notebook never reveals uncollected records or upgrades testimony to proof',()=>{
  let tour=newTour();
  const investigation=initialState();
  assert.deepEqual(journalEntries(tour,investigation).map(entry=>entry.id),['question','scope']);
  tour=advanceTour(tour,{type:'go',stop:'quay'}).state;
  tour=advanceTour(tour,{type:'interact'}).state;
  const entries=journalEntries(tour,investigation);
  assert.equal(entries.find(entry=>entry.id==='stop:quay')?.category,'Testimony');
  assert.equal(entries.some(entry=>['proof','outcome','stop:market'].includes(entry.id)),false);
  assert.equal(Object.isFrozen(entries),true);
  assert.equal(Object.isFrozen(entries[0]),true);
});

test('only established proof and resolution create the corresponding journal outputs',()=>{
  let investigation=initialState();
  for (const evidence of ['emitter','shutter','receiver'] as const) investigation=transition(investigation,{type:'inspect',evidence}).state;
  investigation=transition(investigation,{type:'time',value:1}).state;
  investigation=transition(investigation,{type:'reconstruct',shutter:{x:0,z:0,yaw:Math.PI/2},receiver:{x:.28,z:0,yaw:0}}).state;
  assert.equal(journalEntries(newTour(),investigation).some(entry=>entry.id==='outcome'),false);
  assert.match(journalEntries(newTour(),investigation).find(entry=>entry.id==='proof')!.text,/does not establish who/);
  investigation=transition(investigation,{type:'confront'}).state;
  investigation=transition(investigation,{type:'deduce',theory:'shutter-open'}).state;
  for (const profile of ['detective','writer','tourist'] as const) {
    const outcome=journalEntries(newTour(profile),investigation).find(entry=>entry.id==='outcome')!;
    assert.equal(outcome.category,'Outcome');
    assert.match(outcome.title,profile==='writer'?/Mira/:profile==='tourist'?/journal/:/Kai/);
  }
});

test('notebook reading is bounded, wraps, and profile reset clears prior material',()=>{
  const session=new WorldTourSession();
  session.dispatch({type:'interact'});
  const state=session.state;
  assert.match(journalPage(session.journal,1),/Arrival square/);
  assert.equal(session.state,state);
  assert.equal(journalPage(session.journal,session.journal.length),journalPage(session.journal,0));
  assert.equal(journalPage(session.journal,NaN),journalPage(session.journal,0));
  session.reset('writer');
  assert.deepEqual(session.journal.map(entry=>entry.id),['question','scope']);
  assert.match(journalPage(session.journal,0),/Can the claim/);
});
