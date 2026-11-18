import {askGuide} from '../application/guide-questions.js';
export function appendGuideQuestion(parent:HTMLElement):void{
  const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('textarea');
  label.textContent='Ask the field guide';input.maxLength=1000;input.rows=3;input.placeholder='What evidence should I inspect?';input.setAttribute('aria-label','Question for the field guide');
  input.style.cssText='display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:6px';label.append(input);form.append(label);
  const button=document.createElement('button');button.type='submit';button.textContent='Ask in the game';button.style.cssText='padding:6px';form.append(button);
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Text fallback before entering XR. The in-game guide uses authored replies until you turn Online AI on.';form.append(status);
  form.addEventListener('submit',event=>{event.preventDefault();status.textContent=askGuide(input.value)?'Question sent to the in-game guide.':'Enter a question after the game has loaded.';});
  parent.append(form);
}
