import type { CaseState } from './case-core.ts';
import type { TourState } from './tour-core.ts';
import { CHAPTERS, nextCity } from './chapters.ts';

// Authored event speech is generated during production and played locally.
export const EXPERIENCE_LINES = {
  london: 'Entering London. Follow the waterfront records, then test the account in Room Zero.',
  paris: 'Entering Paris. A new signal, a new account, and another story to test.',
  cairo: 'Entering Cairo. Trace the first lantern flash and complete your journey.',
  danger: 'Drainer nearby. Aim and pinch to freeze it, or move to safety.',
  frozen: 'Drainer frozen. Your path is clear for a moment.',
  portal: 'Portal activated. Your finding is recorded. Choose travel when you are ready.',
  proof: 'The reconstruction supports a contradiction. Present your proof, then conclude the investigation.',
  complete: 'Three cities, three findings. Your journey is complete. Review the discoveries in your notebook.',
} as const;

export const LAB_LINES = {
  london: 'Welcome to London Room Zero. Can the recorded signal pass a closed shutter? Inspect the source, shutter and receiver, compare their times, then test the account.',
  paris: 'Welcome to Paris Room Zero. Could the landing record a flash with its screen closed? Inspect the lamp, screen and receiver, compare their records, then test.',
  cairo: 'Welcome to Cairo Room Zero. Could the first lantern flash reach the receiver with the shade down? Inspect all three instruments and test the recorded account.',
} as const;

const PURPOSE = {
  detective: 'Use the supported finding to request a local-team follow-up. The reconstruction does not identify or catch the fugitive.',
  writer: 'Use the finding in your field report. Separate the tested evidence from attributed testimony and leave unverified claims open.',
  tourist: 'Use the finding to correct or support your travel journal. Keep the tested observation separate from what your group remembers.',
} as const;
const FINDING = {
  london: 'The signal passed at 21:14 through an open shutter. The closed-shutter account cannot explain the matching records.',
  paris: 'The flash reached the receiver at 18:42 through an open screen. The closed-screen account cannot explain that record.',
  cairo: 'The first flash reached the receiver at 19:36 through an open shade. The shade-down account does not fit the records.',
} as const;
export const DEBRIEF_LINES = Object.fromEntries(Object.entries(CHAPTERS).flatMap(([city, chapter]) =>
  (['detective','writer','tourist'] as const).map(profile => [city+'-'+profile,
    `${chapter.city} investigation complete. ${FINDING[city as keyof typeof FINDING]} ${PURPOSE[profile]} Review your finding, then return to the city for the next step.`]),
)) as Readonly<Record<string,string>>;

export function roomZeroBrief(tour: TourState, evidence: CaseState) {
  const chapter=CHAPTERS[tour.city];
  const barrier=tour.city==='cairo'?'shade':tour.city==='paris'?'screen':'shutter';
  return {
    title:`ROOM ZERO / ${chapter.city.toUpperCase()}`,
    question:chapter.profiles[tour.profile].question,
    instruments:`Source: emits the timed flash. ${barrier[0].toUpperCase()+barrier.slice(1)}: blocks or clears its path. Receiver: records light. Point and pinch to inspect; pinch nearby to lift.`,
    next:evidence.resolved?'Finding recorded. Review why it matters and what to do next.':evidence.confronted?'Conclude the investigation from the established evidence.':evidence.proved?'Present your proof and hear the revised account.':evidence.observed.length<3?'Inspect all three instruments and compare their records.':'Choose the recorded time, arrange the light path, then Test account.',
    barrier,
  };
}

export function roomZeroDebrief(tour: TourState, evidence: CaseState) {
  const chapter=CHAPTERS[tour.city];
  if(!evidence.resolved)return {complete:false,aim:chapter.profiles[tour.profile].question,finding:`Investigation unfinished. Instruments inspected: ${evidence.observed.length}/3. ${evidence.proved?'Contradiction established; finish presenting and concluding.':'The account has not yet been proved or disproved.'}`,relevance:'Return to Room Zero to continue from your current evidence.',unknown:'No completed finding has been earned.',next:'Return to the city or resume the reconstruction.',speech:''};
  const next=nextCity(tour.city);
  return {complete:true,aim:chapter.profiles[tour.profile].question,finding:FINDING[tour.city],relevance:PURPOSE[tour.profile],unknown:tour.city==='london'?'The relay record does not establish who arranged the transfer.':tour.city==='paris'?'The transfer and courier identity remain unconfirmed.':'The crossing and courier identity remain unconfirmed.',
    next:tour.departed?next?`Choose Travel to ${CHAPTERS[next].city}.`:'Journey complete. Review all three findings in your notebook.':tour.banked<80?`Return to the city and secure ${80-tour.banked} more Vita at the gate. Your finding is saved in the notebook.`:next?`Return to the city and activate the portal to ${CHAPTERS[next].city}.`:'Return to the city and activate the final gate to complete your journey.',
    speech:DEBRIEF_LINES[tour.city+'-'+tour.profile]};
}

