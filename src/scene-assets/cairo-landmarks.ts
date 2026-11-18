import { ConeGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, Shape, Vector2, Vector3 } from '@iwsdk/core';
import { alignSpan, LoftSurface } from './lib/hardsurface.js';
import { box, cleanGeometry, DetailBatch, london, unitBox } from './london-materials.js';

export const limestone = new MeshStandardMaterial({color:'#e4c58e', roughness:.88});
export const plaster = new MeshStandardMaterial({color:'#f4dfb6', roughness:.9});
const latticeMaterial = new MeshStandardMaterial({color:'#99744b', roughness:.8});
const linen = new MeshStandardMaterial({color:'#fff1ce', roughness:1, side:DoubleSide});
const canopyMaterial = new MeshStandardMaterial({color:'#a34d3d', roughness:.9});

export function cairoTower(): Group {
  const tower=new Group();
  tower.name='Cairo Tower miniature';
  const points=[
    [0,.004],[.026,.004],[.026,.010],[.015,.015],[.014,.049],
    [.014,.165],[.017,.194],[.023,.212],[.023,.222],[.017,.231],[0,.231],
  ].map(([radius,height])=>new Vector2(radius,height));
  const shaft=new Mesh(cleanGeometry(new LatheGeometry(points,24)),plaster);
  shaft.name='Lotus-profile tower shaft';
  tower.add(shaft);
  const stations=[.027,.063,.099,.135,.171,.205];
  const segments=12;
  const lattice=new InstancedMesh(unitBox,latticeMaterial,(stations.length-1)*segments*2);
  lattice.name='Diamond lattice';
  const from=new Vector3(),to=new Vector3(),post=new Object3D();
  const radius=(height:number)=>height>.17?.016+(height-.17)*.18:.0154;
  let index=0;
  for(let row=0;row<stations.length-1;row++){
    const low=stations[row],high=stations[row+1];
    for(let side=0;side<segments;side++){
      const angle=side*2*Math.PI/segments;
      from.set(Math.cos(angle)*radius(low),low,Math.sin(angle)*radius(low));
      for(const direction of [-1,1]){
        const next=angle+direction*Math.PI/segments;
        to.set(Math.cos(next)*radius(high),high,Math.sin(next)*radius(high));
        const length=alignSpan(post,from,to);
        post.scale.set(.0016,length+.0006,.0016);
        post.updateMatrix();
        lattice.setMatrixAt(index++,post.matrix);
      }
    }
  }
  lattice.instanceMatrix.needsUpdate=true;
  lattice.computeBoundingBox();
  lattice.computeBoundingSphere();
  tower.add(lattice);
  box(tower,'Viewing roof crown',.008,.009,.008,0,.234,0,plaster,.0006);
  box(tower,'Roof mast',.0018,.017,.0018,0,.245,0,latticeMaterial,.0002);
  return tower;
}

export function gizaGroup(): Group {
  const plateau=new Group();
  plateau.name='Giza landmark display';
  box(plateau,'Raised limestone plateau',.30,.010,.113,0,.005,0,limestone,.002);
  for(const [name,x,z,width,height] of [
    ['Khufu silhouette',-.087,-.002,.099,.071],
    ['Khafre silhouette',.015,-.008,.079,.059],
    ['Menkaure silhouette',.104,.006,.059,.048],
  ] as const){
    const pyramid=new Mesh(new ConeGeometry(width/Math.SQRT2,height,4).rotateY(Math.PI/4),plaster);
    pyramid.name=name;
    pyramid.position.set(x,.010+height/2,z);
    plateau.add(pyramid);
  }
  return plateau;
}

export function felucca(): Group {
  const boat=new Group();
  boat.name='Nile felucca';
  const hull=LoftSurface.tube([
    {z:-.062,halfW:.002,hUp:.003,hDown:.002},
    {z:-.039,halfW:.013,hUp:.007,hDown:.004},
    {z:.030,halfW:.014,hUp:.006,hDown:.005},
    {z:.061,halfW:.001,hUp:.004,hDown:.002},
  ]);
  const body=new Mesh(hull.build([-.062,-.050,-.039,0,.030,.044,.061],10,true),london.wood);
  body.name='Curved timber hull';
  boat.add(body);
  box(boat,'Gunwale and deck',.022,.003,.078,0,.008,-.001,limestone,.0005);
  const spar=(name:string,a:Vector3,b:Vector3)=>{
    const strut=new Mesh(unitBox,london.wood);
    strut.name=name;
    const length=alignSpan(strut,a,b);
    strut.scale.set(.0025,length,.0025);
    boat.add(strut);
  };
  spar('Main mast',new Vector3(0,.009,-.009),new Vector3(0,.095,-.009));
  spar('Lateen yard',new Vector3(-.001,.020,-.058),new Vector3(-.001,.098,.046));
  const sailShape=new Shape().moveTo(-.058,.020).lineTo(.046,.098)
    .quadraticCurveTo(.027,.054,.026,.019).quadraticCurveTo(-.011,.015,-.058,.020).closePath();
  const sail=new Mesh(new ExtrudeGeometry(sailShape,{depth:.00075,bevelEnabled:false,curveSegments:9}),linen);
  sail.name='Lateen sail';
  sail.rotation.y=-Math.PI/2;
  boat.add(sail);
  return boat;
}

export function quayBuilding(name:string,width:number,height:number):Group {
  const building=new Group();
  building.name=name;
  const depth=.057;
  box(building,'Plaster walls',width,height,depth,0,height/2,0,plaster,.0015);
  box(building,'Roof terrace cap',width+.005,.005,depth+.006,0,height,0,limestone,.0008);
  box(building,'Terrace parapet',width+.003,.012,.003,0,height+.004,depth/2,limestone,.0006);
  const details=new DetailBatch();
  for(const x of [-width*.30,0,width*.30]){
    details.add('Wooden screen frame',unitBox,latticeMaterial,x,height*.66,.030,.017,.023,.004);
    details.add('Warm window inset',unitBox,london.window,x,height*.66,.0322,.012,.017,.001);
    for(const slat of [-.004,0,.004])details.add('Window screen slats',unitBox,latticeMaterial,x+slat,height*.66,.033,.0012,.016,.0013);
    details.add('Ceramic lintel',unitBox,london.teal,x,height*.66+.014,.031,.017,.002,.003);
  }
  details.finish(building);
  const arch=new Shape().moveTo(-.008,0).lineTo(.008,0).lineTo(.008,.016)
    .quadraticCurveTo(0,.032,-.008,.016).closePath();
  const entrance=new Mesh(new ExtrudeGeometry(arch,{depth:.0016,bevelEnabled:false,curveSegments:6}),london.wood);
  entrance.name='Arched front entrance';
  entrance.position.set(0,0,depth/2);
  building.add(entrance);
  box(building,'Canvas awning',.033,.002,.020,0,.032,.036,canopyMaterial,.00045).rotation.x=.12;
  return building;
}
