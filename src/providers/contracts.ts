import type { EvidenceId } from '../case/case-core.js';
// Capability-based interfaces; implementations must enforce their advertised limits.
export type RequestContext = { sessionId: string; revision: number; requestId: string;
  signal: AbortSignal; timeoutMs: number };
export type DialogueInput = { question: string; presentedEvidence: EvidenceId;
  allowedStatements: readonly string[]; maxOutputTokens: number };
export type DialogueReply = { statementId: number; requestedAction?: 'inspect-evidence' | 'replay-event' | 'evaluate-contradiction' };
export interface ReasoningProvider { readonly id: string; respond(input: DialogueInput, context: RequestContext): Promise<DialogueReply> }
export interface TranscriptionProvider { readonly id: string; transcribe(wav: Uint8Array, context: RequestContext): Promise<string> }
export interface SpeechProvider { readonly id: string; speak(text: string, context: RequestContext): Promise<Uint8Array> }
export interface SpeechPlaybackProvider {readonly id:string;available():boolean;play(text:string,context:RequestContext):Promise<'spoken'|'cancelled'|'unavailable'>;stop():void;}
