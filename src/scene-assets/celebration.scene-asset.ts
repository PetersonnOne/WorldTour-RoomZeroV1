import {InstancedMesh,PlaneGeometry,MeshBasicMaterial,DoubleSide,Object3D,Color} from '@iwsdk/core';

// A bounded 0.9 x 0.6 metre gold-and-teal paper shower above the tabletop.
export function makeCelebration():InstancedMesh {
  const mesh=new InstancedMesh(new PlaneGeometry(.012,.018),new MeshBasicMaterial({side:DoubleSide,transparent:true,opacity:.9,depthWrite:false}),72);
  mesh.name='Tabletop Confetti';mesh.visible=false;mesh.frustumCulled=false;
  const dummy=new Object3D(),gold=new Color('#d3a64d'),teal=new Color('#35a69d');
  for(let i=0;i<72;i++){dummy.position.set(((i*37)%71/71-.5)*.9,1.2,-.65+((i*19)%71/71-.5)*.6);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,i%3===0?teal:gold);}
  return mesh;
}
