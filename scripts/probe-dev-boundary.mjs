// Fixed-loopback canaries only. Never fetches or reads a real credential file.
import tls from 'node:tls';
import https from 'node:https';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),marker='ROOM_ZERO_NON_PUBLIC_CANARY',created=[];
const paths=['artifacts/room-zero-boundary-canary.txt','output/room-zero-boundary-canary.txt','.iwsdk/room-zero-boundary-canary.txt','.env.room-zero-boundary-canary'];
const certificate=await new Promise((resolveCertificate,reject)=>{
  // Read only the public certificate from our owned local development listener.
  // No HTTP request, cookie or credential is sent on this discovery socket.
  const socket=tls.connect({host:'127.0.0.1',port:8081,servername:'localhost',rejectUnauthorized:false},()=>{
    const peer=socket.getPeerCertificate();socket.end();if(!peer.raw)return reject(new Error('Local development certificate missing'));
    resolveCertificate('-----BEGIN CERTIFICATE-----\n'+peer.raw.toString('base64').match(/.{1,64}/g).join('\n')+'\n-----END CERTIFICATE-----\n');
  });socket.setTimeout(5000,()=>socket.destroy(new Error('Local certificate probe timed out')));socket.on('error',reject);
});
const agent=new https.Agent({ca:certificate,allowPartialTrustChain:true,rejectUnauthorized:true});
async function probe(path){
  return new Promise((resolveProbe,reject)=>{
    const request=https.get({hostname:'localhost',port:8081,path,agent,timeout:5000},response=>{
      let text='',bytes=0;response.on('data',chunk=>{bytes+=chunk.length;if(bytes>8192){request.destroy();resolveProbe({status:response.statusCode,canaryExposed:text.includes(marker)});return;}text+=chunk.toString('utf8');});
      response.on('end',()=>resolveProbe({status:response.statusCode,canaryExposed:text.includes(marker)}));
      response.on('error',reject);
    });request.on('timeout',()=>request.destroy(new Error('Canary request timed out')));request.on('error',reject);
  });
}
try{
  for(const path of paths){const file=resolve(root,path);if(!file.startsWith(resolve(root)+sep))throw new Error('Canary escaped the project');await mkdir(resolve(file,'..'),{recursive:true});await writeFile(file,marker,{flag:'wx'});created.push(file);}
  const results=[];
  for(const path of paths){for(const url of ['/'+path,'/@fs/'+resolve(root,path).replaceAll('\\','/')])results.push({url:encodeURI(url),...await probe(encodeURI(url))});}
  results.push({url:'/',...await probe('/')});
  const passed=results.filter(row=>row.url!=='/').every(row=>[403,404].includes(row.status)&&!row.canaryExposed)&&results.at(-1).status===200;
  const report={status:passed?'passed':'failed',scope:'Non-secret fixed-loopback canaries; actual requests validate against the pinned local development certificate. No real .env or owner capability contents read.',results};
  await writeFile(resolve(root,'artifacts/dev-boundary-probe.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(!passed&&!process.argv.includes('--observe'))process.exitCode=1;
}finally{agent.destroy();for(const file of created)await unlink(file);}
