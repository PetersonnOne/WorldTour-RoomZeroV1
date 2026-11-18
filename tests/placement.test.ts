import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLACEMENT, adjustPlacement, placementFrame } from '../src/application/workspace-placement.ts';
test('workspace adjustments stay bounded and invalid inputs do not move the workspace',()=>{
  assert.deepEqual(adjustPlacement(DEFAULT_PLACEMENT,'height',.05),{height:.05,distance:0});
  assert.equal(adjustPlacement(DEFAULT_PLACEMENT,'height',NaN),DEFAULT_PLACEMENT);
  assert.equal(adjustPlacement(DEFAULT_PLACEMENT,'height',10).height,.35);
  assert.equal(adjustPlacement(DEFAULT_PLACEMENT,'distance',-10).distance,-.15);
  assert.equal(placementFrame({x:0,y:1.6,z:0},{x:0,z:0},DEFAULT_PLACEMENT),null);
});
test('recenter derives a stable level anchor from standing or seated head pose',()=>{
  const standing=placementFrame({x:0,y:1.6,z:0},{x:0,z:-1},DEFAULT_PLACEMENT)!;
  assert.ok(Math.abs(standing.y)<1e-10);assert.ok(Math.abs(standing.yaw)<1e-10);
  const seated=placementFrame({x:2,y:1.1,z:3},{x:1,z:0},{height:0,distance:.2})!;
  assert.equal(seated.x,2.2);assert.equal(seated.z,3);assert.equal(seated.y,-.35);
  assert.equal(seated.yaw,-Math.PI/2);
  assert.equal(placementFrame({x:Infinity,y:1,z:0},{x:0,z:-1},DEFAULT_PLACEMENT),null);
});
