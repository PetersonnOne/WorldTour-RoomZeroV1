import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const device='hand-right';
const click=(uiClick,...parents)=>({uiClick,parents,device});
const check=(selector,expectText)=>({name:'ui_inspect',arguments:{entityIndex:'$panel',selector},expectText});
const head=(x,y,z,pitch=0,yaw=0)=>({name:'xr_set_transform',arguments:{device:'headset',position:{x,y,z},orientation:{pitch,yaw,roll:0}}});
const read=()=>[head(0,1.6,0),click('preview-read','preview-controls'),head(0,1.52,-.4)];
const overview=()=>[click('preview-overview','preview-controls'),head(0,1.6,0)];
const bench=()=>[click('preview-bench','preview-controls'),head(0,1.35,-.3,-20)];
const start=(captureStart,seconds=45)=>({captureStart,seconds});
const end=()=>({captureEnd:true});
const wait=waitMs=>({waitMs});
const steps=[
 {name:'xr_get_session_status',arguments:{},expectSessionActive:false},
 {name:'xr_accept_session',arguments:{}},
 {name:'xr_set_input_mode',arguments:{mode:'hand'}},
 {name:'ecs_find_entities',arguments:{namePattern:'^Case Panel$'},entityRef:'panel'},
 check('#departure-heading','LONDON / PARIS / CAIRO'),check('#pause-label','Resume'),
 click('pause','controls-row'),check('#pause-label','Pause'),...read(),
 start('final-three-city-notebook'),
];
for(let i=1;i<=3;i++)steps.push(click('departure-notebook','departure-view','departure-actions'),check('#status','Notebook '+i+'/3'),wait(1800));
steps.push(end(),click('reset','controls-row'),...read(),start('three-role-perspectives'));
for(const [profile,name]of [['detective','Detective Kai'],['writer','Mira Vale'],['tourist','My journey']]){
 steps.push(click('profile-'+profile,'tour-view','profile-row'),check('#profile-heading',name),wait(2500));
}
steps.push(end(),click('profile-detective','tour-view','profile-row'),...read(),
 start('local-contact-and-city-fact'),click('meet','tour-view','activity-row'),check('#energy-ledger','Vita 20'),wait(2000),
 click('city-stories','tour-view','departure-row'),check('#story-title','A name on a postcard'),wait(2500),
 click('story-correct','story-view','story-answer-row'),check('#story-progress','Source checks 1/4'),wait(2000),end(),
 click('story-back','story-view','story-answer-row'),...overview());
const route=JSON.parse(await readFile('scripts/smoke-tour-route.json','utf8'));
const a=route.findIndex(step=>step.uiClick==='go-market'),b=route.findIndex(step=>step.uiClick==='depart');
if(a<0||b<=a)throw Error('Expected route boundaries');
for(const step of structuredClone(route.slice(a,b))){delete step.saveResult;delete step.saveImage;if(step.uiClick||step.aimEntity)step.device=device;if(step.expectText==='FROZEN'){step.arguments.selector='#energy-ledger';step.expectText='Lumen 1';}steps.push(step);}
steps.push(...read(),start('charged-portal-needs-proof',15),click('depart','tour-view','departure-row'),check('#status','Complete Room Zero first'),wait(2500),end(),
 click('open-lab','tour-view','activity-row'),check('#lab-heading','ROOM ZERO / LONDON'),...read(),
 click('mascot-head','mascot-row'),start('compass-contextual-hint',15),click('mascot-hint','mascot-options','mascot-actions'),wait(4000),end(),wait(15000),
 click('mascot-off','mascot-options','mascot-mode-row'),...bench());
const lab=JSON.parse(await readFile('scripts/smoke-tour-proof.json','utf8'));
const stop=lab.findIndex(step=>step.uiClick==='return-tour');
if(stop<0)throw Error('Expected earned proof boundary');
for(const step of structuredClone(lab.slice(1,stop))){delete step.saveResult;delete step.saveImage;if(step.uiClick||step.aimEntity)step.device=device;steps.push(step);}
steps.push(...read(),click('return-tour','lab-view',{selector:'.row',text:'Return to city'}),head(0,1.6,0),...read(),
 start('london-to-paris-arrival'),click('depart','tour-view','departure-row'),check('#departure-heading','PORTAL READY / PARIS'),wait(2000),
 click('travel-next','departure-view','departure-actions'),check('#chapter-title','PARIS / EVENING SIGNAL'),
 {name:'xr_animate_to',arguments:{device:'headset',position:{x:0,y:1.35,z:-.2},orientation:{pitch:-30,yaw:0,roll:0},duration:.7}},wait(5000),end(),
 head(0,1.6,0),click('xr-exit','controls-row'),{name:'xr_get_session_status',arguments:{},expectSessionActive:false});
await mkdir('artifacts/demo-captures',{recursive:true});
const file=resolve('artifacts/demo-captures/supplemental-recipe.json');await writeFile(file,JSON.stringify(steps,null,2));
console.log('Prepared '+steps.length+' actual-input supplemental capture steps.');
if(!process.argv.includes('--prepare')){const run=spawnSync(process.execPath,['scripts/emulator-bridge.mjs',file],{stdio:'inherit',windowsHide:true});if(run.error)throw run.error;process.exitCode=run.status??1;}
