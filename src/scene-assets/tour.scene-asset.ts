import { Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, CylinderGeometry, TorusGeometry, SphereGeometry } from '@iwsdk/core';
import {makeLondonTabletop} from './london-tabletop.scene-asset.js';
import {makeTravellerMiniature} from './traveller-miniature.scene-asset.js';
// Manufactured tabletop route model, not a geographic reconstruction.
// Metres, Y up, +Z front; map origin is its centre at the bench surface.
const glow=new MeshStandardMaterial({color:'#82ead7',emissive:'#278571',emissiveIntensity:.65});
function add(group:Group,name:string,mesh:Mesh,x:number,y:number,z:number){mesh.name=name;mesh.position.set(x,y,z);group.add(mesh);return mesh;}
export function makeTourMap():Group {
  return makeLondonTabletop();
}
export function makeAvatar():Group {
  return makeTravellerMiniature();
}
export function makeDrainerProxy():Group {
  const group=new Group();group.name='Drainer interaction volume';
  const material=new MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
  add(group,'Drainer aim volume',new Mesh(new CylinderGeometry(.045,.045,.14,12),material),0,.07,0);
  return group;
}
export function makeStasis():Group {
  const group=new Group();group.name='Lumen stasis field';
  add(group,'Stasis shell',new Mesh(new SphereGeometry(.074,16,12),new MeshBasicMaterial({color:'#8cefff',wireframe:true,transparent:true,opacity:.65})),0,.06,0);
  return group;
}
export function makePortalLight():Group {
  const group=new Group();group.name='Portal charge ring';
  add(group,'Charged portal',new Mesh(new TorusGeometry(.046,.006,8,32),glow),0,.06,0);
  return group;
}
