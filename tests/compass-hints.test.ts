import test from 'node:test';
import assert from 'node:assert/strict';
import { compassHint, COMPASS_LINES } from '../src/application/compass-hints.ts';
import { newTour } from '../src/case/tour-core.ts';
import { initialState } from '../src/case/case-core.ts';

test('compass guidance follows earned evidence and cannot announce an unearned conclusion', () => {
  const tour = newTour(), evidence = initialState();
  assert.equal(compassHint(tour, evidence, true), 'welcome');
  assert.equal(compassHint(tour, evidence), 'meet');
  assert.equal(compassHint({...tour, encounter: 'approaching'}, evidence), 'danger');
  assert.equal(compassHint({...tour, view: 'lab'}, evidence), 'lab');
  assert.equal(compassHint({...tour, view: 'lab'}, {...evidence, observed: ['emitter','receiver','shutter']}), 'align');
  assert.equal(compassHint(tour, {...evidence, proved: true}), 'proof');
  assert.equal(compassHint(tour, {...evidence, proved: true, resolved: true}), 'bank');
  assert.equal(compassHint({...tour, departed: true}, {...evidence, resolved: true}), 'portal');
  assert.equal(compassHint({...tour, city: 'cairo', departed: true}, {...evidence, resolved: true}), 'complete');
  assert.equal(Object.keys(COMPASS_LINES).length, 10);
});
