const LOOPBACK=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
export function captureRequest(input:{url:string;method?:string;origin?:string;remote?:string;type?:string;length?:string},port=8081):{filename:string;bytes:number}|null {
  if(input.method!=='POST'||!LOOPBACK.has(input.remote??''))return null;
  let origin:URL,path:string;
  try{origin=new URL(input.origin??'');path=new URL(input.url,'https://localhost').pathname;}catch{return null;}
  if(origin.protocol!=='https:'||!['localhost','127.0.0.1','[::1]'].includes(origin.hostname)||origin.port!==String(port))return null;
  const match=/^\/__room-zero-capture\/(take-[a-z0-9-]{1,90})\.(webm|json)$/.exec(path);
  if(!match||!/^\d+$/.test(input.length??''))return null;
  const bytes=Number(input.length),limit=match[2]==='webm'?64*1024*1024:64*1024;
  if(!Number.isSafeInteger(bytes)||bytes<1||bytes>limit)return null;
  if(match[2]==='webm'?!/^video\/webm(?:;|$)/.test(input.type??''):input.type!=='application/json')return null;
  return {filename:match[1]+'.'+match[2],bytes};
}
