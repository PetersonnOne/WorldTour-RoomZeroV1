type Tap=(audio:HTMLAudioElement)=>(()=>void);
let current:Tap|undefined;
export function installRecordingTap(tap:Tap):()=>void {current=tap;return()=>{if(current===tap)current=undefined;};}
export function tapRecording(audio:HTMLAudioElement):(()=>void)|undefined {try{return current?.(audio);}catch{return undefined;}}
