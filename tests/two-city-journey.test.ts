import assert from 'node:assert/strict';
import test from 'node:test';
import { WorldTourSession } from '../src/application/world-tour-session.ts';
import { EVIDENCE, type Command } from '../src/case/case-core.ts';
import { guideStatements } from '../src/case/guide-content.ts';
import { STOP_IDS } from '../src/case/tour-content.ts';
import { parseTourCommand } from '../src/case/command-validation.ts';

const instruments={
  shutter:{x:0,z:0,yaw:Math.PI/2},
  receiver:{x:.28,z:0,yaw:0},
};
const reconstruct:Command={type:'reconstruct',...instruments};

function prepareCase(journey:WorldTourSession):void {
  for(const stop of STOP_IDS){
    assert.equal(journey.dispatch({type:'go',stop}).accepted,true);
    assert.equal(journey.dispatch({type:'interact'}).accepted,true);
  }
  assert.equal(journey.dispatch({type:'bank'}).accepted,true);
  assert.equal(journey.dispatch({type:'depart'}).accepted,false);
  assert.equal(journey.dispatch({type:'lab'}).accepted,true);
  for(const evidence of EVIDENCE) assert.equal(journey.investigate({type:'inspect',evidence}).accepted,true);
}

function completeCase(journey:WorldTourSession,time:number):void {
  assert.equal(journey.investigate({type:'time',value:time}).accepted,true);
  assert.equal(journey.investigate(reconstruct).accepted,true);
  assert.equal(journey.investigate({type:'confront'}).accepted,true);
  assert.equal(journey.investigate({type:'deduce',theory:'shutter-open'}).accepted,true);
  assert.equal(journey.dispatch({type:'tour'}).accepted,true);
  assert.equal(journey.dispatch({type:'depart'}).accepted,true);
}

test('the London portal unlocks Paris once, with its own records and proof',()=>{
  const journey=new WorldTourSession();
  journey.reset('tourist','The Adeyemi family','family');
  assert.equal(journey.dispatch({type:'arrive-paris'}).accepted,false);
  assert.equal(parseTourCommand({type:'arrive-paris',skipProof:true}),null);
  prepareCase(journey);
  completeCase(journey,1);
  const previousSave=journey.checkpoint(instruments);
  const resumed=new WorldTourSession();
  assert.deepEqual(resumed.restore(previousSave),instruments);
  assert.equal(resumed.state.city,'london');
  assert.equal(resumed.dispatch({type:'pause',value:false}).accepted,true);
  assert.equal(resumed.dispatch({type:'arrive-paris'}).accepted,true);
  assert.equal(resumed.state.city,'paris');
  assert.equal(resumed.state.traveller.name,'The Adeyemi family');
  assert.equal(resumed.state.banked,0);
  assert.deepEqual(resumed.state.collected,[]);
  assert.equal(resumed.investigation.state.resolved,false);
  assert.equal(resumed.dispatch({type:'arrive-paris'}).accepted,false);
  assert.match(resumed.journal.find(entry=>entry.id==='london:outcome')!.text,/Journal corrected/);
  prepareCase(resumed);
  resumed.investigate({type:'time',value:1});
  assert.equal(resumed.investigate(reconstruct).accepted,false);
  const guide=guideStatements(resumed.state,resumed.investigation.state);
  assert.match(guide.find(entry=>entry.id==='emitter')!.text,/18:42/);
  assert.equal(guide.some(entry=>entry.text.includes('21:14')),false);
  completeCase(resumed,2);
  assert.equal(resumed.state.departed,true);
  const findings=resumed.journal.filter(entry=>entry.category==='Outcome');
  assert.equal(findings.length,2);
  assert.match(findings[1].text,/Paris journal corrected/);

  const replay=new WorldTourSession();
  assert.deepEqual(replay.restore(resumed.checkpoint(instruments)),instruments);
  assert.equal(replay.state.city,'paris');
  assert.equal(replay.state.departed,true);
  assert.equal(replay.state.paused,true);
  assert.deepEqual(replay.journal, resumed.journal);
  assert.equal(replay.fork().investigation.state.resolved,true);
  replay.reset('writer');
  assert.equal(replay.state.city,'london');
  assert.equal(replay.journal.some(entry=>entry.category==='Outcome'),false);
});

test('an existing Paris save continues to Cairo and retains three distinct findings',()=>{
  const original=new WorldTourSession();
  original.reset('writer');
  prepareCase(original);
  completeCase(original,1);
  assert.equal(original.dispatch({type:'arrive-paris'}).accepted,true);
  assert.equal(original.dispatch({type:'travel-next'}).accepted,false);
  prepareCase(original);
  completeCase(original,2);

  // This has the event shape emitted by the release that ended after Paris.
  const parisSave=original.checkpoint(instruments);
  const journey=new WorldTourSession();
  assert.deepEqual(journey.restore(parisSave),instruments);
  assert.equal(journey.state.city,'paris');
  assert.equal(journey.dispatch({type:'travel-next'}).accepted,false);
  journey.dispatch({type:'pause',value:false});
  assert.equal(journey.dispatch({type:'arrive-paris'}).accepted,false);
  assert.equal(parseTourCommand({type:'travel-next',city:'cairo'}),null);
  assert.equal(journey.dispatch({type:'travel-next'}).accepted,true);
  assert.equal(journey.state.city,'cairo');
  assert.equal(journey.state.profile,'writer');
  assert.equal(journey.state.banked,0);
  assert.deepEqual(journey.state.collected,[]);
  assert.equal(journey.investigation.state.resolved,false);
  assert.deepEqual(journey.journal.filter(entry=>entry.category==='Outcome').map(entry=>entry.id),['london:outcome','paris:outcome']);
  prepareCase(journey);
  assert.equal(journey.investigate(reconstruct).accepted,false);
  assert.match(guideStatements(journey.state,journey.investigation.state).find(entry=>entry.id==='emitter')!.text,/19:36/);
  completeCase(journey,0);
  assert.equal(journey.dispatch({type:'travel-next'}).accepted,false);
  const findings=journey.journal.filter(entry=>entry.category==='Outcome');
  assert.equal(findings.length,3);
  assert.match(findings[2].text,/Cairo field report/);

  const restored=new WorldTourSession();
  assert.deepEqual(restored.restore(journey.checkpoint(instruments)),instruments);
  assert.equal(restored.state.city,'cairo');
  assert.equal(restored.state.departed,true);
  assert.deepEqual(restored.journal,journey.journal);
});
