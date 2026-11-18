import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from '@iwsdk/core';

export function makeExhibition(): Group {
  const gallery = new Group();
  gallery.name = 'Desktop exhibition surround';
  const wall = new MeshBasicMaterial({color:'#243348'});
  const recess = new MeshBasicMaterial({color:'#30465a'});
  const floor = new MeshBasicMaterial({color:'#182637'});
  const trim = new MeshBasicMaterial({color:'#a29068'});
  const surface=(name:string, material:MeshBasicMaterial, width:number,height:number,depth:number,x:number,y:number,z:number)=>{
    const mesh=new Mesh(new BoxGeometry(width,height,depth),material);
    mesh.name=name;
    mesh.position.set(x,y,z);
    gallery.add(mesh);
  };
  surface('Gallery back wall',wall,8,4,.06,0,1.96,-1.58);
  surface('Quiet display recess',recess,2.36,2.5,.01,0,1.57,-1.542);
  for(const x of [-1.22,1.22])surface('Brass display trim',trim,.013,2.5,.012,x,1.57,-1.537);
  surface('Gallery lower band',floor,8,.37,.01,0,.185,-1.535);
  surface('Gallery floor',floor,8,.02,5,0,-.035,.5);
  surface('Left return wall',wall,.04,4,5,-1.72,1.96,.9);
  surface('Right return wall',wall,.04,4,5,1.72,1.96,.9);
  surface('Gallery ceiling',wall,8,.04,5,0,3.1,.9);
  return gallery;
}
