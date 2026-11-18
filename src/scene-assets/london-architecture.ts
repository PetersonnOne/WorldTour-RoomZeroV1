import {Group,Mesh,Shape,ExtrudeGeometry,Vector3,CylinderGeometry,type Material} from '@iwsdk/core';
import {surfaceFrame,placeOnSurface} from './lib/hardsurface.js';
import {london,box,DetailBatch,unitBox} from './london-materials.js';

export function terrace(name:string,width:number,height:number,depth:number,material:Material,clock=false):Group{
  const root=new Group();root.name=name;
  box(root,'Stone foundation',width+.007,.007,depth+.007,0,.0035,0,london.stone);
  box(root,'Continuous masonry',width,height,depth,0,.004+height/2,0,material,.0015);
  box(root,'Cornice',width+.006,.005,depth+.006,0,height+.003,0,london.cream);
  const ridge=.016,shape=new Shape();shape.moveTo(-width/2-.003,0);shape.lineTo(width/2+.003,0);shape.lineTo(0,ridge);shape.closePath();
  const roof=new Mesh(new ExtrudeGeometry(shape,{depth:depth+.008,bevelEnabled:false,curveSegments:1}),london.roof);roof.name='Continuous pitched slate roof';roof.position.set(0,height+.006,-depth/2-.004);root.add(roof);
  for(const x of [-width*.29,width*.29]){
    box(root,'Chimney',.009,.025,.009,x,height+ridge*.5+.012,0,london.brick,.0007);
    box(root,'Chimney cap',.012,.004,.012,x,height+ridge*.5+.026,0,london.stone,.0006);
  }
  const facade=new Group();facade.name='Front facade';
  placeOnSurface(facade,surfaceFrame(new Vector3(0,.004,depth/2),new Vector3(0,0,1),new Vector3(1,0,0)),.0004);root.add(facade);
  const windows=new DetailBatch(),columns=Math.max(2,Math.floor(width/.022)),floors=clock?2:Math.max(2,Math.floor(height/.033));
  for(let floor=0;floor<floors;floor++)for(let column=0;column<columns;column++){
    const x=(column-(columns-1)/2)*(width/(columns+1)),y=.032+floor*.029;
    if(y+.012>height-.01)continue;
    windows.add('Cream window surrounds',unitBox,london.cream,x,y,.001,.012,.018,.002);
    windows.add('Warm inset window panes',unitBox,london.window,x,y,.0022,.0085,.014,.001);
    windows.add('Window mullions',unitBox,london.roof,x,y,.0029,.0009,.014,.0008);
    windows.add('Window sills',unitBox,london.cream,x,y-.009,.002,.015,.002,.003);
  }
  windows.finish(facade);
  const door=new Shape();door.moveTo(-.006,0);door.lineTo(.006,0);door.lineTo(.006,.017);door.absarc(0,.017,.006,0,Math.PI,false);door.closePath();
  const doorway=new Mesh(new ExtrudeGeometry(door,{depth:.0015,bevelEnabled:false,curveSegments:6}),london.dark);doorway.name='Arched entrance';facade.add(doorway);
  box(facade,'Door threshold',.018,.002,.006,0,.001,.002,london.stone,.0004);
  if(clock){
    const dialRoot=new Group();dialRoot.name='Station clock';dialRoot.position.set(0,height-.017,.002);facade.add(dialRoot);
    const dial=new Mesh(new CylinderGeometry(.012,.012,.002,24).rotateX(Math.PI/2),london.edge);dial.name='Clock bezel';dialRoot.add(dial);
    const face=new Mesh(new CylinderGeometry(.0098,.0098,.002,24).rotateX(Math.PI/2),london.cream);face.name='Clock face';face.position.z=.001;dialRoot.add(face);
    box(dialRoot,'Minute hand',.001,.008,.001,0,.003,.0027,london.dark,.0001);
    box(dialRoot,'Hour hand',.006,.001,.001,.002,0,.0028,london.dark,.0001);
  }
  return root;
}

export function marketStall(name:string):Group{
  const root=new Group();root.name=name;
  box(root,'Timber counter',.052,.014,.025,0,.019,0,london.wood);
  for(const x of [-.023,.023])for(const z of [-.010,.010])box(root,'Canopy upright',.003,.044,.003,x,.022,z,london.wood,.0004);
  const canvas=new Group();canvas.name='Striped sloping canopy';
  placeOnSurface(canvas,surfaceFrame(new Vector3(0,.045,0),new Vector3(0,1,.15).normalize(),new Vector3(1,0,0)),0);root.add(canvas);
  for(let i=0;i<6;i++)box(canvas,'Canvas stripe',.010,.033,.002,(i-2.5)*.010,0,0,i%2?london.cream:london.teal,.0003);
  box(root,'Front canvas valance',.06,.006,.002,0,.040,.016,london.teal,.0004);
  for(const x of [-.015,0,.015])box(root,'Produce crate',.012,.006,.016,x,.029,.002,london.rose,.0006);
  return root;
}
