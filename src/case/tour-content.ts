// Shared fictional chapter data. Destination dressing is selected separately.
export const TOUR_VERSION = 'world-tour/chapter-prototype/1';
export const CHAPTER = Object.freeze({id:'london-waterfront-relay/1',city:'London',title:'LONDON / WATERFRONT RELAY',fiction:'Fictional locations and records; placeholder map art.'});
export const PROFILE_IDS = ['detective', 'writer', 'tourist'] as const;
export type ProfileId = typeof PROFILE_IDS[number];
// An authored product preview, not a finding established by the London case.
export const ONWARD_PREVIEW:Record<ProfileId,string>={
  detective:'Proposed Paris briefing: compare a courier contact account with a new set of records. The London proof establishes relay activity; it does not establish the courier\'s destination or identity.',
  writer:'Proposed Paris assignment: investigate what a landmark photograph can establish, and what still needs an attributed source. Your London field report remains a completed local story.',
  tourist:'Proposed Paris journal: compare a postcard label with the place your group remembers. Your corrected London journal stays part of this journey.',
};
export const STOP_IDS = ['arrival', 'market', 'quay', 'gate'] as const;
export type StopId = typeof STOP_IDS[number];
export const STOPS: Record<StopId, { label: string; x: number; z: number; reward: number; discovery: string }> = {
  arrival: { label: 'Arrival square', x: -.28, z: .12, reward: 20, discovery: 'Arrival record: the delivery was scheduled for 21:14.' },
  market: { label: 'Market encounter', x: -.18, z: -.12, reward: 25, discovery: 'A local technician shares a receiver log recording a pulse at 21:14. Credits can acquire Lumen cells separately.' },
  quay: { label: 'Waterfront relay', x: .18, z: -.12, reward: 25, discovery: 'The relay operator claims the shutter was closed during the recorded pulse.' },
  gate: { label: 'Departure gate', x: .28, z: .12, reward: 10, discovery: 'Departure needs both a completed investigation and 80 secured Vita.' },
};
export const PROFILES: Record<ProfileId, { name: string; mission: string; question: string; outcome: string }> = {
  detective: { name: 'Detective Kai', mission:'A courier known as Rook may connect the fictional Ninth Meridian network. Your London counterpart needs a supported lead.', question: 'Did the logistics relay operate at 21:14, despite the operator\'s account?', outcome: 'Lead established: the relay was active. Request a local-police follow-up on the fictional delivery record.' },
  writer: { name: 'Mira Vale', mission:'A travel story claims the relay never operated that night. Gather sources for a careful field report.', question: 'Can the claim that this relay was closed at 21:14 be supported?', outcome: 'Field report: two matching equipment logs and a reconstruction contradict the closed-relay claim. The operator corrected the account.' },
  tourist: { name: 'Your journey', mission:'Build your travel journal. Compare memories, local accounts and records before keeping a claim.', question: 'Does our journal correctly record the light relay as closed at 21:14?', outcome: 'Journal corrected: the recorded pulse required an open path. We tested our initial recollection against the evidence.' },
};
