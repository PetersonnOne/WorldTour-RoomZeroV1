import { Group, MeshStandardMaterial } from '@iwsdk/core';
import { box, DetailBatch, london, unitBox, unitLeaf, unitPole } from './london-materials.js';
import { cairoTower, felucca, gizaGroup, limestone, plaster, quayBuilding } from './cairo-landmarks.js';
import {batchStaticCity} from './static-city-batches.js';

const nile=new MeshStandardMaterial({color:'#237f8c',roughness:.39,metalness:.12});
const quay=new MeshStandardMaterial({color:'#b99265',roughness:.92});
const textile=new MeshStandardMaterial({color:'#ad5145',roughness:.89});

// Composed destination miniature, with the same seated reach and marker anchors as London.
export function makeCairoTabletop():Group {
  const board=new Group();
  board.name='Cairo Nile lantern miniature';
  box(board,'Lacquered display base',.88,.016,.50,0,.008,0,london.base,.004);
  box(board,'Brass reveal',.876,.003,.496,0,.015,0,london.edge,.001);
  box(board,'Warm stone ground',.866,.006,.486,0,.019,0,limestone,.001);
  box(board,'Nile blue water',.86,.002,.123,0,.023,-.044,nile,.001);
  for(const z of [-.110,.021])box(board,'Quay coping',.85,.008,.008,0,.028,z,quay,.0008);
  for(const x of [-.312,.182]){
    box(board,'Stone walk across the water',.040,.009,.143,x,.030,-.045,plaster,.001);
    for(const edge of [-.017,.017])box(board,'Walk parapet',.004,.007,.141,x+edge,.037,-.045,quay,.0006);
  }
  const island=box(board,'Tower island',.112,.010,.101,-.012,.027,-.021,plaster,.003);
  island.rotation.y=-.08;
  const tower=cairoTower();
  tower.position.set(-.014,.032,-.022);
  board.add(tower);
  const pyramids=gizaGroup();
  pyramids.position.set(.274,.022,-.182);
  board.add(pyramids);
  for(const [index,[x,z,width,height]] of [[-.359,-.188,.095,.101],[-.254,-.188,.090,.089],[-.149,-.189,.101,.109],[-.375,.081,.075,.089],[-.382,.167,.078,.074]].entries()){
    const house=quayBuilding('Riverside building '+(index+1),width,height);
    house.position.set(x,.022,z);
    board.add(house);
  }
  for(const x of [-.241,-.121]){
    box(board,'Letterpress stall counter',.036,.016,.021,x,.034,-.126,london.wood,.001);
    for(const side of [-.016,.016])box(board,'Canopy post',.002,.036,.002,x+side,.051,-.131,london.dark,.0003);
    box(board,'Woven stall canopy',.043,.003,.030,x,.068,-.128,textile,.0008).rotation.x=.12;
    box(board,'Paper docket stack',.018,.002,.012,x,.043,-.125,plaster,.00025);
  }
  const boat=felucca();
  boat.rotation.y=-Math.PI/2;
  boat.position.set(.301,.025,-.044);
  board.add(boat);
  box(board,'Landing bench',.035,.006,.013,.236,.041,-.136,london.wood,.0008);

  const details=new DetailBatch();
  for(const [x,z] of [[-.28,.12],[-.18,-.12],[.18,-.12],[.28,.12]]){
    details.add('Discovery marker base',unitPole,quay,x,.026,z,.036,.005,.036);
    details.add('Discovery marker brass',unitPole,london.edge,x,.029,z,.032,.001,.032);
  }
  for(const [x,z] of [[-.177,.169],[-.078,.170],[.057,.164],[.147,.166],[.411,.157]]){
    details.add('Planter',unitBox,plaster,x,.027,z,.027,.009,.024);
    details.add('Palm trunk',unitPole,london.wood,x,.054,z,.0028,.052,.0028);
    details.add('Palm crown',unitLeaf,london.leaf,x,.083,z,.020,.010,.020);
    details.add('Palm crown detail',unitLeaf,london.leafLight,x+.008,.085,z-.004,.010,.009,.013);
  }
  for(let index=0;index<17;index++){
    const x=-.34+index*.041;
    details.add('Promenade tile seam',unitBox,quay,x,.0224,.063,.0009,.0006,.070);
    if(index%3===0){
      details.add('Water reflection',unitBox,london.ripple,x,.0241,-.080+index%4*.012,.022,.0005,.0015);
      details.add('Lantern post',unitPole,london.dark,x,.050,.036,.0019,.053,.0019);
      details.add('Lantern glass',unitBox,london.window,x,.079,.036,.007,.011,.007);
      details.add('Lantern cap',unitBox,london.dark,x,.085,.036,.009,.003,.009);
    }
  }
  details.finish(board);
  return batchStaticCity(board);
}
