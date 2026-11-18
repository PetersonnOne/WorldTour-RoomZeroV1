import {providerFlags} from './api-policy.mjs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
const root=fileURLToPath(new URL('../',import.meta.url)),recordPath=resolve(root,'.iwsdk/local-api.json');
const removeOwned=async(token)=>{try{const record=JSON.parse(await readFile(recordPath,'utf8'));if(record.token===token)await unlink(recordPath);}catch{/* No owned record remains. */}};
if(process.argv.includes('--stop')){
  let record;
  try{record=JSON.parse(await readFile(recordPath,'utf8'));}catch(error){if(error.code==='ENOENT'){console.log('No managed local API session.');process.exit(0);}throw new Error('Cannot verify the local API session record.');}
  if(record.version!==1||typeof record.token!=='string'||!/^[a-f0-9]{64}$/.test(record.token)||typeof record.origin!=='string')throw new Error('Invalid local API ownership record.');
  try{
    const response=await fetch('http://127.0.0.1:8787/api/dev/shutdown',{method:'POST',headers:{Authorization:'Bearer '+record.token,Origin:record.origin},signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw new Error('Ownership check rejected; no process was stopped.');
    await response.json();await removeOwned(record.token);console.log('Managed local API stopped.');
  }catch(error){if(error.cause?.code==='ECONNREFUSED'){await removeOwned(record.token);console.log('The local API was already stopped.');}else throw new Error('Local API stop could not be verified; ownership record retained.');}
}else{
  const env={...process.env,...providerFlags(process.argv)};
  const token=randomBytes(32).toString('hex');env.ROOM_ZERO_DEV_SHUTDOWN_TOKEN=token;
  await mkdir(resolve(root,'.iwsdk'),{recursive:true});
  const child=spawn(process.execPath,['--use-system-ca','--experimental-strip-types','--env-file-if-exists=.env',resolve(root,'server/start.ts')],{cwd:root,env,stdio:['inherit','inherit','inherit','ipc'],windowsHide:true});
  child.on('message',async message=>{
    if(message?.type==='room-zero-api-ready'&&typeof message.origin==='string'){
      try{await writeFile(recordPath,JSON.stringify({version:1,token,origin:message.origin}),{flag:'wx',mode:0o600});}
      catch{child.send({type:'room-zero-api-stop'});process.stderr.write('Local API ownership record already exists or cannot be saved.\n');process.exitCode=1;}
    }
  });
  child.on('error',()=>{process.stderr.write('The local API could not start.\n');process.exitCode=1;});
  child.on('exit',code=>{void removeOwned(token);process.exitCode=process.exitCode||code||0;});
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{if(child.connected)child.send({type:'room-zero-api-stop'});});
}
