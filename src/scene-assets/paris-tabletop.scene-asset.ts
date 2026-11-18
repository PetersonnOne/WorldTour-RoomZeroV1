import { BoxGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Shape, Vector3 } from '@iwsdk/core';
import { box, DetailBatch, london, unitBox, unitLeaf, unitPole } from './london-materials.js';
import {batchStaticCity} from './static-city-batches.js';

const limestone = new MeshStandardMaterial({color:'#ead6ae',roughness:.88});
const slate = new MeshStandardMaterial({color:'#3d4e60',roughness:.78});
const iron = new MeshStandardMaterial({color:'#774c30',roughness:.57,metalness:.3});
const river = new MeshStandardMaterial({color:'#287482',roughness:.43,metalness:.15});
const bookGreen = new MeshStandardMaterial({color:'#2c6159',roughness:.8});
const awning = new MeshStandardMaterial({color:'#6a3546',roughness:.89});

function makeTower(): Group {
  const tower = new Group();
  tower.name = 'Eiffel Tower miniature';
  const beamGeometry = new BoxGeometry(1,1,1);
  const vertical = new Vector3(0,1,0);
  const span = new Vector3();
  const orientation = new Quaternion();
  const strut = (name: string, from: Vector3, to: Vector3, width: number) => {
    span.subVectors(to,from);
    const length=span.length();
    const mesh=new Mesh(beamGeometry,iron);
    mesh.name=name;
    mesh.position.copy(from).add(to).multiplyScalar(.5);
    mesh.quaternion.copy(orientation.setFromUnitVectors(vertical,span.normalize()));
    mesh.scale.set(width,length+.001,width);
    tower.add(mesh);
  };
  const levels = [[0,.058],[.043,.045],[.089,.032],[.140,.023],[.197,.014],[.250,.008],[.291,.006]];
  const corners = levels.map(([y,r]) => [[-r,-r],[r,-r],[r,r],[-r,r]].map(([x,z]) => new Vector3(x,y,z)));
  for(let i=0;i<corners.length-1;i++){
    const lower=corners[i], upper=corners[i+1];
    for(let corner=0;corner<4;corner++){
      const neighbour=(corner+1)%4;
      strut('Tapered lattice pillar',lower[corner],upper[corner],i<2?.006:.004);
      if(i>0){
        strut('Diagonal iron brace',lower[corner],upper[neighbour],.0019);
        strut('Diagonal iron brace',lower[neighbour],upper[corner],.0019);
      }
    }
  }
  for(const index of [2,3,6]){
    const [y,r]=levels[index];
    box(tower,'Observation platform',r*2+.012,.005,r*2+.012,0,y,0,iron,.0006);
  }
  const arch=new Shape();
  arch.moveTo(-.049,.018);
  arch.quadraticCurveTo(0,.122,.049,.018);
  arch.lineTo(.039,.018);
  arch.quadraticCurveTo(0,.105,-.039,.018);
  arch.closePath();
  const archGeometry=new ExtrudeGeometry(arch,{depth:.003,bevelEnabled:false,curveSegments:12});
  for(let side=0;side<4;side++){
    const front=new Group();
    front.rotation.y=side*Math.PI/2;
    const mesh=new Mesh(archGeometry,iron);
    mesh.name='First-floor arch';
    mesh.position.z=.058;
    mesh.rotation.x=-.28;
    front.add(mesh);
    tower.add(front);
  }
  for(const position of corners[0]){
    box(tower,'Pillar footing',.019,.008,.019,position.x,.004,position.z,limestone,.001);
  }
  strut('Antenna',new Vector3(0,.292,0),new Vector3(0,.324,0),.0023);
  return tower;
}

