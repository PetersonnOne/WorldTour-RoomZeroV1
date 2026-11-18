import {BoxGeometry, CylinderGeometry, IcosahedronGeometry, Mesh, MeshStandardMaterial, Object3D, InstancedMesh, Group, type BufferGeometry, type Material} from '@iwsdk/core';
import {bevelBox} from './lib/hardsurface.js';

const paint=(color:string,roughness=.8,metalness=0)=>new MeshStandardMaterial({color,roughness,metalness});
export const london={
  base:paint('#143846',.5),edge:paint('#bc9250',.45,.45),ground:paint('#b3a48b'),
  pavement:paint('#d4c6aa'),road:paint('#48535c'),brick:paint('#a85f49'),rose:paint('#c67d62'),
  cream:paint('#e5d1a7'),stone:paint('#c1b49c'),roof:paint('#344552',.65),wood:paint('#73513b'),
  teal:paint('#247f87',.6),red:paint('#9f4540'),water:paint('#1a7188',.3,.25),ripple:paint('#7eb7ba',.4),
  leaf:paint('#417569'),leafLight:paint('#69927b'),dark:paint('#263f46'),
  window:new MeshStandardMaterial({color:'#f4cb87',emissive:'#e7a752',emissiveIntensity:.45,roughness:.3}),
};
export const unitBox=new BoxGeometry(1,1,1);
export const unitPole=new CylinderGeometry(1,1,1,8);
export const unitLeaf=new IcosahedronGeometry(1,1);
export function cleanGeometry(geometry:BufferGeometry):BufferGeometry{
  const p=geometry.getAttribute('position'),index=geometry.getIndex(),kept:number[]=[];
  const count=index?.count??p.count;
  for(let i=0;i<count;i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    const ux=p.getX(b)-p.getX(a),uy=p.getY(b)-p.getY(a),uz=p.getZ(b)-p.getZ(a);
    const vx=p.getX(c)-p.getX(a),vy=p.getY(c)-p.getY(a),vz=p.getZ(c)-p.getZ(a);
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    // Reject float-rounding slivers below 0.0005 square millimetres.
    if(x*x+y*y+z*z>1e-18)kept.push(a,b,c);
  }
  if(kept.length!==count){geometry.setIndex(kept);geometry.clearGroups();}
  return geometry;
}
export function box(parent:Group,name:string,w:number,h:number,d:number,x:number,y:number,z:number,material:Material,bevel=.001):Mesh{
  const mesh=new Mesh(cleanGeometry(bevelBox(w,h,d,bevel)),material);mesh.name=name;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
// Repeated manufactured details share geometry/material and one draw per batch.
// All allocations occur while constructing the immutable manifest prototype.
export class DetailBatch{
  private rows=new Map<string,{geometry:BufferGeometry;material:Material;poses:number[][]}>();
  add(name:string,geometry:BufferGeometry,material:Material,x:number,y:number,z:number,sx:number,sy:number,sz:number):void{
    const key=name;let row=this.rows.get(key);if(!row){row={geometry,material,poses:[]};this.rows.set(key,row);}row.poses.push([x,y,z,sx,sy,sz]);
  }
  finish(parent:Group):void{
    const dummy=new Object3D();
    for(const [name,row]of this.rows){
      const mesh=new InstancedMesh(row.geometry,row.material,row.poses.length);mesh.name=name;
      row.poses.forEach(([x,y,z,sx,sy,sz],i)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();parent.add(mesh);
    }
  }
}
