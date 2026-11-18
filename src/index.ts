/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { InvestigationSystem } from './xr/investigation-system.js';
import { getTraveller, setTraveller } from './application/tourist-preferences.js';
import { appendFieldGuide } from './ui/browser-field-guide.js';
import { appendGuideQuestion } from './ui/browser-guide-question.js';
import './ui/dossier.css';

// Optional browser/Quest-browser setup before entering XR. Names are rendered
// as text and remain local to this page; no account or external transmission.
const preferences=document.createElement('details');
preferences.className='traveller-setup';
const summary=document.createElement('summary');summary.textContent='Traveller setup and field guide';preferences.append(summary);
const form=document.createElement('form');
const nameLabel=document.createElement('label');nameLabel.textContent='Traveller or family name';
const nameInput=document.createElement('input');nameInput.name='traveller';nameInput.maxLength=32;nameInput.autocomplete='off';nameInput.placeholder='My journey';nameInput.setAttribute('aria-label','Traveller or family name');
nameLabel.append(nameInput);form.append(nameLabel);
const roleLabel=document.createElement('label');roleLabel.textContent='Travel profile';
const role=document.createElement('select');role.setAttribute('aria-label','Travel profile');
for(const label of ['individual','father','mother','family']){const option=document.createElement('option');option.value=label;option.textContent=label;role.append(option);}
roleLabel.append(role);form.append(roleLabel);
const save=document.createElement('button');save.type='submit';save.textContent='Use on next Tourist journey';form.append(save);
const notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent='Set this before entering XR. No real name is required.';form.append(notice);
form.addEventListener('submit',event=>{event.preventDefault();setTraveller(nameInput.value,role.value);notice.textContent=`Saved for this page: ${getTraveller().name}. Select My journey in the map to begin.`;});
for(const element of [nameInput,role,save])element.style.cssText='display:block;margin:8px 0;width:100%;box-sizing:border-box;padding:6px';
preferences.append(form);appendGuideQuestion(preferences);appendFieldGuide(preferences);
const support=document.createElement('p');support.setAttribute('role','status');preferences.append(support);
if(!isSecureContext)support.textContent='Immersive play requires HTTPS or localhost. Desktop preview may still be available.';
else if(!navigator.xr)support.textContent='Immersive AR is unavailable in this browser. Use a compatible headset browser or the development emulator.';
else void navigator.xr.isSessionSupported('immersive-ar').then(available=>{support.textContent=available?'Immersive AR is available. Enter XR when ready; browser permissions are still required.':'This browser does not currently offer immersive AR. The development emulator or a compatible headset is required.';}).catch(()=>{support.textContent='Immersive support could not be checked. Check device support and browser permissions.';});
document.body.append(preferences);
const privacy = document.createElement('a');
privacy.href = `${import.meta.env.BASE_URL}privacy.html`;
privacy.textContent = 'Privacy and controls';
privacy.target = '_blank';
privacy.rel = 'noopener noreferrer';
preferences.append(privacy);

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(InvestigationSystem);
}).catch((error: unknown) => {
  if (import.meta.env.DEV) console.error('ROOM ZERO initialisation failed', error);
  const message=document.createElement('p');
  message.textContent='ROOM ZERO could not initialise. Please reload or use a supported browser.';
  message.style.cssText='color:white;background:#10242e;padding:2rem;font:18px system-ui';
  document.body.append(message);
});
