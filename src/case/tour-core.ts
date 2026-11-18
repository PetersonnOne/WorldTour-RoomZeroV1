import { PROFILE_IDS, STOP_IDS, type ProfileId, type StopId } from './tour-content.ts';
import type { CityAnswer } from './london-content.ts';
import { CHAPTERS, nextCity, type City } from './chapters.ts';
export type Traveller = Readonly<{ name: string; label: 'individual' | 'father' | 'mother' | 'family' }>;
export function travellerIdentity(name: unknown, label: unknown): Traveller {
  const clean=typeof name==='string' ? name.normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,32) : '';
  return Object.freeze({name:clean || 'My journey',label:['individual','father','mother','family'].includes(String(label)) ? label as Traveller['label'] : 'individual'});
}
export type Encounter = 'waiting' | 'approaching' | 'frozen' | 'escaped' | 'robbed';
export type TourState = Readonly<{
  city: City; revision: number; profile: ProfileId; traveller: Traveller; stop: StopId;
  collected: readonly StopId[]; carried: number; banked: number; credits: number;
  insights:readonly StopId[];
  charges: number; encounter: Encounter; remaining: number; cooldown: number;
  view: 'tour' | 'lab' | 'stories'; paused: boolean; departed: boolean;
  assisted:boolean;
}>;
export type TourCommand =
  | {type:'go';stop:StopId} | {type:'interact'} | {type:'pulse'}
  | {type:'tick';seconds:number} | {type:'lab'} | {type:'tour'}
  | {type:'stories'} | {type:'insight';answer:CityAnswer}
  | {type:'bank'} | {type:'cell'} | {type:'recover'} | {type:'depart'} | {type:'travel-next'} | {type:'arrive-paris'}
  | {type:'pause';value:boolean};
