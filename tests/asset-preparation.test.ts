import test from 'node:test';
import assert from 'node:assert/strict';
import {Document,NodeIO} from '@gltf-transform/core';
import sharp from 'sharp';
import {mkdtemp,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {prepareGlb,validateEmbeddedGlb} from '../scripts/prepare-glb.mjs';

test('asset preparation preserves geometry and source while limiting runtime textures',async()=>{
  await mkdir('artifacts',{recursive:true});const folder=await mkdtemp(join(process.cwd(),'artifacts/glb-test-'));
  const document=new Document(),buffer=document.createBuffer();
  const positions=document.createAccessor().setType('VEC3').setArray(new Float32Array([0,0,0,1,0,0,0,1,0])).setBuffer(buffer);
  const normals=document.createAccessor().setType('VEC3').setArray(new Float32Array([0,0,1,0,0,1,0,0,1])).setBuffer(buffer);
  const uv=document.createAccessor().setType('VEC2').setArray(new Float32Array([0,0,1,0,0,1])).setBuffer(buffer);
  const image=await sharp({create:{width:2048,height:2048,channels:3,background:'#bb6633'}}).png().toBuffer();
  const texture=document.createTexture().setImage(image).setMimeType('image/png');
  const material=document.createMaterial().setBaseColorTexture(texture);
  const primitive=document.createPrimitive().setAttribute('POSITION',positions).setAttribute('NORMAL',normals).setAttribute('TEXCOORD_0',uv).setMaterial(material);
  document.createScene().addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)));
  const input=join(folder,'source.glb'),output=join(folder,'runtime.glb');await new NodeIO().write(input,document);
  const before=await readFile(input),result=await prepareGlb(input,output);
  assert.equal(result.triangles,1);assert.equal(result.materials,1);assert.equal(result.normalsPresent,true);
  assert.deepEqual(result.textures[0].after,[1024,1024]);assert.equal(result.estimatedRgba8WithMipsBytes,5592406);
  assert.deepEqual(await readFile(input),before);
  const restored=await new NodeIO().read(output);
  assert.deepEqual(Array.from(restored.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION')!.getArray()!),[0,0,0,1,0,0,0,1,0]);
});
test('asset preparation refuses external resource URIs before a loader can resolve them',()=>{
  const json=Buffer.from(JSON.stringify({asset:{version:'2.0'},buffers:[{byteLength:4,uri:'../../.env'}]}));
  const data=Buffer.alloc(20+Math.ceil(json.length/4)*4,32);data.writeUInt32LE(0x46546c67,0);data.writeUInt32LE(2,4);data.writeUInt32LE(data.length,8);data.writeUInt32LE(data.length-20,12);data.writeUInt32LE(0x4e4f534a,16);json.copy(data,20);
  assert.throws(()=>validateEmbeddedGlb(data),/external URIs/);
});
