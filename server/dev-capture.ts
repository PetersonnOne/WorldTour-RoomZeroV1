import type {Plugin} from 'vite';
import {createWriteStream} from 'node:fs';
import {mkdir,readdir,stat,unlink} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {captureRequest} from './capture-policy.ts';

// Local development artifact sink only. Never installed in a static build.
export function devCapture():Plugin {
  const root=fileURLToPath(new URL('../',import.meta.url));
  const folder=resolve(root,'artifacts/demo-captures');
  let busy=false;
  return {name:'room-zero-dev-capture',apply:'serve',configureServer(server){
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url?.startsWith('/__room-zero-capture/'))return next();
      res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
      const grant=captureRequest({url:req.url,method:req.method,origin:req.headers.origin,remote:req.socket.remoteAddress,type:req.headers['content-type'],length:req.headers['content-length']},server.config.server.port??8081);
      if(!grant||busy){res.statusCode=grant?409:403;res.end('Capture request rejected.');return;}
      const destination=resolve(folder,grant.filename);
      if(!destination.startsWith(folder+sep)){res.statusCode=403;res.end();return;}
      busy=true;let wrote=false;
      try{
        await mkdir(folder,{recursive:true});
        let total=0;for(const name of await readdir(folder))total+=(await stat(resolve(folder,name))).size;
        if(total+grant.bytes>512*1024*1024)throw Error('Local capture budget reached');
        let received=0;
        const count=new Transform({transform(chunk,_encoding,callback){received+=chunk.length;callback(received>grant.bytes?Error('Capture size exceeded'):null,chunk);}});
        const output=createWriteStream(destination,{flags:'wx'});output.on('open',()=>{wrote=true;});
        await pipeline(req,count,output);
        if(received!==grant.bytes)throw Error('Incomplete capture');
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({saved:grant.filename,bytes:received}));
      }catch{if(wrote)await unlink(destination).catch(()=>{});if(!res.destroyed){res.statusCode=400;res.end('Capture could not be saved. Existing takes are preserved.');}}
      finally{busy=false;}
    });
  }};
}
