import type {CaseState} from '../case/case-core.ts';
import type {TourState} from '../case/tour-core.ts';
import {CHAPTERS,nextCity} from '../case/chapters.ts';
import {EXPERIENCE_LINES, LAB_LINES, roomZeroDebrief} from '../case/room-zero-content.ts';
export type ExperienceEvent = Readonly<{caption:string;speech:string;celebrate?:'arrival'|'complete'}>;
export class FeedbackTracker {
  private previous?:{tour:TourState;evidence:CaseState;epoch:number};
  private seen=new Set<string>();
  prime(tour:TourState,evidence:CaseState,epoch:number):void {this.previous={tour,evidence,epoch};}
  observe(tour:TourState,evidence:CaseState,epoch:number):ExperienceEvent|null {
    const before=this.previous;
    this.previous={tour,evidence,epoch};
    if(before?.epoch!==epoch)this.seen.clear();
    if(tour.paused)return null;
    let id='',speech='',celebrate:ExperienceEvent['celebrate'];
    if(!before||before.epoch!==epoch||before.tour.city!==tour.city){
      id='entry';speech=EXPERIENCE_LINES[tour.city];
      if(before?.tour.departed&&nextCity(before.tour.city)===tour.city)celebrate='arrival';
    } else if(!before.evidence.resolved&&evidence.resolved){id='resolved';speech=roomZeroDebrief(tour,evidence).speech;}
    else if(!before.evidence.proved&&evidence.proved){id='proved';speech=EXPERIENCE_LINES.proof;}
    else if(!before.tour.departed&&tour.departed){id='departure';speech=tour.city==='cairo'?EXPERIENCE_LINES.complete:EXPERIENCE_LINES.portal;if(tour.city==='cairo')celebrate='complete';}
    else if(before.tour.view!=='lab'&&tour.view==='lab'){id='lab';speech=LAB_LINES[tour.city];}
    else if(before.tour.encounter!=='frozen'&&tour.encounter==='frozen'){id='freeze';speech=EXPERIENCE_LINES.frozen;}
    else if(before.tour.encounter!=='approaching'&&tour.encounter==='approaching'){id='danger';speech=EXPERIENCE_LINES.danger;}
    if(!id||this.seen.has(id))return null;
    this.seen.add(id);
    const caption=id==='lab'?`ROOM ZERO / ${CHAPTERS[tour.city].city}. Test the collected account with your hands.`:id==='resolved'?`${CHAPTERS[tour.city].city} finding recorded. Review the aim, result and next step below.`:speech;
    return {caption,speech,celebrate};
  }
}
