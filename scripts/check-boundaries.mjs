import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const files=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(dir,entry.name)):[join(dir,entry.name)]);
const nodes=(items)=>items.flatMap(node=>[node,...nodes(node.children??[])]);
// IWSDK 1.0.1 creates a single handle per entity. Mixing near and distance
// components silently makes interaction depend on initialization order.
for(const path of files('public/scenes').filter(path=>path.endsWith('.scene.json'))) {
  const scene=JSON.parse(readFileSync(path,'utf8'));
  for(const node of nodes(scene.nodes ?? [])) {
    const kinds=Object.keys(node.components ?? {}).map(key=>key.split('.').at(-1));
    const handles=kinds.filter(key=>['OneHandGrabbable','TwoHandsGrabbable','DistanceGrabbable'].includes(key));
    if(handles.length>1) throw new Error(`Conflicting grab handles: ${path} node ${node.id}`);
  }
}
for(const path of files('src').filter(path=>path.endsWith('.ts'))) {
  const source=readFileSync(path,'utf8');
  if(/OPENROUTER_API_KEY|Bearer\s+\$\{|from ['"][^'"]*server\//.test(source)) throw new Error(`Server boundary violated: ${path}`);
  if(path.replaceAll('\\','/').startsWith('src/case/') && /from ['"](?:@iwsdk|three|https?:)|\bfetch\(|\bdocument\.|\bwindow\./.test(source)) throw new Error(`Domain boundary violated: ${path}`);
}
for(const path of files('dist').filter(path=>path.endsWith('.js')||path.endsWith('.html'))) {
  if(/OPENROUTER_API_KEY|sk-or-v1-[a-zA-Z0-9]{20,}/.test(readFileSync(path,'utf8'))) throw new Error(`Secret material in client build: ${path}`);
}
console.log('Grab configuration, domain/client boundaries and known OpenRouter secret patterns: passed.');
