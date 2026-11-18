import { CHAPTERS } from '../case/chapters.js';
import { STOP_IDS } from '../case/tour-content.js';
export function appendFieldGuide(parent:HTMLElement):void {
  const guide=document.createElement('details');
  const title=document.createElement('summary');title.textContent='City field guide and sources';guide.append(title);
  const scope=document.createElement('p');scope.textContent='City context is sourced below. Contacts, the relay and the investigation are fictional. These are not travel schedules or navigation instructions.';guide.append(scope);
  for(const chapter of Object.values(CHAPTERS)){
    const city=document.createElement('h3');
    city.textContent=chapter.city;
    guide.append(city);
    for(const stop of STOP_IDS){
      const story=chapter.stories[stop],entry=document.createElement('p'),name=document.createElement('strong');
      name.textContent=story.title;entry.append(name,document.createElement('br'),document.createTextNode(story.fact+' '));
      const source=document.createElement('a');source.href=story.source;source.textContent=story.sourceLabel;source.target='_blank';source.rel='noopener noreferrer';source.style.color='#8ff0cb';
      entry.append(source,document.createTextNode(` (checked ${story.verified})`));guide.append(entry);
    }
  }
  parent.append(guide);
}
