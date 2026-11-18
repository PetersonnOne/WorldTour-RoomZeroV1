// Package the exact audited production inventory. This does not publish.
import {readFile,writeFile,mkdir,lstat,readdir,realpath,copyFile} from 'node:fs/promises';
import {resolve,sep,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=resolve(root,'dist');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const raw=await readFile(resolve(root,'artifacts/production-inventory.json'));
const inventory=JSON.parse(raw),manifestHash=digest(raw);
const seen=[];
async function walk(folder){for(const name of await readdir(folder)){const file=resolve(folder,name),entry=await lstat(file);if(entry.isSymbolicLink())throw Error('Release symlink requires review');if(entry.isDirectory())await walk(file);else seen.push(relative(dist,file).replaceAll('\\','/'));}}
await walk(dist);
if(seen.length!==inventory.manifest.length)throw Error('Production tree changed after audit');
for(const entry of inventory.manifest){
  if(!seen.includes(entry.path)||entry.path.split('/').some(part=>part==='..'||!part))throw Error('Unexpected production path');
  const file=await realpath(resolve(dist,entry.path));if(!file.startsWith(dist+sep))throw Error('Production file escaped its directory');
  const bytes=await readFile(file);if(bytes.length!==entry.bytes||digest(bytes)!==entry.sha256)throw Error('Production file changed: '+entry.path);
}
const folder=resolve(root,'artifacts/verified-pages',manifestHash.slice(0,12));
if(!folder.startsWith(resolve(root,'artifacts')+sep))throw Error('Unexpected artifact destination');
await mkdir(folder,{recursive:true});
const zip=resolve(folder,'room-zero-release.zip'),receiptPath=resolve(folder,'package.json');
const prior=JSON.parse(await readFile(receiptPath,'utf8').catch(error=>{if(error.code==='ENOENT')return 'null';throw error;}));
let archive;
if(prior){archive=await readFile(zip);if(prior.manifestHash!==manifestHash||digest(archive)!==prior.sha256)throw Error('Existing release receipt does not match');}
else{
 const python='import sys,json,zipfile,pathlib\ns=json.load(sys.stdin)\np=pathlib.Path(s["zip"])\nt=p.with_suffix(".zip.tmp")\nwith zipfile.ZipFile(t,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for f in s["files"]: z.write(pathlib.Path(s["root"])/f,f)\nwith zipfile.ZipFile(t) as z:\n if z.testzip() is not None: raise RuntimeError("Archive CRC failed")\nt.rename(p)\n';
 const packed=spawnSync('python',['-c',python],{input:JSON.stringify({root:dist,zip,files:inventory.manifest.map(entry=>entry.path)}),encoding:'utf8',windowsHide:true,timeout:180000});
 if(packed.status!==0)throw Error('Archive preparation failed; existing files were preserved');
 archive=await readFile(zip);
}
const receipt={zip,manifestHash,sha256:digest(archive),archiveBytes:archive.length,files:inventory.files,productionBytes:inventory.totalBytes,scope:'File hashes and archive CRC verified; publication is separate.'};
await writeFile(receiptPath,JSON.stringify(receipt,null,2));
await writeFile(resolve(folder,'room-zero-release.sha256'),receipt.sha256+'  room-zero-release.zip\n');
if(process.argv.includes('--stage')){
 const checkout=resolve(root,'../.tool-cache/pages-release');
 const remote=spawnSync('git',['remote','get-url','origin'],{cwd:checkout,encoding:'utf8',windowsHide:true});
 if(remote.status!==0||remote.stdout.trim().replace(/\.git$/,'').toLowerCase()!=='https://github.com/petersonnone/world-tour-room-zero')throw Error('Hosting checkout does not match the owner-selected site');
 await mkdir(resolve(checkout,'.github/workflows'),{recursive:true});
 await copyFile(zip,resolve(checkout,'room-zero-release.zip'));
 await copyFile(resolve(folder,'room-zero-release.sha256'),resolve(checkout,'room-zero-release.sha256'));
 await copyFile(resolve(root,'release/pages-bundle.yml'),resolve(checkout,'.github/workflows/pages-bundle.yml'));
}
console.log(JSON.stringify(receipt));
