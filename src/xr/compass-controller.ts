import type { UIKitMLAsset } from '@iwsdk/core';
import type { WorldTourSession } from '../application/world-tour-session.js';
import { COMPASS_LINES, compassHint, type HelpMode } from '../application/compass-hints.js';
import { CompassVoice } from '../audio/compass-voice.js';
import type { HostAudio } from '../audio/host-audio.js';

export class CompassController {
  private mode: HelpMode = 'on-demand';
  private visible = true;
  private left = false;
  private spoken = false;
  private menu = false;
  private welcome = true;
  private blocked = false;
  private signature = '';
  private prompted = new Set<string>();
  private lastActivity = performance.now();
  private bubbleUntil = 0;
  private voice: CompassVoice;
  private cleanups: (() => void)[] = [];

  constructor(private panel: UIKitMLAsset, private journey: WorldTourSession, private host: HostAudio, private openGuide: () => void) {
    this.voice = new CompassVoice(speaking => host.duck(speaking));
    this.bind('mascot-head', () => this.toggleMenu());
    this.bind('mascot-hint', () => this.hint());
    this.bind('mascot-guide', () => { this.menu = false; this.voice.stop(); this.render(); this.openGuide(); });
    this.bind('mascot-guided', () => this.setMode('guided'));
    this.bind('mascot-on-demand', () => this.setMode('on-demand'));
    this.bind('mascot-off', () => this.setMode('off'));
    this.bind('mascot-voice', () => {
      this.spoken = !this.spoken;
      this.voice.stop();
      this.render();
      if (this.spoken) this.hint();
    });
    this.bind('mascot-dock', () => { this.left = !this.left; this.render(); });
    this.bind('mascot-hide', () => { this.visible = false; this.menu = false; this.voice.stop(); this.render(); });
    this.bind('mascot-restore', () => {
      this.visible = true;
      this.menu = false;
      this.bubbleUntil = 0;
      if (this.mode === 'off') this.mode = 'on-demand';
      this.render();
    });
    const activity = () => { this.lastActivity = performance.now(); };
    window.addEventListener('pointerdown', activity);
    window.addEventListener('keydown', activity);
    const context = (event: MouseEvent) => {
      if (!(event.target instanceof HTMLCanvasElement) || !this.visible || this.mode === 'off') return;
      event.preventDefault();
      this.toggleMenu();
    };
    window.addEventListener('contextmenu', context);
    const hush = () => this.voice.stop();
    window.addEventListener('blur', hush);
    const visibility = () => { if (document.hidden) hush(); };
    document.addEventListener('visibilitychange', visibility);
    const timer = window.setInterval(() => this.tick(), 500);
    this.cleanups.push(() => {
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('contextmenu', context);
      window.removeEventListener('blur', hush);
      document.removeEventListener('visibilitychange', visibility);
      window.clearInterval(timer);
    });
    this.render();
  }

  sync(welcome: boolean, blocked: boolean): void {
    this.welcome = welcome;
    this.blocked = blocked;
    const state = this.journey.state;
    const evidence = this.journey.investigation.state;
    const signature = `${this.journey.epoch}/${state.city}/${state.stop}/${state.view}/${state.collected.length}/${evidence.observed.length}/${evidence.proved}/${evidence.confronted}/${evidence.resolved}/${state.departed}`;
    if (signature !== this.signature) {
      this.signature = signature;
      this.lastActivity = performance.now();
      this.voice.stop();
      this.bubbleUntil = 0;
    }
    if (state.paused || blocked) this.voice.stop();
    this.render();
  }

  reset(): void {
    this.voice.stop();
    this.prompted.clear();
    this.menu = false;
    this.bubbleUntil = 0;
    this.lastActivity = performance.now();
    this.render();
  }

  dispose(): void { this.voice.stop(); for (const cleanup of this.cleanups) cleanup(); }

  stopVoice(): void { this.voice.stop(); }

  private toggleMenu(): void { this.menu = !this.menu; this.lastActivity = performance.now(); this.render(); }

  private setMode(mode: HelpMode): void {
    this.mode = mode;
    if (mode === 'off') this.menu = false;
    this.voice.stop();
    this.lastActivity = performance.now();
    this.bubbleUntil = 0;
    this.render();
    if (mode === 'guided') this.hint();
  }

  private hint(): void {
    if (!this.visible || this.mode === 'off') return;
    const line = compassHint(this.journey.state, this.journey.investigation.state, this.welcome);
    this.panel.requireElementById('mascot-caption').setProperties({text: COMPASS_LINES[line]});
    this.bubbleUntil = performance.now() + 14000;
    this.lastActivity = performance.now();
    this.host.chime('compass');
    if (this.spoken && !this.blocked && !this.journey.state.paused) {
      this.host.stopSpeech();
      void this.voice.play(line);
    }
    this.render();
  }

  private tick(): void {
    if (document.hidden || this.blocked || this.journey.state.paused) return;
    const now = performance.now();
    if (this.bubbleUntil) this.panel.requireElementById('mascot-head').setProperties({transformRotateZ: Math.sin(now / 850) * 4});
    if (this.mode === 'guided' && this.visible && !this.menu && now - this.lastActivity > 45000 && !this.prompted.has(this.signature)) {
      this.prompted.add(this.signature);
      this.hint();
    }
    if (this.bubbleUntil && now > this.bubbleUntil) { this.bubbleUntil = 0; this.render(); }
  }

  private render(): void {
    const shown = this.visible && this.mode !== 'off' && !this.blocked;
    this.panel.requireElementById('mascot-row').setProperties({display: shown ? 'flex' : 'none', flexDirection: this.left ? 'row' : 'row-reverse'});
    this.panel.requireElementById('mascot-options').setProperties({display: shown && this.menu ? 'flex' : 'none'});
    this.panel.requireElementById('mascot-bubble').setProperties({display: shown && this.bubbleUntil ? 'flex' : 'none'});
    this.panel.requireElementById('mascot-mode').setProperties({text: this.mode === 'guided' ? 'Guided tour' : this.mode === 'off' ? 'Guide off' : 'Hints on demand'});
    this.panel.requireElementById('mascot-voice-label').setProperties({text: this.spoken ? 'Voice on' : 'Voice off'});
    this.panel.requireElementById('mascot-dock-label').setProperties({text: this.left ? 'Dock right' : 'Dock left'});
    this.panel.requireElementById('mascot-head').setProperties({transformRotateZ: this.bubbleUntil ? 5 : 0});
  }

  private bind(id: string, listener: () => void): void {
    const element = this.panel.requireElementById(id);
    element.name = id;
    element.addEventListener('click', listener);
    this.cleanups.push(() => element.removeEventListener('click', listener));
  }
}
