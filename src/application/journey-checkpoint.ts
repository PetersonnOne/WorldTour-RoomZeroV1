import { CHAPTER, PROFILE_IDS, type ProfileId } from '../case/tour-content.ts';
import { travellerIdentity, type Traveller, type TourCommand, type EncounterCommand } from '../case/tour-core.ts';
import type { Command, Pose } from '../case/case-core.ts';
import { exactKeys, parseCommand, parseTourCommand, validPose } from '../case/command-validation.ts';
export type SavedEvent={target:'tour';command:TourCommand|EncounterCommand}|{target:'case';command:Command};
export const MAX_EVENTS=4096;
export const MAX_CHECKPOINT_BYTES=262144;
export type Checkpoint=Readonly<{version:1;chapter:string;profile:ProfileId;traveller:Traveller;events:readonly SavedEvent[];instruments:{shutter:Pose;receiver:Pose}}>;
export function decodeCheckpoint(text:string):Checkpoint|null {
  if(text.length>MAX_CHECKPOINT_BYTES||new TextEncoder().encode(text).byteLength>MAX_CHECKPOINT_BYTES)return null;
  try{
    const value=JSON.parse(text);
    if(!value||Array.isArray(value)||!exactKeys(value,['version','chapter','profile','traveller','events','instruments'])||value.version!==1||value.chapter!==CHAPTER.id||!PROFILE_IDS.includes(value.profile))return null;
    if(!value.traveller||!exactKeys(value.traveller,['name','label'])||typeof value.traveller.name!=='string')return null;
    const traveller=travellerIdentity(value.traveller.name,value.traveller.label);
    if(traveller.name!==value.traveller.name||traveller.label!==value.traveller.label)return null;
    if(!Array.isArray(value.events)||value.events.length>MAX_EVENTS)return null;
    for(const event of value.events){
      if(!event||!exactKeys(event,['target','command']))return null;
      if(event.target==='tour'?!parseTourCommand(event.command):event.target==='case'?!parseCommand(event.command):true)return null;
    }
    if(!value.instruments||!exactKeys(value.instruments,['shutter','receiver'])||!validPose(value.instruments.shutter)||!validPose(value.instruments.receiver))return null;
    for(const pose of Object.values(value.instruments) as Pose[])if(Math.abs(pose.x)>.55||Math.abs(pose.z)>.4)return null;
    return value as Checkpoint;
  }catch{return null;}
}
export const CHECKPOINT_KEY='world-tour-room-zero:checkpoint:v1';
export interface CheckpointStorage{getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void;}
export function checkpointStorage():CheckpointStorage|null {
  try{return window.localStorage;}catch{return null;}
}
