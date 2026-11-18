import type { CaseState } from './case-core.ts';
import type { TourState } from './tour-core.ts';
import { CHAPTERS } from './chapters.ts';

export type GuideAction='none'|'show-emitter'|'show-receiver'|'show-notebook'|'show-source';
export type GuideStatement=Readonly<{id:string;text:string;action:GuideAction;keywords:readonly string[]}>;
export type GuideReply=Readonly<{text:string;action:GuideAction;mode:'authored'|'meta-selected'|'authored-fallback'}>;

// Both online and offline guides use the same authored, state-gated statements.
// A guide suggestion is presentation only: it cannot inspect, spend, prove or depart.
export function guideStatements(tour:TourState,investigation:CaseState):readonly GuideStatement[]{
  const chapter=CHAPTERS[tour.city], profile=chapter.profiles[tour.profile];
  const statements:GuideStatement[]=[
    {id:'assignment',text:profile.mission+' '+profile.question,action:'show-notebook',keywords:['mission','why','goal','investigate','rook']},
    {id:'economy',text:'Carried Vita can be stolen in a short encounter. Secured portal Vita and your discoveries are protected. Equipment uses separate credits; buying a cell cannot spend the portal bank.',action:'none',keywords:['vita','energy','credit','cell','money','drainer','steal','freeze']},
  ];
  if(tour.collected.includes(tour.stop)){
    statements.push({id:'contact',text:chapter.contacts[tour.stop][tour.profile],action:'none',keywords:['account','claim','operator','local','you','said']});
    const story=chapter.stories[tour.stop];
    statements.push({id:'city-source',text:story.fact+' Source: '+story.sourceLabel+'. This city context is separate from the fictional case.',action:'show-source',keywords:['city','bridge','river','thames','seine','nile','place','source','date',tour.city]});
  }else statements.push({id:'meet-first',text:`Meet the contact at ${chapter.stops[tour.stop].label} to record their account and collect the available clue.`,action:'none',keywords:['contact','meet','clue','record']});
  if(investigation.resolved)statements.push({id:'outcome',text:profile.outcome+' This conclusion does not identify who arranged the delivery.',action:'show-notebook',keywords:['result','conclusion','guilty','who','identity','proof','finish']});
  else if(investigation.proved)statements.push({id:'proved',text:'Your reconstruction contradicts the closed-shutter account. Present that proved contradiction to the operator before concluding.',action:'none',keywords:['next','help','test','proof','confront','shutter','time']});
  else if(tour.view==='lab'){
    statements.push({id:'emitter',text:'Inspect the fixed emitter. '+chapter.reconstruction.observations.emitter+' The receiver log gives you an independent record to compare.',action:'show-emitter',keywords:['time','emitter','pulse','evidence','log']});
    statements.push({id:'receiver',text:'Inspect the receiver, then align it in the right dock facing the emitter. Set down both movable instruments, turn the shutter edge-on, choose the recorded time and test.',action:'show-receiver',keywords:['help','next','align','receiver','test','how','move','shutter']});
  }else statements.push({id:'route',text:`Collect records at ${chapter.routeLabels.slice(0,3).join(', ')}, then open Room Zero. Energy and city facts cannot replace the physical reconstruction.`,action:'show-notebook',keywords:['help','next','test','room','how','evidence']});
  return statements;
}
export function authoredGuide(question:string,statements:readonly GuideStatement[]):GuideReply{
  const words:readonly string[]=question.toLowerCase().match(/[a-z]+/g)??[];
  let selected=0,best=0;
  statements.forEach((statement,index)=>{const score=statement.keywords.reduce((sum,keyword)=>sum+(words.includes(keyword)?1:0),0);if(score>best){best=score;selected=index;}});
  const result=statements[selected];
  return {text:result?.text??'Meet the contact and inspect the available records.',action:result?.action??'none',mode:'authored'};
}
