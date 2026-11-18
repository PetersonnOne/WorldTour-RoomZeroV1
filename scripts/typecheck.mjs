import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const args of [['--noEmit'],['--project','tsconfig.server.json']]){
  const result=spawnSync(process.execPath,[resolve(root,'node_modules/typescript/bin/tsc'),...args],{cwd:root,stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;if(result.status!==0){process.exitCode=result.status??1;break;}
}
