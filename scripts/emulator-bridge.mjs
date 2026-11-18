// Persistent client for the SDK's public MCP stdio bridge. No direct scene writes.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import {previewInputPoint} from '../src/application/preview-frame.ts';
import {captureDriver} from './capture-driver.mjs';
const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const bridgeEnv={...process.env,PLAYWRIGHT_BROWSERS_PATH:resolve(projectRoot,'../.tool-cache/browsers')};
if(process.platform==='win32'&&!bridgeEnv.NODE_OPTIONS?.includes('--use-system-ca'))bridgeEnv.NODE_OPTIONS=[bridgeEnv.NODE_OPTIONS,'--use-system-ca'].filter(Boolean).join(' ');
const child=spawn(process.execPath,[resolve(projectRoot,'node_modules/@iwsdk/cli/dist/cli.js'),'mcp','stdio'],{cwd:projectRoot,env:bridgeEnv,stdio:['pipe','pipe','pipe'],windowsHide:true});
const pending=new Map(); let sequence=0;
const lines=createInterface({input:child.stdout});
lines.on('line',line=>{
  try { const message=JSON.parse(line); const entry=pending.get(message.id);
    if(entry) { clearTimeout(entry.timer); pending.delete(message.id); message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result); }
  } catch { /* Ignore non-protocol diagnostics. */ }
});
child.stderr.on('data',()=>{});
child.on('exit',()=>{for(const entry of pending.values()) {clearTimeout(entry.timer);entry.reject(new Error('SDK bridge exited'));} pending.clear();});
const request=(method,params)=>new Promise((resolve,reject)=>{
  const id=++sequence;
  const render=method==='tools/call'&&/^(?:ui_render_preview|asset_render_preview|scene_render_file)$/.test(params?.name);
  const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`SDK bridge timeout: ${method}`));},render?300000:90000);
  pending.set(id,{resolve,reject,timer});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
});
try {
  await request('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'room-zero-smoke',version:'1.0.0'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  if(process.argv[2]==='--tool-schema') {
    const listing=await request('tools/list',{}),tool=listing.tools.find(tool=>tool.name===process.argv[3]);
    if(!tool)throw new Error('Requested public SDK tool is not available.');
    console.log(JSON.stringify(tool,null,2));
  } else if(process.argv[2]==='--performance-schemas') {
    const listing=await request('tools/list',{});
    console.log(JSON.stringify(listing.tools.filter(tool=>/^browser_/.test(tool.name)&&/performance|profil|frame rate|viewport|resize/i.test(tool.description)),null,2));
  } else if(process.argv[2]==='--media-schemas') {
    const listing=await request('tools/list',{});
    console.log(JSON.stringify(listing.tools.filter(tool=>/^browser_/.test(tool.name)&&/record|capture|video|viewport|screenshot/i.test(JSON.stringify(tool))),null,2));
  } else if(process.argv[2]==='--input-schemas') {
    const listing=await request('tools/list',{});
    console.log(JSON.stringify(listing.tools.filter(tool=>/xr_(animate_to|set_gamepad_state|set_input_mode|get_device_state)|browser_get_console_logs/.test(tool.name)),null,2));
    process.exitCode=0;
  } else {
  const steps=process.argv[2] ? JSON.parse(readFileSync(process.argv[2],'utf8')) : [{name:'xr_get_session_status',arguments:{}}];
  const refs=new Map();
  let previewMode;
  let activeTab;
  const bound=args=>activeTab?{...args,expectedTab:activeTab}:args;
  const contentOf=result=>result.structuredContent??result.content?.filter(v=>v.type==='text').map(v=>{try{return JSON.parse(v.text);}catch{return v.text;}});
  // SDK warnings can precede the data, and tab metadata can follow an array.
  const primary=content=>Array.isArray(content)?content.find(v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).some(key=>key!=='_tab'))??content.find(Array.isArray)??content[0]:content;
  const payload=result=>primary(contentOf(result));
  const inputPoint=async point=>{
    if(!refs.has('panel'))return point;
    if(previewMode===undefined){
      const read=await request('tools/call',{name:'ui_inspect',arguments:bound({entityIndex:refs.get('panel'),selector:'#preview-mode-label'})});
      if(read.isError)throw new Error('Cannot observe preview input frame.');
      const label=payload(read)?.elements?.[0]?.text??'';
      previewMode=label==='Preview: overview'?'overview':label==='Preview: bench'?'bench':label==='Preview: read'?'read':null;
    }
    return previewMode?previewInputPoint(point,previewMode):point;
  };
  const pointInWorld=async(point)=>{
    if(!refs.has('workspace')){
      const found=await request('tools/call',{name:'ecs_find_entities',arguments:bound({namePattern:'^Workspace Anchor$'})});
      const data=payload(found),observed=Array.isArray(data)?data[0]:data;
      if(found.isError||observed.entities?.length!==1)throw new Error('Observe exactly one Workspace Anchor.');
      refs.set('workspace',observed.entities[0].entityIndex);
    }
    const result=await request('tools/call',{name:'ecs_query_entity',arguments:bound({entityIndex:refs.get('workspace')})});
    const data=payload(result),observed=Array.isArray(data)?data[0]:data;
    const transform=observed.components.find(c=>c.componentId==='Transform').values;
    const [qx,qy,qz,qw]=transform.orientation,[sx,sy,sz]=transform.scale,[px,py,pz]=transform.position;
    const x=point.x*sx,y=point.y*sy,z=point.z*sz;
    const tx=2*(qy*z-qz*y),ty=2*(qz*x-qx*z),tz=2*(qx*y-qy*x);
    return {x:px+x+qw*tx+qy*tz-qz*ty,y:py+y+qw*ty+qz*tx-qx*tz,z:pz+z+qw*tz+qx*ty-qy*tx};
  };
  const capture=captureDriver(async(name,args)=>{
    const result=await request('tools/call',{name,arguments:bound(args)});
    if(result.isError)throw Error('Recording SDK command failed: '+name);
    return payload(result);
  },projectRoot);
  for(const step of steps) {
    if(await capture(step))continue;
    if(step.waitMs!==undefined){
      if(!Number.isInteger(step.waitMs)||step.waitMs<0||step.waitMs>15000)throw Error('Use a bounded local wait of at most fifteen seconds.');
      await new Promise(done=>setTimeout(done,step.waitMs));console.log(JSON.stringify({waitMs:step.waitMs}));continue;
    }
    if(step.aimEntity){
      if(!refs.has(step.aimEntity))throw new Error('Observe target entity first.');
      const observed=await request('tools/call',{name:'ecs_query_entity',arguments:bound({entityIndex:refs.get(step.aimEntity)})});
      if(observed.isError)throw new Error('Target pose query failed.');
      const transform=payload(observed).components.find(c=>c.componentId==='Transform').values;
      const [x,y,z]=transform.position;
      const aimed=await request('tools/call',{name:'xr_look_at',arguments:bound({device:step.device??'hand-right',target:await inputPoint(await pointInWorld({x,y:y+(step.height??.06),z}))})});
      if(aimed.isError)throw new Error('Could not aim at observed target.');
      console.log(JSON.stringify({aimEntity:step.aimEntity,position:[x,y,z]}));continue;
    }
    // Resolve UIKit coordinates from the live public layout, never pixels or
    // private engine objects. Parent centres are relative to their parents.
    if(step.uiClick){
      const panel=refs.get('panel');if(panel===undefined)throw new Error('Observe Case Panel first.');
      let x=0,y=0;
      for(const id of [...(step.parents??[]),step.uiClick]){
        const selector=typeof id==='string'?'#'+id:id.selector;
        const measured=await request('tools/call',{name:'ui_inspect',arguments:bound({entityIndex:panel,selector})});
        if(measured.isError)throw new Error('UI measurement failed: '+JSON.stringify(id)+' '+JSON.stringify(contentOf(measured)));
        const elements=payload(measured)?.elements;
        const element=typeof id==='string'?elements?.[0]:elements?.find(element=>element.text===id.text);
        if(!element?.state?.visible||!element?.state?.displayed)throw new Error('Hidden UI target: '+id);
        const centre=element.layout.relativeCenter;x+=centre[0];y+=centre[1];
      }
      const scene=JSON.parse(readFileSync('public/scenes/main.iwsdk.scene.json','utf8'));
      const findNode=nodes=>nodes.flatMap(node=>[node,...findNode(node.children??[])]);
      const transform=findNode(scene.nodes).find(node=>node.id==='case-panel').transform;
      if(transform.rotationDeg?.some(value=>value!==0))throw new Error('Click helper expects authored identity panel rotation.');
      const scale=transform.scale??1;
      if(typeof scale!=='number')throw new Error('Click helper expects uniform panel scale.');
      const target=await pointInWorld({x:transform.position[0]+x*scale*.01,y:transform.position[1]+y*scale*.01,z:transform.position[2]});
      for(const [name,args] of [['xr_look_at',{device:step.device??'hand-right',target:await inputPoint(target)}],['xr_select',{device:step.device??'hand-right',duration:.2}]]){
        const acted=await request('tools/call',{name,arguments:bound(args)});
        if(acted.isError)throw new Error('XR click failed: '+step.uiClick);
      }
      console.log(JSON.stringify({uiClick:step.uiClick,target}));previewMode=undefined;continue;
    }
    const args={...step.arguments};
    if(/^hand-/.test(args.device??''))for(const key of ['position','target'])if(args[key])args[key]=await inputPoint(args[key]);
    for(const [key,value] of Object.entries(args)) if(typeof value==='string' && value.startsWith('$')) {
      if(!refs.has(value.slice(1))) throw new Error('Missing observed runtime reference: '+value);
      args[key]=refs.get(value.slice(1));
    }
    const guarded=/^(?:ecs_|xr_|ui_inspect$|browser_(?:screenshot|reload_page|get_console_logs)$)/.test(step.name);
    const result=await request('tools/call',{name:step.name,arguments:guarded?bound(args):args});
    const content=contentOf(result);
    if(result.isError) { console.log(JSON.stringify({tool:step.name,error:true,result:content}));process.exitCode=1;break; }
    const data=primary(content);
    if(typeof step.expectSessionActive==='boolean'&&data?.sessionActive!==step.expectSessionActive){
      throw new Error('Unexpected XR session state. Expected active='+step.expectSessionActive+'.');
    }
    if(step.expectPosition){
      const position=data?.components?.find(c=>c.componentId==='Transform')?.values?.position;
      if(!position||!step.expectPosition.every((value,index)=>Math.abs(value-position[index])<.002))throw new Error('Observed entity transform did not reach expected position.');
    }
    if(step.expectText && !data?.elements?.some(element=>element.text?.includes(step.expectText))) {
      throw new Error(`Expected UI text after ${step.name}: ${step.expectText}`);
    }
    if(step.expectEntityName && !data?.entities?.some(entity=>entity.name===step.expectEntityName)) {
      throw new Error(`Expected live entity after ${step.name}: ${step.expectEntityName}`);
    }
    if(Number.isInteger(step.expectEntityCount)&&data?.entities?.length!==step.expectEntityCount)throw new Error('Unexpected live entity count.');
    if(step.entityRef) {
      const entities=data?.entities;
      if(entities?.length!==1) throw new Error('Expected exactly one named runtime entity.');
      refs.set(step.entityRef,entities[0].entityIndex);
      if(step.entityRef==='panel')activeTab=data._tab;
    }
    if(['browser_reload','browser_reload_page'].includes(step.name)){refs.clear();activeTab=undefined;previewMode=undefined;}
    if(step.saveImage) {
      const image=result.content?.find(item=>item.type==='image');
      if(image) writeFileSync(step.saveImage,Buffer.from(image.data,'base64'));
      else {
        const path=data?.screenshotPath;
        if(!path) throw new Error('SDK returned no screenshot file.');
        copyFileSync(path,step.saveImage);
      }
    }
    const entry={tool:step.name,error:result.isError ?? false,result:content};
    if(step.saveResult) writeFileSync(step.saveResult,JSON.stringify(entry,null,2));
    const logged=JSON.stringify(entry,(key,value)=>['browser','imageData','namedParts','history'].includes(key)?undefined:value);
    console.log(logged.length>7000?JSON.stringify({tool:entry.tool,error:entry.error,truncated:true,resultSummary:logged.slice(0,6000)}):logged);
    if(result.isError) {process.exitCode=1;break;}
  }
  }
} catch(error) { console.error(error.message);process.exitCode=1; }
finally {lines.close();child.stdin.end();child.kill();}
