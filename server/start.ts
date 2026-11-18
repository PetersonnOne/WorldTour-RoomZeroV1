import {mkdirSync,lstatSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {sqliteProviderBudget} from './sqlite-provider-budget.ts';
import {installProviderBudget,closeProviderBudget} from './provider-budget.ts';
import { createApi } from './app.ts';
const privateFolder=fileURLToPath(new URL('../.iwsdk/',import.meta.url));
mkdirSync(privateFolder,{recursive:true});
if(lstatSync(privateFolder).isSymbolicLink()||realpathSync(privateFolder).replace(/[\\/]+$/,'')!==privateFolder.replace(/[\\/]+$/,''))throw new Error('Unexpected private ledger directory');
const ledger=join(privateFolder,'provider-budget.sqlite');
try{if(!lstatSync(ledger).isFile())throw new Error('Unexpected budget ledger file');}catch(error){if(!(error&&typeof error==='object'&&'code' in error&&error.code==='ENOENT'))throw error;}
installProviderBudget(sqliteProviderBudget(ledger));
const origin=process.env.ROOM_ZERO_ORIGIN??'https://localhost:8081';
const server=createApi(origin,process.env.ROOM_ZERO_DEV_SHUTDOWN_TOKEN).listen(8787,'127.0.0.1',()=>{
  console.log('ROOM ZERO development API: http://127.0.0.1:8787 (local only)');
  process.send?.({type:'room-zero-api-ready',origin});
});
process.on('message',message=>{if(message&&typeof message==='object'&&'type' in message&&message.type==='room-zero-api-stop'){server.close();server.closeAllConnections();process.disconnect?.();}});
server.on('close',()=>{closeProviderBudget();if(process.connected)process.disconnect();});
