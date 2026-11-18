import {createConnection} from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import './patch-iwsdk-windows.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const env={...process.env};
env.PLAYWRIGHT_BROWSERS_PATH=resolve(root,'../.tool-cache/browsers');
if(process.platform==='win32' && !env.NODE_OPTIONS?.includes('--use-system-ca')) {
  env.NODE_OPTIONS=[env.NODE_OPTIONS,'--use-system-ca'].filter(Boolean).join(' ');
}
const args=process.argv.includes('--stop')?['dev','down']:
  ['dev','restart','--open','--foreground','--ai-mode',process.argv.includes('--headless')?'agent':'collaborate','--timeout','600000'];
const child=spawn(process.execPath,[resolve(root,'node_modules/@iwsdk/cli/dist/cli.js'),...args],
  {cwd:root,env,stdio:'inherit',windowsHide:true});
child.on('error',error=>{console.error(error.message); process.exitCode=1;});
const previewStillListening=()=>new Promise(resolveProbe=>{
  const socket=createConnection({host:'127.0.0.1',port:8081});let settled=false;
  const finish=open=>{if(settled)return;settled=true;socket.destroy();resolveProbe(open);};
  socket.once('connect',()=>finish(true));socket.once('error',()=>finish(false));socket.setTimeout(1000,()=>finish(true));
});
child.on('exit',async code=>{
  process.exitCode=code ?? 1;
  if(code===0&&process.argv.includes('--stop')){
    for(let attempt=0;attempt<3;attempt++){if(!await previewStillListening())return;await new Promise(resolveWait=>setTimeout(resolveWait,300));}
    console.error('SDK reported shutdown, but local preview port 8081 is still open. Verify process ownership before cleanup.');process.exitCode=1;
  }
});
process.on('SIGINT',()=>child.kill('SIGINT'));
process.on('SIGTERM',()=>child.kill('SIGTERM'));
