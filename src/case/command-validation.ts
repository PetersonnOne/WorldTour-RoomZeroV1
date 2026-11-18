import { EVIDENCE, type Command } from './case-core.ts';
import { STOP_IDS } from './tour-content.ts';
import type { TourCommand, EncounterCommand } from './tour-core.ts';
export const exactKeys=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.prototype.hasOwnProperty.call(value,key));
export function validPose(value:unknown):boolean {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const pose=value as Record<string,unknown>;
  return exactKeys(pose,['x','z','yaw'])&&Object.values(pose).every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=100);
}
export function parseCommand(value:unknown):Command|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  switch(v.type){
    case 'inspect':return exactKeys(v,['type','evidence'])&&EVIDENCE.includes(v.evidence as never)?v as Command:null;
    case 'time':return exactKeys(v,['type','value'])&&[0,1,2].includes(v.value as number)?v as Command:null;
    case 'reconstruct':return exactKeys(v,['type','shutter','receiver'])&&validPose(v.shutter)&&validPose(v.receiver)?v as Command:null;
    case 'pause':return exactKeys(v,['type','value'])&&typeof v.value==='boolean'?v as Command:null;
    case 'confront':return exactKeys(v,['type'])?{type:'confront'}:null;
    case 'deduce':return exactKeys(v,['type','theory'])&&['shutter-open','sensor-broken'].includes(v.theory as string)?v as Command:null;
    default:return null;
  }
}
export function parseTourCommand(value:unknown):TourCommand|EncounterCommand|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  switch(v.type){
    case 'go':return exactKeys(v,['type','stop'])&&STOP_IDS.includes(v.stop as never)?v as TourCommand:null;
    case 'pause':case 'assist':return exactKeys(v,['type','value'])&&typeof v.value==='boolean'?v as TourCommand|EncounterCommand:null;
    case 'tick':return exactKeys(v,['type','seconds'])&&typeof v.seconds==='number'&&Number.isFinite(v.seconds)&&v.seconds>0&&v.seconds<=1?v as TourCommand:null;
    case 'insight':return exactKeys(v,['type','answer'])&&['supported','correct'].includes(v.answer as string)?v as TourCommand:null;
    case 'stories':case 'interact':case 'pulse':case 'lab':case 'tour':case 'bank':case 'cell':case 'recover':case 'depart':case 'travel-next':case 'arrive-paris':return exactKeys(v,['type'])?v as TourCommand:null;
    default:return null;
  }
}
