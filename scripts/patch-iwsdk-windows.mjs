import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Development-only compatibility for the pinned IWSDK 1.0.1 Windows runtime.
// Preserve identity comparison and ownership enforcement. Avoid a PowerShell
// startup for every process-birth query; compile the exact same .NET property.
if (process.platform === 'win32') {
  const sourcePath=fileURLToPath(new URL('./ProcessIdentity.cs',import.meta.url));
  const hash=createHash('sha256').update(readFileSync(sourcePath)).digest('hex').slice(0,16);
  const cache=fileURLToPath(new URL('../../.tool-cache/native/',import.meta.url));
  mkdirSync(cache,{recursive:true});
  const helper=join(cache,`process-identity-${hash}.exe`);
  const receipt=helper+'.json';
  let trusted=false;
  if(existsSync(helper) && existsSync(receipt)) {
    const record=JSON.parse(readFileSync(receipt,'utf8'));
    trusted=record.sourceHash===hash && record.binaryHash===createHash('sha256').update(readFileSync(helper)).digest('hex');
  }
  if(!trusted) {
    throw new Error('Verified Windows helper missing or changed. Run pwsh -NoProfile -File scripts/setup-windows.ps1 before starting development. SDK unchanged.');
  }
  const files=[['@iwsdk/cli/dist/cli.js',1],['@iwsdk/cli/dist/index.js',1],['@iwsdk/vite-plugin-dev/dist/index.js',2]];
  const updates=[];
  for(const [relative,expected] of files) {
    const path=fileURLToPath(new URL(`../node_modules/${relative}`,import.meta.url));
    const source=readFileSync(path,'utf8');
    const pattern=/(?:\/\*ROOM_ZERO_IDENTITY\*\/)?execFileSync\((?:'powershell\.exe'|"(?:[^"\\]|\\.)*process-identity-[a-f0-9]+\.exe"),\s*\[[\s\S]{0,500}?\],\s*\{[\s\S]{0,350}?\}\)/g;
    let count=0;
    let patched=source.replace(pattern,()=>{count++;return `/*ROOM_ZERO_IDENTITY*/execFileSync(${JSON.stringify(helper)}, [String(pid)], {encoding:'utf8',timeout:30000,windowsHide:true,stdio:['ignore','pipe','ignore']})`;});
    if(count!==expected) throw new Error(`Unexpected pinned SDK identity probe count in ${relative}; review before proceeding.`);
    let locks=0;
    patched=patched.replace(/(const LOCK_TIMEOUT_MS(?:\$1)? = )(5_000|30_000);/g,(_whole,prefix)=>{locks++;return prefix+'30_000;';});
    if(locks!==expected) throw new Error(`Unexpected pinned SDK lock wait count in ${relative}.`);
    let ownerProbes=0;
    patched=patched.replace(/socket\.setTimeout\((?:750|30_000), \(\) => finish\(\{ state: 'unknown', reason: 'Owner probe timed out' \}\)\);/g,()=>{
      ownerProbes++;return "socket.setTimeout(30_000, () => finish({ state: 'unknown', reason: 'Owner probe timed out' }));";
    });
    if(ownerProbes!==1)throw new Error(`Unexpected pinned SDK ownership probe count in ${relative}.`);
    if(patched!==source) updates.push({path,patched});
  }
  // Validate every pinned file before mutating any of them.
  for(const {path,patched} of updates)writeFileSync(path,patched);
  console.log('IWSDK Windows identity helper verified; ownership checks retained; lock/probe waits 30s.');
}
