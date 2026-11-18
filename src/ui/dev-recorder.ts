import type {HostAudio} from '../audio/host-audio.js';
import {installRecordingTap} from '../audio/recording-tap.js';

// Developer controls stay outside the recorded canvas and are removed from builds.
export function devRecorder(canvas:HTMLCanvasElement,host:HostAudio):()=>void {
  const bar=document.createElement('div');
  bar.setAttribute('aria-label','Development recording controls');
  Object.assign(bar.style,{position:'fixed',right:'12px',bottom:'12px',zIndex:'10000',display:'flex',gap:'6px',padding:'8px',background:'#102e3dee',color:'#fff',font:'12px sans-serif',borderRadius:'8px'});
  const start=document.createElement('button'),stop=document.createElement('button'),duration=document.createElement('select'),status=document.createElement('span');
  start.textContent='Record demo take';stop.textContent='Stop capture';stop.disabled=true;
  duration.setAttribute('aria-label','Recording duration');
  for(const seconds of [8,15,30,45]){const option=document.createElement('option');option.value=String(seconds);option.textContent=seconds+' sec';duration.append(option);}
  status.setAttribute('role','status');status.textContent='Capture ready';
  bar.append(start,stop,duration,status);document.body.append(bar);
  let recorder:MediaRecorder|undefined,timer:ReturnType<typeof setTimeout>|undefined,release:(()=>void)|undefined,disposed=false;
  const clean=()=>{clearTimeout(timer);release?.();release=undefined;recorder=undefined;};
  start.onclick=()=>{
    if(recorder||disposed)return;
    let mix:ReturnType<HostAudio['recordingMix']>|undefined,detach:(()=>void)|undefined,video:MediaStream|undefined;
    try{
      if(!MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'))throw Error('WebM recording unavailable');
      mix=host.recordingMix();detach=installRecordingTap(mix.tap);video=canvas.captureStream(24);
      const stream=new MediaStream([...video.getVideoTracks(),...mix.stream.getAudioTracks()]);
      release=()=>{detach?.();mix?.close();for(const track of video!.getTracks())track.stop();};
      const recording=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:5_000_000,audioBitsPerSecond:128_000});
      const chunks:BlobPart[]=[],began=new Date(),clock=performance.now();
      recorder=recording;start.disabled=true;stop.disabled=false;duration.disabled=true;status.textContent='Recording actual canvas + game audio';
      recording.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recording.onerror=()=>{status.textContent='Recording failed';};
      recording.onstop=async()=>{
        const elapsed=(performance.now()-clock)/1000;clean();stop.disabled=true;
        const blob=new Blob(chunks,{type:'video/webm'}),name='take-'+began.toISOString().replace(/[^a-z0-9]/gi,'-').toLowerCase()+'-'+crypto.randomUUID();
        try{
          if(!blob.size||blob.size>64*1024*1024)throw Error('Invalid capture size');
          status.textContent='Saving take…';
          const saved=await fetch('/__room-zero-capture/'+name+'.webm',{method:'POST',headers:{'Content-Type':'video/webm'},body:blob});
          if(!saved.ok)throw Error('Local capture save rejected');
          const metadata={name,source:'actual game canvas and game audio',startedAt:began.toISOString(),elapsedSeconds:elapsed,width:canvas.width,height:canvas.height,bytes:blob.size,mime:recording.mimeType};
          const note=await fetch('/__room-zero-capture/'+name+'.json',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(metadata)});
          status.textContent=(note.ok?'Saved: ':'Video saved; metadata failed: ')+name;
        }catch{
          status.textContent='Save failed. Download this take: ';
          const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download=name+'.webm';link.textContent='Download recording';link.style.color='#ffe2a0';status.append(link);link.onclick=()=>setTimeout(()=>URL.revokeObjectURL(url),60000);
        }finally{if(!disposed){start.disabled=false;duration.disabled=false;}}
      };
      recording.start(1000);timer=setTimeout(()=>{if(recording.state==='recording')recording.stop();},Number(duration.value)*1000);
    }catch{detach?.();mix?.close();for(const track of video?.getTracks()??[])track.stop();clean();start.disabled=false;duration.disabled=false;stop.disabled=true;status.textContent='Capture unavailable';}
  };
  stop.onclick=()=>{if(recorder?.state==='recording')recorder.stop();};
  return()=>{disposed=true;if(recorder?.state==='recording')recorder.stop();clean();bar.remove();};
}
