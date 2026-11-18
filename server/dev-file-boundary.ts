// Development preview files are not all public assets, even when Git ignores them.
export function isPrivateDevRequest(url:string):boolean{
  let path=url.split('?')[0].split('#')[0];
  try{for(let i=0;i<3;i++){const decoded=decodeURIComponent(path);if(decoded===path)break;path=decoded;}}catch{return true;}
  path=path.split('?')[0].split('#')[0];
  if(path.includes('\0'))return true;
  const parts=path.replaceAll('\\','/').toLowerCase().split('/').map(part=>part.split(':')[0].replace(/[ .]+$/g,''));
  return parts.some(part=>part==='.env'||part.startsWith('.env.')||['.git','.iwsdk','.tool-cache','.codex','artifacts','output'].includes(part)||['.npmrc','.yarnrc.yml'].includes(part)||/\.(?:crt|pem|key|p12|pfx|cer|der)$/.test(part));
}
export const PRIVATE_DEV_GLOBS=[
  '.env','.env.*','*.{crt,pem,key,p12,pfx,cer,der}','.npmrc','.yarnrc.yml',
  '**/.git/**','**/.iwsdk/**','**/.tool-cache/**','**/.codex/**','**/artifacts/**','**/output/**',
];
