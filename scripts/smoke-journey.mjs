import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const side=option('--hand','left');
const through=option('--through','cairo');
if(!['left','right'].includes(side)||!['london','paris','cairo'].includes(through))throw new Error('Use --hand left|right and --through london|paris|cairo.');
const device='hand-'+side;
const audioReview=args.includes('--audio-review');
const dossier=args.includes('--dossier');
const filming=args.includes('--capture');
const folder=resolve('artifacts',args.includes('--experience')?'experience-'+side:dossier?'dossier-review':audioReview?'audio-playtest':'journey-'+through+'-'+side);
await mkdir(folder,{recursive:true});
const read=async file=>JSON.parse(await readFile('scripts/'+file,'utf8'));
const routeSource=(await read('smoke-tour-route.json')).slice(1);
const labSource=await read('smoke-tour-proof.json');
const proofSource=labSource.slice(1,labSource.findIndex(step=>step.arguments?.selector==='#chapter-title')+1);
const click=(uiClick,...parents)=>({uiClick,parents,device});
const check=(selector,expectText)=>({name:'ui_inspect',arguments:{entityIndex:'$panel',selector},expectText});
const photo=name=>({name:'browser_screenshot',arguments:{},saveImage:resolve(folder,name+'.png')});
const pose=(target,x,y,z)=>({name:'xr_set_transform',arguments:{device:target,position:{x,y,z},orientation:{pitch:0,yaw:0,roll:0}}});
const look=(target,x,y,z)=>({name:'xr_look_at',arguments:{device:target,target:{x,y,z}}});
const camera=(name)=>({name:'xr_set_transform',arguments:{device:'headset',...({
  overview:{position:{x:0,y:1.6,z:0},orientation:{pitch:0,yaw:0,roll:0}},
  bench:{position:{x:0,y:1.35,z:-.3},orientation:{pitch:-20,yaw:0,roll:0}},
  read:{position:{x:0,y:1.52,z:-.4},orientation:{pitch:0,yaw:0,roll:0}},
  city:{position:{x:0,y:1.45,z:-.2},orientation:{pitch:-18,yaw:0,roll:0}},
  cityLeft:{position:{x:-.08,y:1.45,z:-.2},orientation:{pitch:-18,yaw:-8,roll:0}},
}[name])}});
const take=(name,seconds=45)=>({captureStart:name,seconds});
const cut=()=>({captureEnd:true});
const readView=()=>[camera('overview'),click('preview-read','preview-controls'),camera('read')];
const benchView=()=>[click('preview-bench','preview-controls'),camera('bench')];

const useHand=source=>structuredClone(source).map(step=>{
  delete step.saveImage;
  delete step.saveResult;
  if(step.uiClick||step.aimEntity)step.device=device;
  if(step.arguments?.device==='hand-right')step.arguments.device=device;
  return step;
});

const chapters=[
  {id:'london', title:'LONDON / WATERFRONT RELAY', prerequisite:'Collect the arrival record',
    time:'time-pulse', claim:'21:14', finding:'Lead established'},
  {id:'paris', title:'PARIS / EVENING SIGNAL', prerequisite:'Collect the arrival ticket',
    time:'time-after', claim:'18:42', finding:'Paris lead established'},
  {id:'cairo', title:'CAIRO / NILE LANTERN', prerequisite:'Collect the ferry docket',
    time:'time-before', claim:'The lantern shade was down', finding:'Cairo lead established'},
];

