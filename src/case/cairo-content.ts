import type { ProfileId, StopId } from './tour-content.ts';
import type { Reconstruction } from './case-core.ts';
import type { CityStory } from './london-content.ts';

export const CAIRO_STOPS = {
  arrival: { label: 'Nile arrival', x: -.28, z: .12, reward: 20, discovery: 'A ferry docket lists the first lantern test at 19:36.' },
  market: { label: 'Letterpress stall', x: -.18, z: -.12, reward: 25, discovery: 'A duplicate receiver strip marks a flash at 19:36. The strip records light, with no passenger names.' },
  quay: { label: 'Lantern landing', x: .18, z: -.12, reward: 25, discovery: 'The landing keeper remembers lowering the shade before the first flash.' },
  gate: { label: 'Journey gate', x: .28, z: .12, reward: 10, discovery: 'The three-city debrief opens after you establish the Cairo finding and secure 80 Vita.' },
} satisfies Record<StopId, { label: string; x: number; z: number; reward: number; discovery: string }>;

export const CAIRO_PROFILES = {
  detective: { name: 'Detective Kai', mission: 'Follow the Paris signal record to a fictional Nile landing. Check when its lantern was used before asking the local team about the transfer.', question: 'Could the receiver record the first flash with the lantern shade down?', outcome: 'Cairo lead established: the first flash reached the landing at 19:36 through an open shade. Share the confirmed signal time with the local team. The courier remains unidentified.' },
  writer: { name: 'Mira Vale', mission: 'Check the lantern keeper’s account of the first flash for your Cairo dispatch.', question: 'Does the receiver strip support the account that the shade was already down?', outcome: 'Cairo field report: both instruments record a flash at 19:36. The test contradicts the claim that the shade was down. The crossing remains unconfirmed.' },
  tourist: { name: 'Your journey', mission: 'Compare the family’s Nile-side journal entry with the docket and receiver strip.', question: 'Did we correctly remember a closed shade during the first flash?', outcome: 'Cairo journal corrected: the shade was open for the first flash at 19:36. We kept the crossing as an open question.' },
} satisfies Record<ProfileId, { name: string; mission: string; question: string; outcome: string }>;

export const CAIRO_RECONSTRUCTION: Reconstruction = {
  times: ['19:36', '19:37', '19:38'],
  recordedIndex: 0,
  claim: 'The lantern shade was down during the first flash.',
  observations: {
    emitter: 'The lantern timer marks the first flash at 19:36.',
    shutter: 'The shade blocks the flash face-on. Turn it edge-on to clear the light path.',
    receiver: 'The receiver strip shows a flash at 19:36. Aim the receiver back at the lantern to test that record.',
  },
  proof: 'Contradiction proved: the receiver caught the first flash at 19:36, so the shade was open on that path.',
  response: 'Salma, landing keeper: "The strip and the test agree. I must have lowered the shade after the first flash."',
  conclusion: 'Case reconstructed. The first flash passed through an open shade. The ferry docket and receiver strip establish when the signal happened. The crossing remains unconfirmed.',
};

export const CAIRO_CONTACTS = {
  arrival: {
    detective: 'Dina, ferry clerk: The docket records the scheduled test. Start there, then check what reached the landing.',
    writer: 'Dina, ferry clerk: You can quote the docket as the schedule. The receiver strip will tell you whether the test happened.',
    tourist: 'Dina, ferry clerk: Keep the docket with your journal. It gives you a time to compare with what you remember.',
  },
  market: {
    detective: 'Youssef, printer: I kept a duplicate of the receiver strip. It records a time and a flash.',
    writer: 'Youssef, printer: Attribute the strip to the receiver. It gives your dispatch a record independent of the landing keeper’s account.',
    tourist: 'Youssef, printer: Here are the same marks the receiver made. Compare the time with your docket.',
  },
  quay: {
    detective: 'Salma, landing keeper: I thought I lowered the shade before the first flash. You can check the lantern and the receiver.',
    writer: 'Salma, landing keeper: Record that as my recollection. I will read your reconstruction before you publish your dispatch.',
    tourist: 'Salma, landing keeper: I remember the shade going down too. The order is what we need to check.',
  },
  gate: {
    detective: 'Nour, portal steward: Bring your supported conclusion. The debrief will keep all three findings together.',
    writer: 'Nour, portal steward: You can review the findings from London, Paris and Cairo together before closing your journal.',
    tourist: 'Nour, portal steward: Your final notebook keeps the corrected pages from each city.',
  },
} satisfies Record<StopId, Record<ProfileId, string>>;

export const CAIRO_STORIES = {
  arrival: { title: 'An island landmark', claim: 'Cairo Tower stands on Zamalek Island in the Nile.', fact: 'The Cairo Governorate places Cairo Tower on Zamalek Island in the Nile.', answer: 'supported', source: 'https://cairo.gov.eg/en/tourism/tourism-destinations/cultural/tourist-attractions/', sourceLabel: 'Cairo Governorate, Landmarks', verified: '2026-11-16' },
  market: { title: 'Date the museum', claim: 'The Egyptian Museum in Tahrir opened in 1952.', fact: 'Egypt’s Ministry of Tourism and Antiquities dates the museum’s inauguration to 1902.', answer: 'correct', source: 'https://egymonuments.gov.eg/museums/egyptian-museum/', sourceLabel: 'Egyptian Ministry of Tourism and Antiquities', verified: '2026-11-16' },
  quay: { title: 'Identify the Great Pyramid', claim: 'The Great Pyramid at Giza is associated with King Khufu.', fact: 'The Ministry of Tourism and Antiquities identifies the Great Pyramid as Khufu’s tomb.', answer: 'supported', source: 'https://egymonuments.gov.eg/monuments/the-great-pyramid/', sourceLabel: 'Egyptian Ministry of Tourism and Antiquities', verified: '2026-11-16' },
  gate: { title: 'Separate the landmarks', claim: 'The Giza pyramids stand on Zamalek Island next to Cairo Tower.', fact: 'The tourism guide locates the pyramids west of central Cairo on the Giza Plateau. This tabletop brings separate landmarks into one miniature.', answer: 'correct', source: 'https://www.experienceegypt.eg/files/Nile%20Valley-Eng.pdf', sourceLabel: 'Egyptian Tourism Authority, Cairo and Giza', verified: '2026-11-16' },
} satisfies Record<StopId, CityStory>;
