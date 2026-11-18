import { CaseSession } from './case-session.ts';
import type { ProfileId } from '../case/tour-content.ts';
import { CHAPTERS } from '../case/chapters.ts';
import { advanceTour, newTour, travellerIdentity, type TourCommand, type TourResult, type EncounterCommand } from '../case/tour-core.ts';
import type { Command, Result } from '../case/case-core.ts';
import { journalEntries, type JournalEntry } from '../case/travel-journal.ts';
import { decodeCheckpoint, MAX_EVENTS, MAX_CHECKPOINT_BYTES, type SavedEvent, type Checkpoint } from './journey-checkpoint.ts';

export class WorldTourSession {
  readonly investigation=new CaseSession();
  private current=newTour();
  private listeners=new Set<(result:TourResult)=>void>();
  private history:SavedEvent[]=[];
  private overflow=false;
  private generation=0;
  private completedJournal: readonly JournalEntry[] = [];
  get state(){return this.current;}
  get chapter(){return CHAPTERS[this.current.city];}
  get name(){return this.current.profile==='tourist'?this.current.traveller.name:this.chapter.profiles[this.current.profile].name;}
  get journal(){return [...this.completedJournal,...journalEntries(this.current,this.investigation.state)];}
  get epoch(){return this.generation;}
  get eventCount(){return this.history.length;}
  get historyComplete(){return !this.overflow;}
  get eventLog():readonly SavedEvent[]{return structuredClone(this.history);}
  dispatch(command:TourCommand|EncounterCommand):TourResult {
    const previous=this.current;
    const result=advanceTour(previous,command,this.investigation.state.resolved);
    this.current=result.state;
    if(result.accepted)this.record({target:'tour',command});
    if(previous.city!==this.current.city){
      const entries=journalEntries(previous,this.investigation.state).map(entry=>Object.freeze({
        ...entry,id:previous.city+':'+entry.id,title:CHAPTERS[previous.city].city+' / '+entry.title,
      }));
      this.completedJournal=Object.freeze([...this.completedJournal,...entries]);
      this.generation++;
      this.investigation.reset(this.chapter.reconstruction);
    }
    if(command.type==='pause') this.investigation.dispatch(command);
    for(const listener of this.listeners) listener(result);
    return result;
  }
  investigate(command:Command):Result {
    if(this.current.view!=='lab'||this.current.departed) return {state:this.investigation.state,accepted:false,message:'Open Room Zero to investigate.'};
    const result=this.investigation.dispatch(command);
    if(result.accepted)this.record({target:'case',command});
    return result;
  }
  reset(profile:ProfileId=this.current.profile,name=this.current.traveller.name,label=this.current.traveller.label):void {
    this.current=newTour(profile,travellerIdentity(name,label));
    this.generation++;
    this.history=[];this.overflow=false;this.completedJournal=[];
    this.investigation.reset();
    for(const listener of this.listeners)listener({state:this.current,accepted:true,message:`${this.name}: ${this.chapter.profiles[this.current.profile].question}`});
  }
  subscribe(listener:(result:TourResult)=>void):()=>void {this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  fork():WorldTourSession {
    const copy=new WorldTourSession();copy.current=this.current;copy.history=structuredClone(this.history);copy.overflow=this.overflow;copy.generation=this.generation;
    copy.completedJournal=this.completedJournal;
    copy.investigation.replaceFrom(this.investigation);return copy;
  }
  checkpoint(instruments:Checkpoint['instruments']):string {
    if(this.overflow)throw new Error('This journey exceeds the local save limit. Existing saves were preserved.');
    // Keep the v1 starting chapter and replay the earned travel event to derive the active city.
    const value:Checkpoint={version:1,chapter:CHAPTERS.london.id,profile:this.current.profile,traveller:this.current.traveller,events:this.history,instruments};
    const text=JSON.stringify(value);
    if(text.length>MAX_CHECKPOINT_BYTES||!decodeCheckpoint(text))throw new Error('The workspace could not be saved. Set the instruments down and retry.');
    return text;
  }
  restore(text:string):Checkpoint['instruments']|null {
    const value=decodeCheckpoint(text);if(!value)return null;
    const replay=new WorldTourSession();replay.reset(value.profile,value.traveller.name,value.traveller.label);
    for(const event of value.events){
      const result=event.target==='tour'?replay.dispatch(event.command):replay.investigate(event.command);
      if(!result.accepted)return null;
    }
    // Local storage never grants server authority. Adopt only a complete valid replay.
    this.generation++;
    this.current=replay.current;this.history=replay.history;this.overflow=false;this.completedJournal=replay.completedJournal;
    this.investigation.replaceFrom(replay.investigation);
    this.dispatch({type:'pause',value:true});
    return value.instruments;
  }
  private record(event:SavedEvent):void {
    // Preserve exact tick boundaries: merging across thaw would alter theft timing.
    if(this.history.length>=MAX_EVENTS){this.overflow=true;return;}
    this.history.push(structuredClone(event));
  }
}
