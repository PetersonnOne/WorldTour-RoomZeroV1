// Development-only launcher; no credentials are read or printed by this wrapper.
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const packageRoot=resolve(homedir(),'AppData/Local/npm-cache/_npx/d92e2294f5e1a698/node_modules/meshy-cli');
const packageInfo=JSON.parse(readFileSync(resolve(packageRoot,'package.json'),'utf8'));
if(packageInfo.version!=='0.8.5')throw new Error('Review the Meshy launcher against the installed CLI version.');
const keyringPath=resolve(packageRoot,'dist/internal/keyring.js');
const source=readFileSync(keyringPath,'utf8');
const matches=source.match(/const DPAPI_TIMEOUT_MS = (?:30_000|90_000);/g);
if(matches?.length!==1)throw new Error('Unexpected Meshy keychain timeout definition; package left unchanged.');
if(matches[0].includes('30_000')){
  const cache=fileURLToPath(new URL('../../.tool-cache/meshy/',import.meta.url));mkdirSync(cache,{recursive:true});
  const hash=createHash('sha256').update(source).digest('hex');
  const backup=resolve(cache,`keyring-${hash}.js`);if(!existsSync(backup))writeFileSync(backup,source,{flag:'wx'});
  // Only the wait changes. DPAPI Unprotect/Protect and the encrypted store remain intact.
  writeFileSync(keyringPath,source.replace(matches[0],'const DPAPI_TIMEOUT_MS = 90_000;'));
}
const child=spawn(process.execPath,['--use-system-ca',resolve(packageRoot,'dist/index.js'),...process.argv.slice(2)],{cwd:resolve(dirname(fileURLToPath(import.meta.url)),'..'),stdio:'inherit',windowsHide:true});
child.on('error',()=>{process.stderr.write('Meshy CLI could not start.\n');process.exitCode=1;});
child.on('exit',(code)=>{process.exitCode=code??1;});
