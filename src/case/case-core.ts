// Pure domain rules: no renderer, network, provider or browser dependencies.
export const CASE_VERSION = 'optical-bench-prototype/1';
export const EVIDENCE = ['emitter', 'shutter', 'receiver'] as const;
export type EvidenceId = typeof EVIDENCE[number];
export type Pose = { x: number; z: number; yaw: number };
export type CaseState = Readonly<{
  revision: number; observed: readonly EvidenceId[]; time: number;
  proved: boolean; confronted: boolean; resolved: boolean; paused: boolean;
}>;
export type Command =
  | { type: 'inspect'; evidence: EvidenceId }
  | { type: 'time'; value: number }
  | { type: 'reconstruct'; shutter: Pose; receiver: Pose }
  | { type: 'confront' }
  | { type: 'deduce'; theory: 'shutter-open' | 'sensor-broken' }
  | { type: 'pause'; value: boolean };
export type Result = { state: CaseState; accepted: boolean; message: string };
export const initialState = (): CaseState => ({ revision: 0, observed: [], time: 0,
  proved: false, confronted: false, resolved: false, paused: false });
export const observations: Record<EvidenceId, string> = {
  emitter: 'The emitter log records a pulse at 21:14. Its direction is fixed.',
  shutter: 'The solid shutter blocks the beam when closed. Turn it edge-on to open the path.',
  receiver: 'The receiver recorded that pulse at 21:14. It must face the emitter.',
};
export type Reconstruction = Readonly<{
  times: readonly [string, string, string];
  recordedIndex: 0 | 1 | 2;
  claim: string;
  observations: Readonly<Record<EvidenceId, string>>;
  proof: string;
  response: string;
  conclusion: string;
}>;
export const LONDON_RECONSTRUCTION: Reconstruction = {
  times: ['21:13', '21:14', '21:15'],
  recordedIndex: 1,
  claim: 'The shutter was closed at 21:14.',
  observations,
  proof: 'Contradiction proved: the recorded pulse requires an open shutter. The closed-shutter account cannot be correct.',
  response: 'Operator: "You have shown the pulse could not pass a closed shutter. My account was wrong. It was open at 21:14."',
  conclusion: 'Case reconstructed. Both logs agree: a pulse passed at 21:14. Only an open shutter allows that path. You exposed the false account through physical proof.',
};
export const PARIS_RECONSTRUCTION: Reconstruction = {
  times: ['18:40', '18:41', '18:42'],
  recordedIndex: 2,
  claim: 'The landing screen was closed during the 18:42 flash.',
  observations: {
    emitter: 'The landing lamp log records its flash at 18:42, two minutes after the first test setting.',
    shutter: 'The landing screen blocks the flash face-on. Turn it edge-on to clear the line to the landing.',
    receiver: 'The copied receiver roll records the flash at 18:42. Its sensor must face the lamp.',
  },
  proof: 'Contradiction proved: the receiver caught the 18:42 flash. The screen could not have been closed on that path.',
  response: 'Noé, landing keeper: "The roll and your test agree. I must have closed the screen after the flash."',
  conclusion: 'Case reconstructed. The Paris signal passed at 18:42 through an open screen. The reconstruction confirms the flash. The transfer itself remains unconfirmed.',
};
const finitePose = (p: Pose) => [p.x, p.z, p.yaw].every(Number.isFinite);
const angleNear = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a-b), Math.cos(a-b))) < Math.PI / 12;
export function reconstructs(s: Pose, r: Pose): boolean {
  return finitePose(s) && finitePose(r) && Math.hypot(s.x, s.z) < .055 &&
    Math.hypot(r.x - .28, r.z) < .055 && angleNear(s.yaw, Math.PI / 2) && angleNear(r.yaw, 0);
}
export function transition(state: CaseState, command: Command, reconstruction = LONDON_RECONSTRUCTION): Result {
  const reject = (message: string): Result => ({ state, accepted: false, message });
  const accept = (patch: Partial<CaseState>, message: string): Result => ({
    state: Object.freeze({ ...state, ...patch, revision: state.revision + 1 }), accepted: true, message,
  });
  if (command.type === 'pause') return accept({ paused: command.value }, command.value ? 'Paused. Your evidence is safe.' : 'Investigation resumed.');
  if (state.paused) return reject('Resume before changing the reconstruction.');
  if (state.resolved) return reject('This reconstruction is complete. Restart to investigate again.');
  switch (command.type) {
    case 'inspect':
      if (!EVIDENCE.includes(command.evidence)) return reject('Unknown evidence.');
      if (state.observed.includes(command.evidence)) return reject(reconstruction.observations[command.evidence]);
      return accept({ observed: Object.freeze([...state.observed, command.evidence]) }, reconstruction.observations[command.evidence]);
    case 'time':
      if (![0,1,2].includes(command.value)) return reject('Choose a recorded time.');
      return accept({ time: command.value }, `${reconstruction.times[command.value]} - ${command.value === reconstruction.recordedIndex ? 'the recorded pulse' : command.value < reconstruction.recordedIndex ? 'before the pulse' : 'after the pulse'}.`);
    case 'reconstruct':
      if (state.proved) return reject('The contradiction is already established.');
      if (state.observed.length !== EVIDENCE.length) return reject('Inspect all three instruments before testing the account.');
      if (state.time !== reconstruction.recordedIndex) return reject('Check the time recorded by both instruments.');
      if (!reconstructs(command.shutter, command.receiver)) return reject('The pulse cannot reach the receiver yet. Align both instruments and turn the shutter edge-on.');
      return accept({ proved: true }, reconstruction.proof);
    case 'confront':
      if (!state.proved) return reject('Present a proved contradiction before challenging the account.');
      if (state.confronted) return reject('The operator has already revised the account.');
      return accept({ confronted: true }, reconstruction.response);
    case 'deduce':
      if (!state.confronted) return reject('Establish the contradiction and confront the operator first.');
      if (command.theory !== 'shutter-open') return reject('A broken sensor does not explain the matching pulse logs. Return to the evidence.');
      return accept({ resolved: true }, reconstruction.conclusion);
    default: return reject('Unknown action.');
  }
}
