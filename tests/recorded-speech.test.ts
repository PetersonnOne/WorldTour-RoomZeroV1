import test from 'node:test';
import assert from 'node:assert/strict';
import { RecordedSpeech } from '../src/providers/recorded-speech.ts';
import { COMPASS_LINES } from '../src/application/compass-hints.ts';

function mockAudio() {
  return {
    volume: 0, preload: '', pauses: 0, releases: 0,
    onended: null as (() => void) | null,
    onerror: null as (() => void) | null,
    play: () => Promise.resolve(),
    pause() { this.pauses++; },
    removeAttribute() { this.releases++; },
    load() {},
  };
}

test('Sarah clip replacement settles the old turn and an old abort cannot cancel the next turn', async () => {
  const clips: ReturnType<typeof mockAudio>[] = [];
  const player = new RecordedSpeech(url => {
    assert.match(url, /audio\/sarah\//);
    const clip = mockAudio(); clips.push(clip);
    return clip as unknown as HTMLAudioElement;
  });
  const old = new AbortController(), current = new AbortController();
  const context = {sessionId: 'test', requestId: 'one', revision: 0, timeoutMs: 1000};
  const first = player.play(COMPASS_LINES.welcome, {...context, signal: old.signal});
  const second = player.play(COMPASS_LINES.meet, {...context, signal: current.signal});
  assert.equal(await first, 'cancelled');
  old.abort();
  assert.equal(clips[1].pauses, 0);
  clips[1].onended?.();
  assert.equal(await second, 'spoken');
  assert.equal(clips[0].releases, 1);
  assert.equal(clips[1].releases, 1);
  player.stop();
});

test('missing or failed prerecorded speech keeps captions and never substitutes another voice', async () => {
  let calls = 0;
  const player = new RecordedSpeech(() => {
    calls++;
    const clip = mockAudio();
    clip.play = () => Promise.reject(new Error('Playback denied'));
    return clip as unknown as HTMLAudioElement;
  });
  const context = {sessionId: 'test', requestId: 'error', revision: 0, timeoutMs: 1000, signal: new AbortController().signal};
  assert.equal(await player.play('Text outside the recorded catalogue', context), 'unavailable');
  assert.equal(calls, 0);
  assert.equal(await player.play(COMPASS_LINES.welcome, context), 'unavailable');
  assert.equal(calls, 1);
});
