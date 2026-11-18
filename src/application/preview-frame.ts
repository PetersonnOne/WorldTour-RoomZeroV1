export type PreviewMode = 'overview' | 'bench' | 'read';
export const PREVIEW_FRAMES = {
  overview: {y:-.15,z:.45,pitch:-.22},
  bench: {y:-.12,z:.55,pitch:-.17},
  read: {y:0,z:.25,pitch:0},
} as const;
// Map a visible world target to the emulator's tracked reference space.
export function previewInputPoint(point:{x:number;y:number;z:number},mode:PreviewMode) {
  const frame=PREVIEW_FRAMES[mode],y=point.y-frame.y,z=point.z-frame.z;
  const c=Math.cos(frame.pitch),s=Math.sin(frame.pitch);
  return {x:point.x,y:c*y+s*z,z:-s*y+c*z};
}
