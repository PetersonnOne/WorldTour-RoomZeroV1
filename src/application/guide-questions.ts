const listeners=new Set<(question:string)=>void>();
export function askGuide(question:string):boolean{
  const text=question.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,1000);
  if(!text||!listeners.size)return false;
  for(const listener of listeners)listener(text);return true;
}
export function subscribeGuideQuestions(listener:(question:string)=>void):()=>void{listeners.add(listener);return()=>listeners.delete(listener);}
