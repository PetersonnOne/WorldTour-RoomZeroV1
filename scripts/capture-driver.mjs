import {readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

// Operate the app's visible developer recording controls through public SDK
// browser actions. This never reads or changes private game/browser state.
export function captureDriver(call,root){
  const folder=resolve(root,'artifacts/demo-captures');
  const files=async()=>new Set((await readdir(folder).catch(error=>{if(error.code==='ENOENT')return [];throw error;})).filter(name=>/^take-.*\.webm$/.test(name)));
  let current;
  const interact=async steps=>{
    const result=await call('browser_interact',{steps});
    if(result.success!==true)throw Error('Public recording control did not complete');
  };
  return async step=>{
    if(step.captureStart){
      if(current||!/^[a-z0-9-]{1,60}$/.test(step.captureStart)||![8,15,30,45].includes(step.seconds??45))throw Error('Invalid or overlapping recording take');
      const snapshot=await call('browser_snapshot',{});
      const stop=snapshot.elements?.find(element=>element.role==='button'&&element.name==='Stop capture');
      if(!stop?.disabled)throw Error('Wait for the existing recorder to finish');
      current={tag:step.captureStart,before:await files()};
      await interact([{action:'select',locator:{role:'combobox',name:'Recording duration'},values:[String(step.seconds??45)]},{action:'click',locator:{role:'button',name:'Record demo take'}}]);
      console.log(JSON.stringify({captureStarted:current.tag}));return true;
    }
    if(step.captureEnd){
      if(!current)throw Error('No owned capture take is active');
      const snapshot=await call('browser_snapshot',{});
      const stop=snapshot.elements?.find(element=>element.role==='button'&&element.name==='Stop capture');
      if(stop&&!stop.disabled){
        try{await interact([{action:'click',locator:{role:'button',name:'Stop capture'}}]);}
        catch(error){
          // The timer can finish between observation and the trusted click.
          // Accept that race only after re-observing the stopped control; the
          // saved file and receipt below must still exist and agree.
          const after=await call('browser_snapshot',{});
          if(after.elements?.find(element=>element.role==='button'&&element.name==='Stop capture')?.disabled!==true)throw error;
        }
      }
      let saved;
      for(let attempt=0;attempt<30;attempt++){
        const fresh=[...await files()].filter(name=>!current.before.has(name));
        if(fresh.length>1)throw Error('Multiple new takes need explicit review');
        if(fresh.length===1){
          try{const metadata=JSON.parse(await readFile(resolve(folder,fresh[0].replace(/\.webm$/,'.json')),'utf8'));saved={filename:fresh[0],metadata};break;}catch(error){if(error.code!=='ENOENT')throw error;}
        }
        await new Promise(done=>setTimeout(done,500));
      }
      if(!saved)throw Error('Capture is not saved yet; inspect the visible recorder status');
      const bytes=await readFile(resolve(folder,saved.filename));
      if(bytes.length!==saved.metadata.bytes)throw Error('Capture receipt size mismatch');
      const mapPath=resolve(folder,'take-map.json');
      const map=JSON.parse(await readFile(mapPath,'utf8').catch(error=>{if(error.code==='ENOENT')return '[]';throw error;}));
      map.push({tag:current.tag,file:saved.filename,sha256:createHash('sha256').update(bytes).digest('hex'),...saved.metadata,verification:'Saved actual game capture; decode and visual/audio review pending'});
      await writeFile(mapPath,JSON.stringify(map,null,2));
      console.log(JSON.stringify({captureSaved:current.tag,file:saved.filename,seconds:saved.metadata.elapsedSeconds}));current=undefined;return true;
    }
    return false;
  };
}
