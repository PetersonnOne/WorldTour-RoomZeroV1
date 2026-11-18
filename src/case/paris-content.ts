import type { CityStory } from './london-content.ts';
import type { ProfileId, StopId } from './tour-content.ts';

export const PARIS_STOPS = {
  arrival: { label: 'Riverside arrival', x: -.28, z: .12, reward: 20, discovery: 'Transfer ticket: the signal lamp was scheduled to flash at 18:42.' },
  market: { label: 'Print stall', x: -.18, z: -.12, reward: 25, discovery: 'The printer kept a copy of the receiver log. The lamp was seen at 18:42.' },
  quay: { label: 'Signal landing', x: .18, z: -.12, reward: 25, discovery: 'The landing keeper says the screen was closed during the flash.' },
  gate: { label: 'Journey gate', x: .28, z: .12, reward: 10, discovery: 'Prepare the final debrief with a supported finding and 80 secured Vita.' },
} satisfies Record<StopId, { label: string; x: number; z: number; reward: number; discovery: string }>;

export const PARIS_PROFILES = {
  detective: { name: 'Detective Kai', mission: 'Follow the London lead to a fictional riverside transfer. Establish which part of the landing record can be trusted.', question: 'Could the transfer signal reach the landing at 18:42 with the screen closed?', outcome: 'Paris lead established: the signal reached the landing through an open screen. The transfer record warrants local follow-up. The courier remains unidentified.' },
  writer: { name: 'Mira Vale', mission: 'Compare a riverside account with the printer’s records before writing your Paris dispatch.', question: 'Does the evidence support the landing keeper’s account of the evening signal?', outcome: 'Paris field report: the recorded flash contradicts the closed-screen account. The records establish the signal, but leave the transfer itself unconfirmed.' },
  tourist: { name: 'Your journey', mission: 'Check the family’s evening entry against the ticket, print stall and landing records.', question: 'Did we correctly remember that the screen stayed closed during the signal?', outcome: 'Paris journal corrected: the signal could only reach the receiver through an open screen. We updated the evening entry after testing it.' },
} satisfies Record<ProfileId, { name: string; mission: string; question: string; outcome: string }>;

export const PARIS_CONTACTS = {
  arrival: {
    detective: 'Camille, arrival steward: My ticket records the scheduled signal. It cannot tell you who used the landing.',
    writer: 'Camille, arrival steward: Attribute this to the ticket, and check the actual signal time against the equipment.',
    tourist: 'Camille, arrival steward: The ticket is a useful record. Your group’s recollection is a separate account.',
  },
  market: {
    detective: 'Lou, printer: I kept an impression of the receiver log before the rolls were replaced.',
    writer: 'Lou, printer: You can cite the copied log. Compare it with the lamp before writing your dispatch.',
    tourist: 'Lou, printer: Put the ticket and the copied log side by side. They give you a time to reconstruct.',
  },
  quay: {
    detective: 'Noé, landing keeper: I remember shutting the screen before the flash. Show me what your reconstruction supports.',
    writer: 'Noé, landing keeper: Please mark the closed screen as my account until you have tested it.',
    tourist: 'Noé, landing keeper: I thought the screen was shut, too. Let us see what the instruments show.',
  },
  gate: {
    detective: 'Alix, portal steward: Bring the supported Paris lead. We will keep both findings for the debrief.',
    writer: 'Alix, portal steward: Your dispatch stays in your journal. You can review both cities here.',
    tourist: 'Alix, portal steward: Finish the signal test, then compare the two corrected entries in your journal.',
  },
} satisfies Record<StopId, Record<ProfileId, string>>;

const towerSource = 'https://www.toureiffel.paris/en/the-monument/history';
const bridgeSource = 'https://www.paris.fr/pages/restaure-le-pont-neuf-va-bientot-retrouver-son-eclat-d-antan-17434';
export const PARIS_STORIES = {
  arrival: { title: 'A fair in 1889', claim: 'The Eiffel Tower was built for the 1889 Paris World’s Fair.', fact: 'The tower project was commissioned for the 1889 World’s Fair in Paris.', answer: 'supported', source: towerSource, sourceLabel: 'Eiffel Tower official history', verified: '2026-11-16' },
  market: { title: 'A name can mislead', claim: 'Pont Neuf is one of the newest bridges in central Paris.', fact: 'Despite its name, the City of Paris identifies Pont Neuf as the oldest bridge in Paris.', answer: 'correct', source: bridgeSource, sourceLabel: 'City of Paris, Pont Neuf', verified: '2026-11-16' },
  quay: { title: 'A river at work', claim: 'The Seine was an important freight route through Paris in the eighteenth century.', fact: 'The City of Paris describes heavy eighteenth-century goods traffic along the Seine.', answer: 'supported', source: 'https://www.paris.fr/webdocs/rives-de-seine/revivre', sourceLabel: 'City of Paris, Rives de Seine', verified: '2026-11-16' },
  gate: { title: 'Read the date', claim: 'The Eiffel Tower was completed in 1900.', fact: 'The official construction timeline dates the tower’s completion to 31 March 1889.', answer: 'correct', source: towerSource, sourceLabel: 'Eiffel Tower official history', verified: '2026-11-16' },
} satisfies Record<StopId, CityStory>;
