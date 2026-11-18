import type { RequestContext, SpeechPlaybackProvider } from './contracts.ts';
import { SARAH_RECORDINGS } from '../audio/sarah-recordings.ts';
import {tapRecording} from '../audio/recording-tap.ts';

type Outcome = 'spoken' | 'cancelled' | 'unavailable';
type AudioFactory = (url: string) => HTMLAudioElement;

function reportPlaybackFailure(reason: string): void {
  if (import.meta.env?.DEV) console.warn('[Sarah playback]', reason);
}

// Packaged Sarah performances only. A missing clip leaves its caption available.
export class RecordedSpeech implements SpeechPlaybackProvider {
  readonly id = 'sarah-prerecorded';
  private factory: AudioFactory | null;
  private finishCurrent: ((outcome: Outcome) => void) | null = null;

  constructor(factory?: AudioFactory) {
    this.factory = factory ?? (typeof Audio === 'undefined' ? null : url => new Audio(url));
  }

  available(): boolean { return Boolean(this.factory) && Object.keys(SARAH_RECORDINGS).length > 0; }

  async play(text: string, context: RequestContext): Promise<Outcome> {
    this.stop();
    if (context.signal.aborted) return 'cancelled';
    const filename = SARAH_RECORDINGS[text];
    const factory = this.factory;
    if (!Object.prototype.hasOwnProperty.call(SARAH_RECORDINGS, text) || typeof filename !== 'string' || !factory || !Number.isFinite(context.timeoutMs)) {
      reportPlaybackFailure('Recording or browser audio unavailable');
      return 'unavailable';
    }
    const base = import.meta.env?.BASE_URL ?? './';
    let audio: HTMLAudioElement;
    try { audio = factory(`${base}audio/sarah/${filename}`); }
    catch { return 'unavailable'; }
    const releaseTap=import.meta.env?.DEV?tapRecording(audio):undefined;
    return new Promise<Outcome>(resolve => {
      let settled = false;
      const finish = (outcome: Outcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        context.signal.removeEventListener('abort', cancelled);
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        releaseTap?.();
        if (this.finishCurrent === finish) this.finishCurrent = null;
        resolve(outcome);
      };
      const cancelled = () => finish('cancelled');
      const timer = setTimeout(cancelled, Math.max(1, Math.min(context.timeoutMs, 45000)));
      this.finishCurrent = finish;
      audio.volume = .85;
      audio.preload = 'auto';
      audio.onended = () => finish('spoken');
      audio.onerror = () => { reportPlaybackFailure('Media error ' + (audio.error?.code ?? 'unknown')); finish('unavailable'); };
      context.signal.addEventListener('abort', cancelled, {once: true});
      try { void audio.play().catch(error => { reportPlaybackFailure(error instanceof Error ? error.name : 'Playback rejected'); finish('unavailable'); }); }
      catch { finish('unavailable'); }
    });
  }

  stop(): void { this.finishCurrent?.('cancelled'); }
}