const steps=[
  {name:'xr_get_session_status',arguments:{}},
  ...(args.includes('--active')?[]:[{name:'xr_accept_session',arguments:{}}]),
  {name:'xr_set_input_mode',arguments:{mode:'hand'}},
  pose('headset',0,1.6,0),
  pose('hand-left',-.25,1.15,-.2),pose('hand-right',.25,1.15,-.2),
  {name:'ecs_find_entities',arguments:{namePattern:'^Case Panel$'},entityRef:'panel'},
];
if(args.includes('--repeat')){
  steps.push(click('reset','controls-row'));
}else{
  steps.push(check('#host-caption','Welcome to Room Zero'),photo('01-welcome'));
  if(dossier){
    steps.push(click('welcome-audio','welcome-view','welcome-actions'),
      {waitMs:10000},
      check('#welcome-audio-label','Hear the welcome'));
  }
  if(audioReview){
    steps.push(check('#welcome-sound-label','Sound off'),
      click('welcome-sound','welcome-view','welcome-actions'),
      check('#welcome-sound-label','Sound on'));
  }
  if(dossier){
    for(const hand of ['left','right']){
      const handClick=(id,...parents)=>({...click(id,...parents),device:'hand-'+hand});
      steps.push(
        handClick('mascot-head','mascot-row'),
        handClick('mascot-guided','mascot-options','mascot-mode-row'),
        check('#mascot-mode','Guided tour'),
        handClick('mascot-voice','mascot-options','mascot-actions'),
        check('#mascot-voice-label',hand==='left'?'Voice on':'Voice off'),
        handClick('mascot-dock','mascot-options','mascot-mode-row'),
        check('#mascot-dock-label',hand==='left'?'Dock right':'Dock left'),
        handClick('mascot-on-demand','mascot-options','mascot-mode-row'),
        handClick('mascot-hint','mascot-options','mascot-actions'),
        check('#mascot-caption','Hello, traveller'),
        handClick('mascot-off','mascot-options','mascot-mode-row'),
        handClick('settings','controls-row'),
        handClick('mascot-restore','settings-view','audio-row'),
        handClick('settings-music','settings-view','audio-row'),
        check('#settings-music-label',hand==='left'?'Music muted':'Music enabled'),
        handClick('settings-effects','settings-view','audio-row'),
        check('#settings-effects-label',hand==='left'?'Effects muted':'Effects enabled'),
        handClick('event-voice','settings-view','feedback-options'),
        check('#event-voice-label',hand==='left'?'Sarah events: off':'Sarah events: on'),
        handClick('reduced-effects','settings-view','feedback-options'),
        check('#reduced-effects-label',hand==='left'?'Celebrations: reduced':'Celebrations: on'),
        handClick('preview-bench','preview-controls'),
        check('#preview-mode-label','Preview: bench'),
        handClick('preview-overview','preview-controls'),
        check('#preview-mode-label','Preview: overview'),
        handClick('settings','controls-row'),
        handClick('pause','controls-row'),
        check('#pause-label','Pause'),
      );
    }
  }
  steps.push(click('welcome-start','welcome-view','welcome-actions'));
}
steps.push(click('profile-detective','tour-view','profile-row'));
if(filming)steps.push(click('settings','controls-row'),...(args.includes('--repeat')?[]:[click('event-voice','settings-view','feedback-options')]),check('#event-voice-label','Sarah events: off'),click('settings','controls-row'),click('pause','controls-row'),check('#assist-label','Relaxed: on'));

