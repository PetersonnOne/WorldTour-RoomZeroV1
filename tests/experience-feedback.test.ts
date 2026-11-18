import test from 'node:test';
import assert from 'node:assert/strict';
import {newTour} from '../src/case/tour-core.ts';
import {initialState} from '../src/case/case-core.ts';
import {CHAPTERS} from '../src/case/chapters.ts';
import {roomZeroBrief,roomZeroDebrief} from '../src/case/room-zero-content.ts';
import {FeedbackTracker} from '../src/application/experience-feedback.ts';
import {PREVIEW_FRAMES,previewInputPoint} from '../src/application/preview-frame.ts';

test('all city/profile briefings retain the actual question without granting an answer',()=>{
  for(const city of ['london','paris','cairo'] as const)for(const profile of ['detective','writer','tourist'] as const){
    const tour=newTour(profile,undefined,city),evidence=initialState();
    const brief=roomZeroBrief(tour,evidence),debrief=roomZeroDebrief(tour,evidence);
    assert.equal(brief.question,CHAPTERS[city].profiles[profile].question);
    assert.match(brief.title,/ROOM ZERO/);assert.equal(debrief.complete,false);
    assert.equal(debrief.speech,'');assert.match(debrief.finding,/unfinished/);
    assert.equal(evidence.proved,false);assert.equal(tour.banked,0);
  }
});

test('resolved findings explain purpose and uncertainty without unlocking travel',()=>{
  const evidence={...initialState(),proved:true,confronted:true,resolved:true};
  for(const city of ['london','paris','cairo'] as const)for(const profile of ['detective','writer','tourist'] as const){
    const tour={...newTour(profile,undefined,city),banked:20};
    const result=roomZeroDebrief(tour,evidence);
    assert.equal(result.complete,true);assert.match(result.next,/60 more Vita/);
    assert.ok(result.relevance.length>40);assert.match(result.unknown,/does not establish|unconfirmed/);
    assert.equal(tour.departed,false);assert.ok(result.speech.includes(CHAPTERS[city].city));
  }
  assert.match(roomZeroDebrief({...newTour('detective',undefined,'cairo'),banked:80,departed:true},evidence).next,/Journey complete/);
});

test('tick, repeated render, thaw and lab re-entry do not spam voice events',()=>{
  const feedback=new FeedbackTracker(),evidence=initialState(),tour=newTour();
  assert.ok(feedback.observe(tour,evidence,0));
  assert.equal(feedback.observe({...tour,revision:1},evidence,0),null);
  const approaching={...tour,encounter:'approaching' as const};
  assert.match(feedback.observe(approaching,evidence,0)!.speech,/Drainer/);
  assert.equal(feedback.observe({...approaching,remaining:2},evidence,0),null);
  const frozen={...tour,encounter:'frozen' as const};
  assert.match(feedback.observe(frozen,evidence,0)!.speech,/frozen/);
  assert.equal(feedback.observe(approaching,evidence,0),null);
  const lab={...tour,view:'lab' as const};
  assert.ok(feedback.observe(lab,evidence,0));feedback.observe(tour,evidence,0);
  assert.equal(feedback.observe(lab,evidence,0),null);
});

test('only committed ordered travel or final departure can celebrate',()=>{
  const proof={...initialState(),proved:true,confronted:true,resolved:true};
  const feedback=new FeedbackTracker(),london=newTour();
  feedback.observe(london,initialState(),0);
  assert.equal(feedback.observe(london,initialState(),0),null);
  assert.equal(feedback.observe({...london,banked:80},initialState(),0),null);
  feedback.observe({...london,departed:true},proof,0);
  assert.equal(feedback.observe(newTour('detective',undefined,'paris'),initialState(),1)?.celebrate,'arrival');
  const cairo=newTour('detective',undefined,'cairo');
  feedback.prime(cairo,proof,2);
  assert.equal(feedback.observe({...cairo,departed:true},proof,2)?.celebrate,'complete');
  assert.equal(feedback.observe(newTour(),initialState(),3)?.celebrate,undefined);
});

test('restoring or resuming a completed save does not fabricate another success',()=>{
  const feedback=new FeedbackTracker(),tour={...newTour(),paused:true};
  const proof={...initialState(),proved:true,confronted:true,resolved:true};
  feedback.prime(tour,proof,42);
  assert.equal(feedback.observe({...tour,paused:false},proof,42),null);
  assert.equal(feedback.observe({...tour,paused:false},proof,42),null);
});

test('preview input conversion preserves real world targets in both selectable frames',()=>{
  for(const mode of ['overview','bench','read'] as const)for(const target of [{x:.28,y:.96,z:-.57},{x:-.2,y:1.55,z:-.9}]){
    const p=previewInputPoint(target,mode),f=PREVIEW_FRAMES[mode],c=Math.cos(f.pitch),s=Math.sin(f.pitch);
    assert.ok(Math.abs((c*p.y-s*p.z+f.y)-target.y)<1e-9);
    assert.ok(Math.abs((s*p.y+c*p.z+f.z)-target.z)<1e-9);
    assert.equal(p.x,target.x);
  }
});
