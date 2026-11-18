import {Group,Mesh,Vector3,TorusGeometry} from '@iwsdk/core';
import {LoftSurface,surfaceFrame,placeOnSurface} from './lib/hardsurface.js';
import {london,box,DetailBatch,unitBox,unitPole,unitLeaf} from './london-materials.js';
import {terrace,marketStall} from './london-architecture.js';
import {batchStaticCity} from './static-city-batches.js';

// Original stylized chapter miniature, not a geographic reconstruction.
// Retains the original 0.88 x 0.50 m footprint, Y-up and +Z towards the player.
// Arrival/Market/Quay/Gate centres and all actor interaction coordinates stay fixed.
export function makeLondonTabletop():Group{
  const root=new Group();root.name='London waterfront miniature';
  box(root,'Lacquered display base',.88,.016,.50,0,.008,0,london.base,.004);
  box(root,'Brass reveal',.876,.003,.496,0,.015,0,london.edge,.001);
  box(root,'Raised city ground',.866,.005,.486,0,.018,0,london.ground,.002);
  box(root,'River Thames illustration',.31,.002,.285,.266,.021,-.098,london.water,.002);
  box(root,'West embankment coping',.012,.007,.286,.108,.023,-.098,london.stone);
  box(root,'East embankment',.034,.007,.285,.417,.023,-.098,london.stone);
  box(root,'Quay landing pier',.12,.008,.106,.174,.024,-.12,london.pavement);
  box(root,'Quay wooden landing',.043,.006,.068,.244,.023,-.112,london.wood);
  box(root,'Riverside promenade',.72,.003,.047,0,.022,.12,london.pavement);
  box(root,'Market alley',.037,.003,.25,-.18,.022,0,london.road);
  box(root,'Quay approach',.036,.003,.18,.18,.022,.025,london.road);
  box(root,'Portal arrival apron',.14,.008,.060,.28,.025,.215,london.pavement);
  const details=new DetailBatch();
  for(let i=0;i<32;i++)for(const z of [.104,.135])details.add('Promenade paving joints',unitBox,london.stone,-.35+i*.022,.024,z,.001,.0006,.014);
  for(let i=0;i<13;i++)details.add('Alley centre cobbles',unitBox,london.pavement,-.18,.024,-.108+i*.018,.012,.0006,.005);
  const buildings:[string,number,number,number,number,number,typeof london.brick,boolean?][]=[
    ['Arrival station',-.355,.032,.105,.145,.065,london.brick,true],
    ['Cream terrace',-.252,.032,.083,.095,.065,london.cream],
    ['Rose terrace',-.079,.035,.073,.105,.063,london.rose],
    ['Quayside warehouse',.015,-.177,.086,.113,.070,london.brick],
    ['Market corner house',-.28,-.181,.075,.120,.068,london.rose],
    ['Northbank warehouse',-.375,-.18,.080,.095,.066,london.brick],
    ['Market bookshop',-.080,-.18,.070,.092,.064,london.cream],
  ];
  for(const[name,x,z,w,h,d,material,clock]of buildings){const house=terrace(name,w,h,d,material,clock);house.position.set(x,.022,z);root.add(house);}
  for(const[x,z]of [[-.37,-.055],[-.285,-.055]]){const stall=marketStall('Market canopy');stall.position.set(x,.022,z);root.add(stall);}
  for(const[x,z]of [[-.28,.12],[-.18,-.12],[.18,-.12],[.28,.12]]){
    const radius=x===.28?.072:.041;
    details.add('Stone discovery medallions',unitPole,london.stone,x,.025,z,radius,.006,radius);
    details.add('Inset brass discovery medallions',unitPole,london.edge,x,.0283,z,radius*.82,.001,radius*.82);
  }
  for(const[x,z]of [[-.405,.19],[-.15,.19],[.04,.19],[.40,.17],[-.405,-.118],[.075,-.04]]){
    details.add('Lamp footings',unitPole,london.dark,x,.025,z,.005,.007,.005);
    details.add('Lamp posts',unitPole,london.dark,x,.058,z,.0016,.066,.0016);
    details.add('Lantern bases',unitBox,london.dark,x,.088,z,.011,.003,.011);
    details.add('Warm lantern glass',unitBox,london.window,x,.095,z,.007,.012,.007);
    details.add('Lantern roofs',unitBox,london.dark,x,.102,z,.012,.003,.012);
  }
  for(const[x,z]of [[-.405,.092],[-.11,.192],[.055,.19],[.416,.015],[-.18,-.22]]){
    details.add('Tree planters',unitBox,london.stone,x,.025,z,.030,.008,.030);
    details.add('Tree trunks',unitPole,london.wood,x,.045,z,.003,.040,.003);
    details.add('Rounded tree crowns',unitLeaf,london.leaf,x,.074,z,.020,.028,.021);
    details.add('Tree crown highlights',unitLeaf,london.leafLight,x+.007,.084,z+.003,.014,.017,.014);
  }
  for(const[x,z]of [[-.03,.18],[.05,.02]]){
    details.add('Park bench seats',unitBox,london.wood,x,.036,z,.038,.004,.014);
    details.add('Park bench backs',unitBox,london.wood,x,.046,z-.006,.038,.018,.003);
    for(const dx of [-.013,.013])details.add('Bench supports',unitBox,london.dark,x+dx,.029,z,.003,.012,.010);
  }
  for(let i=0;i<10;i++)details.add('River light strokes',unitBox,london.ripple,.285+(i%3)*.035,.0223,-.22+i*.025,.026+(i%2)*.015,.0004,.0013);
  for(const z of [-.14,-.085])details.add('Mooring bollards',unitPole,london.dark,.265,.030,z,.003,.012,.003);
  details.finish(root);
  const hull=LoftSurface.tube([{z:-.037,halfW:.002,hUp:.003,hDown:.003},{z:-.025,halfW:.013,hUp:.007,hDown:.006},{z:.024,halfW:.013,hUp:.007,hDown:.006},{z:.039,halfW:.001,hUp:.003,hDown:.003}]);
  const boat=new Group();boat.name='Unbranded river launch';boat.position.set(.335,.022,-.025);
  const hullMesh=new Mesh(hull.build([-.037,-.025,0,.024,.039],12,true),london.teal);hullMesh.name='Continuous boat hull';boat.add(hullMesh);
  box(boat,'Launch cabin',.018,.015,.031,0,.012,-.005,london.cream);
  box(boat,'Cabin slate roof',.023,.003,.037,0,.021,-.005,london.roof);
  box(boat,'Forward cabin window',.013,.007,.001,0,.014,.011,london.dark,.0002);root.add(boat);
  const compass=new Group();compass.name='Compass medallion';placeOnSurface(compass,surfaceFrame(new Vector3(-.39,.022,.205),new Vector3(0,1,0),new Vector3(1,0,0)),.001);
  const rim=new Mesh(new TorusGeometry(.016,.001,5,24),london.edge);rim.name='Compass rim';compass.add(rim);
  box(compass,'Compass north bar',.002,.024,.001,0,0,0,london.edge,.0002);
  box(compass,'Compass east bar',.024,.002,.001,0,0,0,london.edge,.0002);root.add(compass);
  return batchStaticCity(root);
}
