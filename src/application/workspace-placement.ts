export type Placement = Readonly<{height: number; distance: number}>;
export const DEFAULT_PLACEMENT: Placement = Object.freeze({height:0,distance:0});
export function adjustPlacement(current: Placement, axis: keyof Placement, delta: number): Placement {
  if(!Number.isFinite(delta))return current;
  const value=current[axis]+delta;
  return Object.freeze({...current,[axis]:Math.round(Math.max(axis==='height'?-.35:-.15,Math.min(.35,value))*100)/100});
}
export function placementFrame(position: {x:number;y:number;z:number}, forward: {x:number;z:number}, placement: Placement) {
  const length=Math.hypot(forward.x,forward.z);
  if(![position.x,position.y,position.z,forward.x,forward.z].every(Number.isFinite)||length<.01)return null;
  const x=forward.x/length,z=forward.z/length;
  return {x:position.x+x*placement.distance,y:Math.max(.55,Math.min(1.35,position.y-.7+placement.height))-.9,z:position.z+z*placement.distance,yaw:Math.atan2(-x,-z)};
}
