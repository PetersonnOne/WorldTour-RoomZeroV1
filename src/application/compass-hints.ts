import type { CaseState } from '../case/case-core.ts';
import type { TourState } from '../case/tour-core.ts';

export const HOST_WELCOME = 'Welcome to Room Zero. In each city, meet the people who saw what happened, then test their accounts with your own hands.';

export const COMPASS_LINES = {
  welcome: 'Hello, traveller! Point and pinch to choose your role. I will be here if you need a hand.',
  meet: 'A new city, a new story. Meet the contact at this stop and record what they saw.',
  route: 'Follow the next stop on your route. Each account adds another piece to your notebook.',
  danger: 'A Drainer! Aim at the red figure and pinch to freeze it, or head for the gate.',
  lab: 'Time for Room Zero. Inspect the instruments, compare their records, and rebuild the light path.',
  align: 'Set the instruments in their docks. Turn the shutter edge-on, compare the recorded times, then test.',
  proof: 'That is a contradiction you can show! Present your proof before making a conclusion.',
  bank: 'Your finding is recorded. Secure enough Vita at the gate, then activate the portal.',
  portal: 'Passport ready? Your next destination is waiting. Choose travel when you are ready.',
  complete: 'Three cities, three discoveries. Open your notebook and see how far you have come!',
} as const;

export type CompassLine = keyof typeof COMPASS_LINES;
export type HelpMode = 'guided' | 'on-demand' | 'off';

export function compassHint(tour: TourState, evidence: CaseState, welcome = false): CompassLine {
  if (welcome) return 'welcome';
  if (tour.departed) return tour.city === 'cairo' ? 'complete' : 'portal';
  if (evidence.resolved) return 'bank';
  if (evidence.proved) return 'proof';
  if (tour.view === 'lab') return evidence.observed.length < 3 ? 'lab' : 'align';
  if (tour.encounter === 'approaching') return 'danger';
  if (tour.collected.length >= 3 && ['arrival', 'market', 'quay'].every(stop => tour.collected.includes(stop as typeof tour.stop))) return 'lab';
  return tour.collected.includes(tour.stop) ? 'route' : 'meet';
}
