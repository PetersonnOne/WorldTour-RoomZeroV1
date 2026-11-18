import {Group,Mesh,LatheGeometry,SphereGeometry,CylinderGeometry,Vector2,Vector3} from '@iwsdk/core';
import {alignSpan,surfaceFrame,placeOnSurface} from './lib/hardsurface.js';
import {london,box,cleanGeometry} from './london-materials.js';

// Anonymous tabletop figurine; not a final likeness for any named profile.
// +Z front, Y up. Feet at -0.005 m meet the authored arrival/departure pads.
export function makeTravellerMiniature():Group{
  const root=new Group();root.name='Anonymous travel miniature';
  for(const x of [-.007,.007]){
    box(root,'Walking boots',.011,.008,.019,x,-.001,.003,london.dark,.002);
    const leg=new Mesh(new CylinderGeometry(.0045,.004,.024,8),london.roof);leg.name='Trouser leg';leg.position.set(x,.015,0);root.add(leg);
  }
  const coatProfile=[new Vector2(0,0),new Vector2(.017,0),new Vector2(.017,.006),new Vector2(.012,.028),new Vector2(.015,.034),new Vector2(.009,.040),new Vector2(0,.040)];
  const coat=new Mesh(cleanGeometry(new LatheGeometry(coatProfile,16)),london.teal);coat.name='Continuous travel coat';coat.position.y=.026;root.add(coat);
  const neck=new Mesh(new CylinderGeometry(.004,.004,.006,8),london.cream);neck.name='Collar';neck.position.y=.068;root.add(neck);
  const head=new Mesh(new SphereGeometry(.010,12,8),london.cream);head.name='Featureless miniature head';head.position.y=.078;root.add(head);
  const hat=new Mesh(new CylinderGeometry(.011,.012,.006,12),london.roof);hat.name='Travel cap';hat.position.y=.087;root.add(hat);
  box(root,'Cap peak',.016,.002,.011,0,.085,.010,london.roof,.0008);
  for(const side of [-1,1]){
    const arm=new Mesh(new CylinderGeometry(.0045,.004,.024,8),london.teal);arm.name='Coat sleeve';
    const length=alignSpan(arm,new Vector3(side*.012,.058,0),new Vector3(side*.022,.038,.004));arm.scale.y=length/.024;root.add(arm);
    const hand=new Mesh(new SphereGeometry(.0045,8,6),london.cream);hand.name='Miniature hand';hand.position.set(side*.022,.036,.004);root.add(hand);
  }
  const pack=new Group();pack.name='Day pack';placeOnSurface(pack,surfaceFrame(new Vector3(0,.049,-.012),new Vector3(0,0,-1),new Vector3(-1,0,0)),.004);root.add(pack);
  box(pack,'Rounded rucksack',.020,.025,.010,0,0,0,london.wood,.002);
  box(pack,'Rucksack flap',.022,.006,.011,0,.009,.001,london.edge,.001);
  box(root,'Coat front placket',.002,.030,.002,0,.046,.013,london.edge,.0003);
  return root;
}
