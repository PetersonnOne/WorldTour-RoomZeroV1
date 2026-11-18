import { COMPASS_LINES, type CompassLine } from '../application/compass-hints.js';
import { RecordedSpeech } from '../providers/recorded-speech.js';

// One active utterance. Every lifecycle cancellation settles and releases it.
export class CompassVoice {
  private abort?: AbortController;
  private speech = new RecordedSpeech();

  constructor(private duck: (speaking: boolean) => void) {}

  stop(): void {
    this.abort?.abort();
    this.abort = undefined;
    this.speech.stop();
    this.duck(false);
  }

  async play(line: CompassLine): Promise<void> {
    this.stop();
    const request = new AbortController();
    this.abort = request;
    this.duck(true);
    try {
      await this.speech.play(COMPASS_LINES[line], {
        sessionId: 'compass', revision: 0, requestId: line,
        signal: request.signal, timeoutMs: 30000,
      });
    } finally {
      if (this.abort === request) this.stop();
    }
  }
}
