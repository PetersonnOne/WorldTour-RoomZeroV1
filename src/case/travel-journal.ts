import type { CaseState } from './case-core.ts';
import type { StopId } from './tour-content.ts';
import type { TourState } from './tour-core.ts';
import { CHAPTERS } from './chapters.ts';
import { roomZeroDebrief } from './room-zero-content.ts';

export type JournalEntry = Readonly<{
  id: string;
  category: 'Question' | 'Fictional record' | 'Testimony' | 'Route guidance' | 'Instrument observation' | 'Reconstruction' | 'Outcome' | 'Scope' | 'Sourced city fact';
  title: string;
  text: string;
}>;
const categories: Record<StopId, JournalEntry['category']> = {
  arrival: 'Fictional record', market: 'Fictional record', quay: 'Testimony', gate: 'Route guidance',
};

// A derived, local notebook. It cannot grant evidence, rewards or completion.
// Collected testimony stays attributed even after a reconstruction contradicts it.
export function journalEntries(tour: TourState, investigation: CaseState): readonly JournalEntry[] {
  const chapter=CHAPTERS[tour.city];
  const entries: JournalEntry[] = [{id:'question', category:'Question', title:'What are we testing?', text:chapter.profiles[tour.profile].question}];
  for (const stop of tour.collected) entries.push({id:`stop:${stop}`, category:categories[stop], title:chapter.stops[stop].label, text:chapter.stops[stop].discovery});
  for (const stop of tour.insights){const story=chapter.stories[stop];entries.push({id:`city:${stop}`,category:'Sourced city fact',title:story.title,text:`${story.fact} Source: ${story.sourceLabel}. ${story.source}`});}
  for (const evidence of investigation.observed) entries.push({id:`instrument:${evidence}`, category:'Instrument observation', title:evidence, text:chapter.reconstruction.observations[evidence]});
  if (investigation.proved) entries.push({id:'proof', category:'Reconstruction', title:'An open light path', text:chapter.reconstruction.proof+' This does not establish who arranged the transfer.'});
  if (investigation.resolved) {
    const debrief=roomZeroDebrief(tour,investigation);
    entries.push({id:'outcome', category:'Outcome', title:tour.profile==='writer'?"Mira's field report":tour.profile==='tourist'?'Travel journal correction':"Kai's follow-up lead", text:chapter.profiles[tour.profile].outcome});
    entries.push({id:'debrief',category:'Scope',title:'Aim, meaning and next step',text:`Aim: ${debrief.aim}\nFinding: ${debrief.finding}\nWhy it matters: ${debrief.relevance}\nStill unknown: ${debrief.unknown}\nNext: ${debrief.next}`});
  }
  entries.push({id:'scope', category:'Scope', title:'About this chapter', text:`${chapter.fiction} Use Settings to save this notebook on this device. Nothing is published automatically.`});
  return Object.freeze(entries.map(entry=>Object.freeze(entry)));
}

export function journalPage(entries: readonly JournalEntry[], index: number,navigation=true): string {
  if (!entries.length) return 'No notebook entries yet.';
  const page=Number.isSafeInteger(index)&&index>=0?index%entries.length:0;
  const entry=entries[page];
  return `Notebook ${page+1}/${entries.length} | ${entry.category}: ${entry.title}\n${entry.text}${navigation?'\nTap Notebook for the next entry.':''}`;
}
