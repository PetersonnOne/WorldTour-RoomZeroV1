import { Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry, TorusGeometry } from '@iwsdk/core';
import { bevelBox } from './lib/hardsurface.js';
// Prototype equipment: metres, Y-up, +Z front. Origins contact the supporting surface.
const dark = new MeshStandardMaterial({ color: '#182b37', roughness: .5, metalness: .65 });
const steel = new MeshStandardMaterial({ color: '#8da6ad', roughness: .35, metalness: .65 });
const amber = new MeshStandardMaterial({ color: '#f3bb67', emissive: '#aa5f15', emissiveIntensity: .35 });
const cyan = new MeshStandardMaterial({ color: '#79e2d0', emissive: '#31766c', emissiveIntensity: .4 });
function piece(group: Group, name: string, geometry: BoxGeometry | CylinderGeometry | TorusGeometry | ReturnType<typeof bevelBox>, material: MeshStandardMaterial, x: number, y: number, z: number): Mesh {
  // The SDK's bevel helper can emit zero-area cap triangles. Keep real faces
  // while retaining the authored normals/UVs and material-sharing contract.
  const positions=geometry.getAttribute('position');
  const count=geometry.index?.count ?? positions.count;
  const valid:number[]=[];
  for(let i=0;i<count;i+=3) {
    const a=geometry.index?.getX(i) ?? i, b=geometry.index?.getX(i+1) ?? i+1, c=geometry.index?.getX(i+2) ?? i+2;
    const ux=positions.getX(b)-positions.getX(a), uy=positions.getY(b)-positions.getY(a), uz=positions.getZ(b)-positions.getZ(a);
    const vx=positions.getX(c)-positions.getX(a), vy=positions.getY(c)-positions.getY(a), vz=positions.getZ(c)-positions.getZ(a);
    const area=(uy*vz-uz*vy)**2+(uz*vx-ux*vz)**2+(ux*vy-uy*vx)**2;
    if(Number.isFinite(area) && area>1e-20) valid.push(a,b,c);
  }
  if(valid.length!==count) { geometry.setIndex(valid); geometry.clearGroups(); }
  const mesh = new Mesh(geometry, material); mesh.name = name; mesh.position.set(x,y,z); group.add(mesh); return mesh;
}
function base(name: string, accent: MeshStandardMaterial): Group {
  const group = new Group(); group.name = name;
  piece(group, 'Machined base', bevelBox(.12,.025,.12,.006), dark,0,.0125,0);
  piece(group, 'Instrument seat', bevelBox(.1,.012,.1,.003), steel,0,.031,0);
  piece(group, 'Identity strip', new BoxGeometry(.07,.005,.008), accent,0,.04,.045);
  return group;
}
export function makeEmitter(): Group {
  const group = base('Emitter', amber);
  const housing = piece(group,'Light housing',new CylinderGeometry(.025,.025,.08,16),dark,0,.075,0);
  housing.rotation.z = Math.PI/2;
  const lens = piece(group,'Emitter lens',new CylinderGeometry(.019,.019,.006,16),amber,.043,.075,0);
  lens.rotation.z = Math.PI/2;
  return group;
}
export function makeShutter(): Group {
  const group=base('Shutter',amber);
  piece(group,'Pivot shaft',new CylinderGeometry(.009,.009,.03,12),steel,0,.045,0);
  piece(group,'Offset arm',bevelBox(.09,.012,.024,.003),dark,.04,.047,0);
  piece(group,'Shutter blade',bevelBox(.014,.12,.11,.003),steel,.08,.1,0);
  piece(group,'Rotation grip',bevelBox(.022,.018,.045,.004),amber,.08,.168,0);
  return group;
}
export function makeReceiver(): Group {
  const group=base('Receiver',cyan);
  const body=piece(group,'Receiver housing',new CylinderGeometry(.035,.035,.035,20),dark,0,.075,0);
  body.rotation.z=Math.PI/2;
  const ring=piece(group,'Sensor ring',new TorusGeometry(.025,.005,8,20),steel,-.021,.075,0);
  ring.rotation.y=Math.PI/2;
  const lens=piece(group,'Sensor',new CylinderGeometry(.019,.019,.005,16),cyan,-.023,.075,0);
  lens.rotation.z=Math.PI/2;
  return group;
}
export function makeBench(): Group {
  const group = new Group(); group.name='Reconstruction bench';
  piece(group,'Table body',bevelBox(.94,.055,.58,.012),dark,0,-.0275,0);
  piece(group,'Work surface',bevelBox(.91,.006,.55,.008),new MeshStandardMaterial({color:'#2b424b',roughness:.75}),0,.003,0);
  const dockMaterial=new MeshStandardMaterial({color:'#d7b276',roughness:.7});
  for (const x of [-.28,0,.28]) {
    const ring=piece(group,`Dock ${x}`,new TorusGeometry(.073,.002,6,32),dockMaterial,x,.008,0);
    ring.rotation.x=-Math.PI/2;
  }
  for (let x=-.4;x<=.4;x+=.05) piece(group,'Scale tick',new BoxGeometry(.001,.001,.012),steel,x,.008,.23);
  return group;
}
export function makeBeam(): Group {
  const group = new Group(); group.name='Reconstruction beam';
  piece(group,'Beam',new BoxGeometry(.56,.003,.003),new MeshStandardMaterial({color:'#f3c16a',emissive:'#f3c16a',emissiveIntensity:1}),0,0,0);
  return group;
}
