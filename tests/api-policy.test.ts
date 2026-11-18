import test from 'node:test';
import assert from 'node:assert/strict';
import {providerFlags} from '../scripts/api-policy.mjs';
test('the launcher overrides inherited paid flags unless the invocation explicitly opts in',()=>{
  const inherited={ROOM_ZERO_ENABLE_PAID_AI:'true',ROOM_ZERO_ENABLE_VOICE:'true'};
  assert.deepEqual({...inherited,...providerFlags([])},{ROOM_ZERO_ENABLE_PAID_AI:'false',ROOM_ZERO_ENABLE_VOICE:'false'});
  assert.deepEqual({...inherited,...providerFlags(['--allow-voice'])},{ROOM_ZERO_ENABLE_PAID_AI:'false',ROOM_ZERO_ENABLE_VOICE:'false'});
  assert.deepEqual(providerFlags(['--allow-paid']),{ROOM_ZERO_ENABLE_PAID_AI:'true',ROOM_ZERO_ENABLE_VOICE:'false'});
  assert.deepEqual(providerFlags(['--allow-paid','--allow-voice']),{ROOM_ZERO_ENABLE_PAID_AI:'true',ROOM_ZERO_ENABLE_VOICE:'true'});
});