export type EncounterCommand={type:'assist';value:boolean};
export type TourResult={state:TourState;accepted:boolean;message:string};
export const PORTAL_COST=80;
export function newTour(profile:ProfileId='detective',traveller=travellerIdentity('','individual'),city:City='london'):TourState {
  return Object.freeze({city,revision:0,profile:PROFILE_IDS.includes(profile)?profile:'detective',traveller,
    stop:'arrival',collected:Object.freeze([]),insights:Object.freeze([]),carried:0,banked:0,credits:0,charges:2,
    encounter:'waiting',remaining:0,cooldown:0,view:'tour',paused:false,departed:false,assisted:false});
}
export function advanceTour(state:TourState,command:TourCommand|EncounterCommand,caseResolved=false):TourResult {
  const reject=(message:string):TourResult=>({state,accepted:false,message});
  const accept=(patch:Partial<TourState>,message:string):TourResult=>({state:Object.freeze({...state,...patch,revision:state.revision+1}),accepted:true,message});
  if(command.type==='pause') return accept({paused:command.value},command.value?'Paused. Your discoveries and secured Vita are safe.':'Journey resumed.');
  if(state.paused) return reject('Resume your journey first.');
  const chapter=CHAPTERS[state.city];
  const next=nextCity(state.city);
  // Earlier checkpoints record arrive-paris. It remains valid only for the London leg.
  if(command.type==='travel-next'||command.type==='arrive-paris'){
    if(command.type==='arrive-paris'&&state.city!=='london')return reject('This portal no longer leads to Paris.');
    if(!next)return reject('All destinations are complete. Review your journey in the notebook.');
    if(!state.departed||!caseResolved)return reject(`Complete the ${chapter.city} investigation and activate its portal first.`);
    return accept({
      ...newTour(state.profile,state.traveller,next),
      assisted:state.assisted,
    },CHAPTERS[next].arrivalMessage);
  }
  if(state.departed) return reject('Chapter complete. Restart or choose another profile.');
  if(command.type==='assist') return accept({assisted:command.value,...(state.encounter==='approaching'?{remaining:command.value?60:12}:{})},command.value?'Relaxed encounters: longer warnings and eight-second stasis.':'Standard encounters: twelve-second warning and four-second stasis.');
  if(command.type==='tick') {
    if(!Number.isFinite(command.seconds)||command.seconds<=0||command.seconds>1) return reject('Invalid encounter interval.');
    const cooldown=Math.max(0,state.cooldown-command.seconds);
    if(state.view!=='tour' || !['approaching','frozen'].includes(state.encounter)) {
      return cooldown===state.cooldown?reject('No active timer.'):accept({cooldown},'Lumen ready.');
    }
    const remaining=Math.max(0,state.remaining-command.seconds);
    if(remaining>0) return accept({remaining,cooldown},state.encounter==='frozen'?'Drainer frozen. Move to a safe stop.':'Drainer approaching. Aim and pinch, or reach the gate.');
    if(state.encounter==='frozen') return accept({encounter:'approaching',remaining:state.assisted?12:6,cooldown},'Stasis ended. The Drainer is moving again.');
    const loss=Math.min(10,state.carried);
    return accept({encounter:'robbed',remaining:0,cooldown,carried:state.carried-loss},`Drainer took ${loss} carried Vita. Evidence and secured energy are safe. Recover at Arrival if needed.`);
  }
  switch(command.type) {
    case 'go':
      if(!STOP_IDS.includes(command.stop)) return reject('Unknown destination stop.');
      if(state.view!=='tour') return reject('Return to the city map first.');
      return accept({stop:command.stop,...(command.stop==='gate'&&['approaching','frozen'].includes(state.encounter)?{encounter:'escaped' as const,remaining:0}:{})},`At ${chapter.stops[command.stop].label}. Meet the contact to collect the record.`);
    case 'interact': {
      if(state.view!=='tour') return reject('Return to the city map first.');
      if(state.collected.includes(state.stop)) return reject('This discovery is already in your notebook. No duplicate reward.');
      const encounter=state.stop==='market'&&state.encounter==='waiting'?'approaching':state.encounter;
      return accept({collected:Object.freeze([...state.collected,state.stop]),carried:state.carried+chapter.stops[state.stop].reward,
        credits:state.credits+5,encounter,remaining:encounter==='approaching'&&state.encounter==='waiting'?(state.assisted?60:12):state.remaining},
        chapter.contacts[state.stop][state.profile]+' '+chapter.stops[state.stop].discovery+(state.stop==='market'?' Drainer warning! Aim at the red figure and pinch to freeze it, or head for the gate.':''));
    }
    case 'pulse':
      if(state.view!=='tour'||state.encounter!=='approaching') return reject('No approaching Drainer in range.');
      if(state.cooldown>0) return reject('Lumen is recharging. Keep moving.');
      if(state.charges<1) return reject('Lumen is empty. The departure gate is a safe escape.');
      return accept({charges:state.charges-1,cooldown:2,encounter:'frozen',remaining:state.assisted?8:4},`Direct hit! Drainer frozen for ${state.assisted?8:4} seconds. Move to safety.`);
    case 'lab':
      if(!['arrival','market','quay'].every(id=>state.collected.includes(id as StopId))) return reject(chapter.labPrerequisite);
      return accept({view:'lab',...(state.encounter==='frozen'?{encounter:'escaped' as const,remaining:0}:{})},'Room Zero: inspect all instruments, select the time their logs agree on, align the docks and test the account.');
    case 'tour': return accept({view:'tour'},'City map open. Your reconstruction is preserved.');
    case 'stories':
      if(state.view!=='tour'||!state.collected.includes(state.stop))return reject('Meet the contact at this stop before checking its city story.');
      return accept({view:'stories'},'City field guide. Separate the sourced city fact from the fictional case. Encounter time is suspended while reading.');
    case 'insight':
      if(state.view!=='stories'||!state.collected.includes(state.stop))return reject('Open a collected city story first.');
      if(state.insights.includes(state.stop))return reject('This source check is already in your notebook. No repeated reward.');
      if(command.answer!==chapter.stories[state.stop].answer)return reject('That answer does not match the cited source. Compare the claim with the source note and try again.');
      return accept({insights:Object.freeze([...state.insights,state.stop]),credits:state.credits+2},'Source check recorded. You earned 2 equipment credits; the main reconstruction is still required.');
    case 'bank': {
      if(state.view!=='tour'||state.stop!=='gate') return reject('Visit the departure gate to secure Vita.');
      const amount=Math.min(state.carried,PORTAL_COST-state.banked);
      if(amount<=0) return reject(state.banked===PORTAL_COST?'Portal fully charged. Investigation is still required.':'Collect more Vita first.');
      return accept({banked:state.banked+amount,carried:state.carried-amount},`${amount} Vita secured in the portal. Drainers cannot take it.`);
    }
    case 'cell':
      if(state.credits<5||state.charges>=3) return reject('A power cell needs 5 credits and a free equipment slot (maximum 3).');
      return accept({credits:state.credits-5,charges:state.charges+1},'Power cell acquired. Portal Vita was not spent.');
    case 'recover': {
      if(state.view!=='tour'||state.stop!=='arrival') return reject('Return to Arrival for the recovery task.');
      if(state.collected.length<3) return reject('Continue the investigation to earn the available chapter rewards first.');
      const amount=Math.min(10,PORTAL_COST-state.carried-state.banked);
      if(amount<=0) return reject('You already have sufficient departure energy.');
      return accept({carried:state.carried+amount},`You helped organise the arrival records and earned ${amount} recovery Vita.`);
    }
    case 'depart':
      if(state.view!=='tour'||state.stop!=='gate') return reject('Return to the departure gate.');
      if(!caseResolved) return reject('A charged portal cannot replace an investigation. Complete Room Zero first.');
      if(state.banked<PORTAL_COST) return reject('Secure 80 Vita in the portal before departing.');
      return accept({departed:true,encounter:['approaching','frozen'].includes(state.encounter)?'escaped':state.encounter,remaining:0},next
        ?`${chapter.city} complete. Your portal is ready for ${CHAPTERS[next].city}.`
        :'Journey complete. Review all three findings in the notebook.');
    default: return reject('Unknown journey action.');
  }
}
