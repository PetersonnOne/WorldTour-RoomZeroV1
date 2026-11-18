import { travellerIdentity, type Traveller } from '../case/tour-core.js';
let identity=travellerIdentity('','individual');
export const getTraveller=():Traveller=>identity;
export const setTraveller=(name:unknown,label:unknown):void=>{identity=travellerIdentity(name,label);};