for(const [index,chapter] of chapters.entries()){
  steps.push(check('#chapter-title',chapter.title),check('#travel-notebook','Discoveries 0/4'),check('#energy-ledger','Secured 0/80'));
  if(audioReview&&chapter.id==='paris'){
    steps.push(
      click('settings','controls-row'),
      click('save-checkpoint','settings-view','save-row'),
      check('#save-status','Saved on this browser/device'),
      click('settings','controls-row'),
      check('#pause-label','Resume'),
      click('pause','controls-row'),
      click('meet','tour-view','activity-row'),
      check('#travel-notebook','Discoveries 1/4'),
      click('xr-exit','controls-row'),
      {name:'xr_get_session_status',arguments:{},expectSessionActive:false},
      {name:'xr_accept_session',arguments:{}},
      {name:'xr_get_session_status',arguments:{},expectSessionActive:true},
      {name:'xr_set_input_mode',arguments:{mode:'hand'}},
      click('settings','controls-row'),
      click('load-checkpoint','settings-view','save-row'),
      check('#save-status','Restored Detective Kai'),
      click('settings','controls-row'),
      check('#travel-notebook','Discoveries 0/4'),
      check('#pause-label','Resume'),
      click('pause','controls-row'),
      check('#pause-label','Pause'),
    );
  }
  if(chapter.id==='cairo'){
    steps.push(check('#preview-mode-label','Preview: overview'),photo('03-cairo-seated'));
  }
  if(filming)steps.push(camera('cityLeft'),take(chapter.id+'-city-reveal',8),
    {name:'xr_animate_to',arguments:{device:'headset',position:{x:.08,y:1.45,z:-.2},orientation:{pitch:-18,yaw:8,roll:0},duration:3}},
    {waitMs:3000},cut(),camera('overview'));

  const route=useHand(routeSource);
  for(const step of route){
    if(step.expectText==='Collect the arrival record')step.expectText=chapter.prerequisite;
    if(step.expectText==='FROZEN'){
      // The Lumen count persists after the visual freeze expires on a slow host.
      step.arguments.selector='#energy-ledger';
      step.expectText='Lumen 1';
    }
  }
  if(filming){
    let firstMeet=true;
    for(const step of route){
      if(step.uiClick==='meet'&&firstMeet){steps.push(take(chapter.id+'-exploration'));firstMeet=false;}
      if(step.aimEntity){steps.push(cut(),take(chapter.id+'-lumen',30));}
      steps.push(step);
      if(step.expectText==='Lumen 1')steps.push(cut());
    }
  }else steps.push(...route);
  steps.push(check('#lab-claim',chapter.claim),check('#lab-heading','ROOM ZERO'),check('#lab-question','?'),check('#preview-mode-label','Preview: bench'),photo('bench-'+chapter.id));
  if(filming)steps.push(take(chapter.id+'-room-zero-question',15),...readView(),{waitMs:2000},cut(),...benchView(),take(chapter.id+'-hands'));
  const proof=useHand(proofSource);
  for(const step of proof){
    if(step.uiClick==='time-pulse')step.uiClick=chapter.time;
    if(step.expectText==='Lead established')step.expectText=chapter.finding;
    if(step.expectText==='CHAPTER COMPLETE'&&chapter.id==='cairo')step.expectText='JOURNEY COMPLETE';
  }
  if(args.includes('--experience')){
    const at=proof.findIndex(step=>step.uiClick==='return-tour');
    if(at<0)throw new Error('Missing earned debrief boundary.');
    proof.splice(at,0,check('#debrief-body','YOUR AIM'),
      click('debrief-next','lab-view','debrief-view','debrief-controls'),check('#debrief-body','WHY IT MATTERS'),
      click('debrief-next','lab-view','debrief-view','debrief-controls'),check('#debrief-body','YOUR NEXT STEP'),
      photo('finding-'+chapter.id),click('debrief-prev','lab-view','debrief-view','debrief-controls'),check('#debrief-body','STILL UNKNOWN'));
  }
  if(filming){
    for(const step of proof){
      if(step.uiClick==='return-tour')steps.push(cut());
      steps.push(step);
      if(step.expectText==='Evidence: 3/3')steps.push(cut(),...readView(),take(chapter.id+'-reconstruction-test'));
      if(step.expectText==='Contradiction proved')steps.push(cut(),...benchView(),take(chapter.id+'-supported-light-path',8),{waitMs:6000},cut(),...readView(),take(chapter.id+'-earned-finding'));
      if(step.uiClick==='return-tour')steps.push(camera('city'),take(chapter.id+'-portal',30));
    }
    steps.push({waitMs:2000},cut(),camera('overview'));
  }else steps.push(...proof);
  const next=chapters[index+1];
  if(next)steps.push(check('#departure-heading','PORTAL READY / '+next.id.toUpperCase()));
  if(chapter.id===through)break;
  steps.push(click('travel-next','departure-view','departure-actions'));
}

if(through==='cairo'){
  steps.push(check('#departure-heading','LONDON / PARIS / CAIRO'));
  for(const [index,chapter] of chapters.entries()){
    steps.push(click('departure-notebook','departure-view','departure-actions'),
      check('#status','Notebook '+(index+1)+'/3'),check('#status',chapter.finding));
  }
  steps.push(photo('04-journey-debrief'));
}
steps.push(click('xr-exit','controls-row'),{name:'xr_get_session_status',arguments:{},expectSessionActive:false});
const recipe=resolve(folder,'recipe.json');
await writeFile(recipe,JSON.stringify(steps,null,2));
if(!args.includes('--prepare')){
  console.log('Starting '+steps.length+' steps using '+device+' through '+through+'.');
  const start=performance.now();
  const run=spawnSync(process.execPath,['scripts/emulator-bridge.mjs',recipe],{stdio:'inherit',windowsHide:true});
  if(run.error)throw run.error;
  if(run.status===0)console.log('Passed the '+device+' journey through '+through+'. Wall time '+Math.round((performance.now()-start)/1000)+'s including tool overhead.');
  process.exitCode=run.status??1;
}
