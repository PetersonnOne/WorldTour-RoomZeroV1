import {Box3,BufferGeometry,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,type Material,type Object3D} from '@iwsdk/core';

// Bake decorative, opaque surfaces together before the immutable asset is
// registered. Actors, instruments, transparent pieces and existing instances
// keep their original objects. Geometry, colours and interaction anchors stay
// identical; the renderer submits fewer separate draw calls.
export function batchStaticCity(root:Group):Group {
  root.updateMatrixWorld(true);
  const before=new Box3().setFromObject(root,true),inverseRoot=root.matrixWorld.clone().invert();
  const groups=new Map<Material,Mesh[]>();
  root.traverse(node=>{
    if(!(node instanceof Mesh)||node instanceof InstancedMesh||'isSkinnedMesh' in node||Array.isArray(node.material))return;
    const material=node.material,geometry=node.geometry;
    if(!(material instanceof MeshStandardMaterial||material instanceof MeshBasicMaterial)||material.transparent||material.opacity!==1||material.vertexColors)return;
    if(Object.entries(material).some(([name,value])=>/map$/i.test(name)&&value))return;
    if(node.castShadow||node.receiveShadow||node.renderOrder!==0||node.layers.mask!==1||Object.keys(geometry.morphAttributes).length)return;
    for(let parent:Object3D|null=node;parent;parent=parent.parent){if(!parent.visible)return;if(parent===root)break;}
    const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
    if(!position||!normal||position.itemSize!==3||normal.itemSize!==3||position.count!==normal.count||position.normalized||normal.normalized)return;
    if(geometry.drawRange.start!==0||Number.isFinite(geometry.drawRange.count)||node.matrixWorld.determinant()<=0)return;
    const list=groups.get(material)??[];list.push(node);groups.set(material,list);
  });
  let combined=0,batches=0;
  for(const [material,meshes] of groups){
    if(meshes.length<2)continue;
    const count=meshes.reduce((sum,mesh)=>sum+(mesh.geometry.index?.count??mesh.geometry.getAttribute('position').count),0);
    if(count%3!==0)throw Error('Static city surface is not a triangle list');
    const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
    let offset=0;
    for(const mesh of meshes){
      const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
      geometry.applyMatrix4(new Matrix4().multiplyMatrices(inverseRoot,mesh.matrixWorld));
      const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
      for(let i=0;i<position.count;i++){
        positions[offset]=position.getX(i);normals[offset++]=normal.getX(i);
        positions[offset]=position.getY(i);normals[offset++]=normal.getY(i);
        positions[offset]=position.getZ(i);normals[offset++]=normal.getZ(i);
      }
      // Only this newly cloned, never registered geometry is disposed.
      geometry.dispose();
    }
    const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const batch=new Mesh(geometry,material);batch.name='Static city surfaces '+String(++batches).padStart(2,'0');
    for(const mesh of meshes)mesh.removeFromParent();
    root.add(batch);combined+=meshes.length;
  }
  root.updateMatrixWorld(true);
  const after=new Box3().setFromObject(root,true);
  if(before.min.distanceTo(after.min)>1e-6||before.max.distanceTo(after.max)>1e-6)throw Error('Static batching changed the city footprint');
  root.userData.staticBatches={combinedMeshes:combined,batches};
  return root;
}