function apartment(name: string, width: number, height: number): Group {
  const facade = new Group();
  facade.name=name;
  const depth=.061;
  box(facade,'Limestone facade',width,height,depth,0,height/2,0,limestone,.001);
  box(facade,'Cornice',width+.007,.005,depth+.008,0,height,0,limestone,.0006);
  const roof = new Shape();
  roof.moveTo(-width/2-.003,0);
  roof.lineTo(width/2+.003,0);
  roof.lineTo(width/2-.013,.026);
  roof.lineTo(-width/2+.013,.026);
  roof.closePath();
  const mansard=new Mesh(new ExtrudeGeometry(roof,{depth:depth+.007,bevelEnabled:false}),slate);
  mansard.name='Slate mansard';
  mansard.position.set(0,height+.002,-depth/2-.0035);
  facade.add(mansard);
  const details=new DetailBatch();
  for(let floor=0;floor<3;floor++){
    const y=.023+floor*.025;
    for(const x of [-width*.29,0,width*.29]){
      details.add('Tall window casing',unitBox,slate,x,y,.031,.011,.017,.002);
      details.add('Warm window light',unitBox,london.window,x,y,.0322,.007,.013,.001);
      details.add('Iron balcony railing',unitBox,iron,x,y-.006,.036,.015,.005,.001);
    }
    details.add('Facade stringcourse',unitBox,limestone,0,y-.010,.031,width+.002,.002,.003);
  }
  for (const x of [-width*.24,width*.24]){
    details.add('Dormer casing',unitBox,limestone,x,height+.012,.033,.014,.016,.008);
    details.add('Dormer glass',unitBox,london.window,x,height+.012,.0374,.008,.009,.001);
  }
  details.finish(facade);
  return facade;
}

export function makeParisTabletop(): Group {
  const root = new Group();
  root.name='Paris evening-signal miniature';
  box(root,'Lacquered display base',.88,.016,.50,0,.008,0,london.base,.004);
  box(root,'Brass reveal',.876,.003,.496,0,.015,0,london.edge,.001);
  box(root,'Limestone city ground',.866,.006,.486,0,.019,0,limestone,.001);
  box(root,'Seine',.86,.002,.116,0,.023,-.064,river,.001);
  for(const z of [-.128,-.002])box(root,'Stone riverside parapet',.85,.008,.008,0,.028,z,london.stone,.0008);
  const tower=makeTower();
  tower.position.set(.046,.023,-.169);
  root.add(tower);
  for(const [index,[x,z,width,height]] of [[-.345,-.194,.098,.103],[-.241,-.194,.093,.118],[-.140,-.194,.090,.108],[.296,-.189,.112,.119],[.395,-.187,.070,.102]].entries()){
    const home=apartment('Paris apartment '+(index+1),width,height);
    home.position.set(x,.023,z);
    root.add(home);
  }
  for(const x of [-.325,.177,.318]){
    box(root,'Stone crossing',.034,.009,.148,x,.030,-.067,limestone,.0012);
    for(const edge of [-.015,.015])box(root,'Bridge parapet',.003,.008,.144,x+edge,.037,-.067,london.stone,.0006);
  }
  for(const x of [-.251,-.128]){
    box(root,'Green bookseller case',.040,.014,.021,x,.035,-.135,bookGreen,.0009);
    const lid=box(root,'Raised bookseller lid',.043,.003,.024,x,.048,-.142,bookGreen,.0007);
    lid.rotation.x=-.75;
    for(const dx of [-.010,0,.010])box(root,'Printed booklet',.008,.002,.013,x+dx,.043,-.132,limestone,.0003);
  }
  box(root,'Print stall canvas',.048,.003,.027,-.19,.063,-.157,awning,.0006);
  for(const x of [-.21,-.17])box(root,'Print stall post',.003,.040,.003,x,.043,-.160,iron,.0004);
  const details=new DetailBatch();
  for(const [x,z] of [[-.28,.12],[-.18,-.12],[.18,-.12],[.28,.12]]){
    details.add('Route marker stones',unitPole,london.stone,x,.026,z,.039,.005,.039);
    details.add('Route marker brass',unitPole,london.edge,x,.029,z,.032,.001,.032);
  }
  for(const [x,z] of [[-.392,.135],[-.128,.174],[.018,.177],[.146,.165],[.415,.154],[.416,-.135]]){
    details.add('Planter',unitBox,london.stone,x,.027,z,.028,.008,.028);
    details.add('Tree trunk',unitPole,london.wood,x,.046,z,.003,.039,.003);
    details.add('Tree crown',unitLeaf,london.leaf,x,.076,z,.019,.027,.019);
  }
  for(let i=0;i<20;i++){
    const x=-.41+i*.043;
    details.add('Promenade stone joint',unitBox,london.stone,x,.0222,.058,.001,.001,.08);
    if(i%3===0){
      details.add('Seine glint',unitBox,london.ripple,x,.0242,-.053,.023,.0008,.001);
      details.add('Quay lamp post',unitPole,iron,x,.049,.017,.0018,.051,.0018);
      details.add('Quay lantern',unitBox,london.window,x,.078,.017,.008,.011,.008);
    }
  }
  details.finish(root);
  return batchStaticCity(root);
}
