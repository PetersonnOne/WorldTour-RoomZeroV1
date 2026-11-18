// Export a deliberate source set into the owner's separate GitHub checkout.
import {readdir,lstat,readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const workspace=resolve(root,'..'),destination=resolve(workspace,'.tool-cache/source-release');
if(!destination.startsWith(workspace+sep)||!destination.endsWith(sep+'source-release'))throw Error('Unexpected source checkout');
const remote=spawnSync('git',['remote','get-url','origin'],{cwd:destination,encoding:'utf8',windowsHide:true});
if(remote.status!==0||remote.stdout.trim().replace(/\.git$/,'').toLowerCase()!=='https://github.com/petersonnone/worldtour-roomzerov1')throw Error('Source remote must match the owner-selected repository');
const submissionFolders = ['Submission Video Workspace', 'Submit Projects'];
const submissionFolderNames = new Set(submissionFolders.map(folder => folder.toLowerCase()));
const manifest=[];
async function copy(name){
  if (name.split('/').some(part => submissionFolderNames.has(part.toLowerCase()))) return;
  const from=resolve(root,name),to=resolve(destination,name);
  if(!from.startsWith(root)||!to.startsWith(destination+sep))throw Error('Export escaped its workspace');
  if(/(?:^|\/)(?:\.git|node_modules|artifacts|output|\.private|\.iwsdk|\.env(?:\..*)?)($|\/)/.test(name)&&name!=='.env.example')throw Error('Private export path');
  const entry=await lstat(from);if(entry.isSymbolicLink())throw Error('Source symlinks require review');
  if(entry.isDirectory()){await mkdir(to,{recursive:true});for(const child of await readdir(from))if(!(name.startsWith('public')&&child==='AGENTS.md'))await copy(name+'/'+child);return;}
  let bytes=await readFile(from);
  if(name==='.env.example')bytes=Buffer.from(bytes.toString('utf8').replace(/^([A-Z0-9_]*(?:KEY|TOKEN|SECRET)[A-Z0-9_]*=).*$/gm,'$1'));
  if(/\.(?:ts|js|mjs|json|html|uikitml|css|txt|md|py|ps1)$/.test(name)&&/(?:sk-or-v1-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9_]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(bytes.toString('utf8')))throw Error('Credential-like value in source file: '+name);
  if(bytes.length>95*1024*1024)throw Error('Oversized source asset');
  await mkdir(resolve(to,'..'),{recursive:true});
  if(name==='.env.example')await writeFile(to,bytes);else await copyFile(from,to);
  manifest.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const name of ['src','server','tests','public','scripts','release/licenses','release/pages-bundle.yml','package.json','package-lock.json','iwsdk.config.json','tsconfig.json','tsconfig.server.json','vite.config.ts','index.html','.nvmrc','.env.example','AGENTS.md']){
  try{await copy(name);}catch(error){if(error.code!=='ENOENT')throw error;}
}
const sourceIgnores = [
  'node_modules/', 'dist/', '.iwsdk/', '.tool-cache/', 'artifacts/', 'output/',
  '.env*', '!.env.example', '.private/', '*.log', '*.tsbuildinfo',
  '', '# Local submission files', ...submissionFolders.map(folder => folder + '/'), '',
];
await writeFile(resolve(destination, '.gitignore'), sourceIgnores.join('\n'));
await writeFile(resolve(destination,'README.md'),'# World Tour: Room Zero\n\nExplore the city. Question the story. Prove it by hand.\n\nA hands-first tabletop travel and investigation game built with Meta IWSDK and WebXR. Follow London, Paris and Cairo as Detective Kai, travel writer Mira Vale or a player-named traveller. Meet contacts, collect discoveries, protect Vita with a nonlethal Lumen freeze and reconstruct a disputed light signal with physical instruments. Earned findings remain in a local notebook.\n\n## Run locally\n\nUse Node.js 24. Run `npm ci`. On Windows, compile the verified SDK helper with `pwsh -NoProfile -File scripts/setup-windows.ps1`, then run `npm run setup`. `npm run dev` starts the managed HTTPS simulator. `npm run typecheck`, `npm test`, `npm run check:boundaries` and `npm run build:low-memory` verify types, domain/security behaviour, boundaries and production packaging. The simulator needs its browser/runtime assets and sufficient memory.\n\n## Architecture\n\nPure rules and chapter content live in `src/case`; application state and feedback in `src/application`; spatial interactions in `src/xr`; replaceable providers in `src/providers`; local audio in `src/audio`; reusable scene assets in `src/scene-assets`. UIKitML and scene composition live under `public`. `server` supplies optional secured guide/transcription endpoints.\n\nThe default experience uses authored guidance and bundled Sarah recordings. Runtime cloud text-to-speech is unnecessary. Optional provider calls use a server-only OpenRouter key in an ignored `.env`, with explicit paid-service launcher flags, bounded requests and validated state. Never put a key in browser code.\n\n## Current verification\n\nThe current local prototype passed 71 automated tests, strict client/server type checking and boundary checks. All 117 Sarah assets match their production hashes and the 20 added event/briefing/debrief clips passed decoder checks. Updated simulator and public-release acceptance are tracked separately; these checks do not establish measured Quest performance or independent human usability approval.\n\nCity case records and characters are fictional. Destination fact checks retain their source references in the game. Fonts carry their included notices; third-party dependencies and assets retain their own terms. No blanket licence grant for unrelated third-party material is implied.\n');
await mkdir(resolve(root,'artifacts'),{recursive:true});
await writeFile(resolve(root,'artifacts/source-export-inventory.json'),JSON.stringify({destination,files:manifest.length,bytes:manifest.reduce((sum,e)=>sum+e.bytes,0),manifest},null,2));
console.log(JSON.stringify({files:manifest.length,bytes:manifest.reduce((sum,e)=>sum+e.bytes,0),credentialPatterns:'passed',destination}));
