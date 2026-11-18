// Scan staged text without ever printing matching credential values.
import { execFileSync } from 'node:child_process';
const run=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:20*1024*1024});
const paths=run(['diff','--cached','--name-only','--diff-filter=ACM','-z']).split('\0').filter(Boolean);
const patterns=[/sk-or-v1-[A-Za-z0-9_-]{24,}/,/msy_(?:at|rt|sk)_[A-Za-z0-9_-]{24,}/,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/];
const findings=[];
let scanned=0;
const selected=new Set(paths);
const entries=run(['ls-files','--stage','-z']).split('\0').filter(Boolean).flatMap(line=>{
  const match=/^\d+ ([a-f0-9]+) 0\t([\s\S]+)$/.exec(line);
  return match&&selected.has(match[2])&&/\.(?:md|mdc|txt|template|ts|js|mjs|json|html|css|svg|toml|ya?ml|uikitml|ps1|cs)$|\.env(?:\.example)?$/.test(match[2])?[{id:match[1],path:match[2]}]:[];
});
// One batched blob read avoids launching a Git process for every file.
const blobs=entries.length?execFileSync('git',['cat-file','--batch'],{input:entries.map(entry=>entry.id).join('\n')+'\n',windowsHide:true,maxBuffer:64*1024*1024}):Buffer.alloc(0);
let offset=0;
for(const {path,id} of entries){
  const end=blobs.indexOf(10,offset);if(end<0)throw new Error('Incomplete Git blob header.');
  const header=blobs.subarray(offset,end).toString('ascii').split(' ');
  if(header[0]!==id||header[1]!=='blob')throw new Error('Unexpected staged blob.');
  const size=Number(header[2]);offset=end+1;
  if(!Number.isSafeInteger(size)||size<0||offset+size>=blobs.length)throw new Error('Invalid staged blob length.');
  const source=blobs.subarray(offset,offset+size).toString('utf8');offset+=size+1;
  scanned++;
  if(patterns.some(pattern=>pattern.test(source)))findings.push(path);
}
if(findings.length){console.error('Potential secret material in staged files: '+findings.join(', '));process.exitCode=1;}
else console.log(`Known credential/private-key patterns absent from ${scanned} staged text files (${paths.length} paths staged). This is a bounded pattern scan, not a security certification.`);
