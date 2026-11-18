// Sequential native input recipes. Never injects domain state or calls paid providers.
import {readFile,writeFile,mkdir,open} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const value=flag=>{const i=process.argv.indexOf(flag);return i<0?null:process.argv[i+1];};
const count=Number(value('--count')??10),runId=value('--run-id');
if(!Number.isInteger(count)||count<1||count>10||!runId||!/^chapter-[a-z0-9-]{1,60}$/.test(runId))throw new Error('Use --count 1..10 --run-id chapter-UNIQUE-ID');
const folder=resolve(root,'artifacts',runId);await mkdir(folder); // Never overwrite a prior run.
const load=async name=>JSON.parse(await readFile(resolve(root,'scripts',name),'utf8'));
const route=await load('smoke-tour-route.json'),proof=await load('smoke-tour-proof.json');
const click=(uiClick,parents)=>({uiClick,parents});
const inspect=(selector,expectText)=>({name:'ui_inspect',arguments:{entityIndex:'$panel',selector},expectText});
const controls=['controls-row'],routeParents=['tour-view','route-row'],activity=['tour-view','activity-row'];
const profiles=['detective','writer','tourist'];
const outcomes={detective:'Lead established',writer:'Field report:',tourist:'Journal corrected:'};
const onward='Travel to Paris for the next investigation';
const report={scope:'Consecutive emulated full chapters using real SDK hand input. No physical Quest or human playtest claim. No microphone or paid model calls.',runId,requested:count,completed:0,status:'running',runs:[]};
const save=()=>writeFile(resolve(folder,'summary.json'),JSON.stringify(report,null,2));await save();
for(let index=0;index<count;index++){
  const profile=profiles[index%profiles.length],steps=[
    {name:'xr_get_session_status',arguments:{}},{name:'xr_accept_session',arguments:{}},{name:'xr_set_input_mode',arguments:{mode:'hand'}},
    ...['left','right'].map(side=>({name:'xr_set_select_value',arguments:{device:'hand-'+side,value:0}})),
    ...['left','right'].map(side=>({name:'xr_set_transform',arguments:{device:'hand-'+side,position:{x:side==='left'?-.25:.25,y:1.15,z:-.2}}})),
    {name:'ecs_find_entities',arguments:{namePattern:'^Case Panel$'},entityRef:'panel'},click('reset',controls),click('profile-'+profile,['tour-view','profile-row']),
  ];
  for(const step of structuredClone(route.slice(1))){
    if(step.uiClick==='bank')steps.push(click('go-arrival',routeParents),click('recover',activity),click('go-gate',routeParents));
    if(step.uiClick==='open-lab'&&steps.some(s=>s.uiClick==='bank')){
      steps.push(click('pause',controls),inspect('#pause-label','Resume'),click('go-market',routeParents),inspect('#travel-notebook','Departure gate'));
      if(index%2===1)steps.push(click('xr-exit',controls),{name:'xr_get_session_status',arguments:{}},{name:'xr_accept_session',arguments:{}},inspect('#pause-label','Resume'));
      steps.push(click('pause',controls));
    }
    if(step.expectText==='FROZEN'){step.arguments.selector='#energy-ledger';step.expectText='Lumen 1';}
    steps.push(step);
    if(step.name==='xr_select')steps.push(click('pause',controls));
    if(step.arguments?.selector==='#energy-ledger'&&step.expectText==='Lumen 1')steps.push(click('pause',controls));
  }
  const reconstruction=structuredClone(proof.slice(1,29));
  for(const step of reconstruction){if(step.arguments?.selector==='#outcome')step.expectText=outcomes[profile];if(step.arguments?.selector==='#onward-brief')step.expectText=onward;}
  steps.push(...reconstruction,click('departure-notebook',['departure-view','departure-actions']),inspect('#status',outcomes[profile]),
    {name:'ecs_find_entities',arguments:{withComponents:['Evidence','Grabbed']},expectEntityCount:0},click('reset',controls),inspect('#travel-notebook','Discoveries 0/4'),click('xr-exit',controls),inspect('#pause-label','Resume'),{name:'xr_get_session_status',arguments:{}});
  const side=index%2===1?'hand-left':'hand-right';
  if(side==='hand-left')for(const step of steps){if(step.uiClick||step.aimEntity)step.device=side;if(step.arguments?.device==='hand-right'&&['xr_animate_to','xr_select','xr_look_at'].includes(step.name))step.arguments.device=side;}
  // Only reconstruction select-value entries change sides; the initial two-hand release stays intact.
  if(side==='hand-left')for(const step of reconstruction)if(step.name==='xr_set_select_value')step.arguments.device=side;
  for(const step of steps){delete step.saveImage;if(step.saveResult)step.saveResult=resolve(folder,'run-'+(index+1)+'-'+step.saveResult.split('/').at(-1));}
  const recipe=resolve(folder,'run-'+(index+1)+'.json');await writeFile(recipe,JSON.stringify(steps,null,2));
  const log=await open(resolve(folder,'run-'+(index+1)+'.log'),'wx'),errors=await open(resolve(folder,'run-'+(index+1)+'.err'),'wx');
  const startedAt=new Date().toISOString();
  const code=await new Promise((resolveRun,reject)=>{const child=spawn(process.execPath,['scripts/emulator-bridge.mjs',recipe],{cwd:root,stdio:['ignore',log.fd,errors.fd],windowsHide:true});child.on('error',reject);child.on('exit',code=>resolveRun(code??1));});
  await log.close();await errors.close();report.runs.push({index:index+1,profile,startedAt,finishedAt:new Date().toISOString(),code,hand:side,steps:steps.length});
  if(code!==0){report.status='failed';await save();console.error('Native chapter failed at run '+(index+1)+'; no retry.');process.exitCode=1;break;}
  report.completed++;await save();console.log('Completed native chapter '+(index+1)+'/'+count+' ('+profile+').');
}
if(report.completed===count){report.status='passed';await save();}
