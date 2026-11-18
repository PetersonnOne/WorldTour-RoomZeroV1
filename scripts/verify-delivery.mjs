// Prepare and inspect only this project's generated production directory.
import {readdir,readFile,writeFile,unlink,lstat,realpath,mkdir} from 'node:fs/promises';
import {resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url)),output=resolve(root,'dist');
if(await realpath(output)!==output)throw new Error('Unexpected production output path');
for(const name of ['scenes/AGENTS.md','ui/AGENTS.md']){
  const file=resolve(output,name);if(!file.startsWith(output+sep))throw new Error('Output cleanup escaped dist');
  const entry=await lstat(file).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  if(entry){if(!entry.isFile()||entry.isSymbolicLink())throw new Error('Unexpected instruction-copy type');await unlink(file);}
}
async function list(folder){const items=[];for(const name of await readdir(folder)){const file=resolve(folder,name),entry=await lstat(file);if(entry.isSymbolicLink())throw new Error('Production symlinks are not permitted');if(entry.isDirectory())items.push(...await list(file));else if(entry.isFile())items.push(file);}return items;}
const files=await list(output),manifest=[];
const speechSource=await readFile(resolve(root,'src/audio/sarah-recordings.ts'),'utf8');
const speechJson=/ = ([\s\S]+);\s*$/.exec(speechSource)?.[1];
if(!speechJson)throw new Error('Missing prerecorded speech catalogue');
const recordings=Object.values(JSON.parse(speechJson));
for(const filename of recordings){
  if(typeof filename!=='string'||!/^[a-z0-9-]+\.mp3$/.test(filename))throw new Error('Invalid prerecorded speech asset path');
  if(!files.includes(resolve(output,'audio/sarah',filename)))throw new Error('Missing packaged Sarah recording: '+filename);
}
for(const file of files){
  const name=relative(output,file).replaceAll('\\','/');
  if(/(?:^|\/)(?:\.env(?:\.|$)|\.iwsdk|\.git|artifacts|output|AGENTS\.md)(?:\/|$)/i.test(name)||/\.(?:pem|key|p12|pfx|map)$/i.test(name))throw new Error('Private or source-only release file: '+name);
  const bytes=await readFile(file);
  if(/\.(?:js|html|json|uikitml|txt)$/i.test(name)&&/OPENROUTER_API_KEY|sk-(?:or-v1-)?[A-Za-z0-9_-]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(bytes.toString('utf8')))throw new Error('Credential pattern in production file: '+name);
  manifest.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const report={scope:'Static production-file inventory and credential-pattern check. Raw total is not measured browser transfer or headset load time. License review and device testing are separate gates.',files:manifest.length,totalBytes:manifest.reduce((sum,file)=>sum+file.bytes,0),privateFilesFound:false,manifest};
await mkdir(resolve(root,'artifacts'),{recursive:true});await writeFile(resolve(root,'artifacts/production-inventory.json'),JSON.stringify(report,null,2));
console.log('Production inventory: '+report.files+' files, '+report.totalBytes+' bytes; '+recordings.length+' Sarah recordings; private-file and credential-pattern checks passed.');
