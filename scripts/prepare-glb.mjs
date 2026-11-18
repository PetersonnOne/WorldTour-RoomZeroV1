// Local, deterministic preparation of an embedded GLB. Originals stay untouched.
import {NodeIO} from '@gltf-transform/core';
import sharp from 'sharp';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

export function validateEmbeddedGlb(bytes){
  if(bytes.length<20||bytes.length>20*1024*1024||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==0x4e4f534a)throw new Error('Expected a bounded glTF 2 GLB.');
  const length=bytes.readUInt32LE(12);
  if(length>bytes.length-20)throw new Error('Invalid GLB JSON length.');
  const json=JSON.parse(bytes.subarray(20,20+length).toString('utf8').trim());
  if(json.buffers?.some(buffer=>buffer.uri)||json.images?.some(image=>image.uri||!Number.isInteger(image.bufferView)))throw new Error('Only embedded buffers and images are accepted; external URIs are refused.');
  if(json.extensionsUsed?.length)throw new Error('Review extension support before preparing this asset.');
  return json;
}

export async function prepareGlb(inputPath,outputPath,maxTexture=1024){
  const input=resolve(inputPath),output=resolve(outputPath);
  if(input===output||extname(input).toLowerCase()!=='.glb'||extname(output).toLowerCase()!=='.glb')throw new Error('Use distinct source and output GLB paths.');
  if(![256,512,1024,2048].includes(maxTexture))throw new Error('Unsupported texture budget.');
  if((await stat(input)).size>20*1024*1024)throw new Error('Asset exceeds the preparation limit.');
  const original=await readFile(input);validateEmbeddedGlb(original);
  const io=new NodeIO(),document=await io.read(input),root=document.getRoot();
  const lossless=new Set();
  for(const material of root.listMaterials()){
    if(material.getNormalTexture())lossless.add(material.getNormalTexture());
    if(material.getMetallicRoughnessTexture())lossless.add(material.getMetallicRoughnessTexture());
    if(material.getOcclusionTexture())lossless.add(material.getOcclusionTexture());
  }
  const textures=[];
  for(const texture of root.listTextures()){
    const image=texture.getImage();if(!image)throw new Error('Texture bytes missing.');
    const mime=texture.getMimeType();
    if(!['image/png','image/jpeg'].includes(mime))throw new Error('Only reviewed PNG/JPEG textures are accepted.');
    const before=await sharp(image).metadata();
    if((mime==='image/png'&&before.format!=='png')||(mime==='image/jpeg'&&before.format!=='jpeg'))throw new Error('Texture encoding does not match its declaration.');
    if(!before.width||!before.height||before.width>4096||before.height>4096)throw new Error('Texture exceeds the source-pixel budget.');
    const pipeline=sharp(image).resize({width:maxTexture,height:maxTexture,fit:'inside',withoutEnlargement:true});
    const png=lossless.has(texture)||before.hasAlpha;
    const encoded=await(png?pipeline.png({compressionLevel:9}):pipeline.jpeg({quality:88,chromaSubsampling:'4:4:4'})).toBuffer();
    texture.setImage(new Uint8Array(encoded)).setMimeType(png?'image/png':'image/jpeg');
    const after=await sharp(encoded).metadata();
    textures.push({name:texture.getName(),before:[before.width,before.height],after:[after.width,after.height],bytes:encoded.length,mimeType:texture.getMimeType()});
  }
  let triangles=0,normalsPresent=true;
  for(const mesh of root.listMeshes())for(const primitive of mesh.listPrimitives()){
    if(primitive.getMode()!==4)throw new Error('Only triangle primitives are supported.');
    const position=primitive.getAttribute('POSITION'),normal=primitive.getAttribute('NORMAL');
    if(!position)throw new Error('Positions missing.');
    triangles+=(primitive.getIndices()?.getCount()??position.getCount())/3;
    normalsPresent=normalsPresent&&Boolean(normal&&normal.getCount()===position.getCount());
  }
  if(!normalsPresent||triangles>30000)throw new Error('Asset requires normal/geometry review before runtime use.');
  await mkdir(dirname(output),{recursive:true});await io.write(output,document);
  const prepared=await readFile(output);validateEmbeddedGlb(prepared);
  return {source:basename(input),output:basename(output),sourceBytes:original.length,outputBytes:prepared.length,sourceSha256:createHash('sha256').update(original).digest('hex'),outputSha256:createHash('sha256').update(prepared).digest('hex'),triangles,materials:root.listMaterials().length,normalsPresent,textures,estimatedRgba8WithMipsBytes:Math.ceil(textures.reduce((n,t)=>n+t.after[0]*t.after[1]*4*4/3,0))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw new Error('Usage: node scripts/prepare-glb.mjs source.glb output.glb');
  console.log(JSON.stringify(await prepareGlb(input,output),null,2));
}
