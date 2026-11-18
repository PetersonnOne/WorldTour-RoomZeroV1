// A launcher invocation must explicitly opt in; inherited shell/.env flags cannot enable paid features.
export function providerFlags(args){
  const paid=args.includes('--allow-paid');
  return {ROOM_ZERO_ENABLE_PAID_AI:paid?'true':'false',ROOM_ZERO_ENABLE_VOICE:paid&&args.includes('--allow-voice')?'true':'false'};
}
