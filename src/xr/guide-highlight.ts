import {Mesh,type Object3D,type Material,type MeshStandardMaterial} from '@iwsdk/core';
import type {GuideAction} from '../case/guide-content.js';
export class GuideHighlight{
  private changed:{mesh:Mesh;original:Material|Material[];owned:Material[]}[]=[];
  constructor(private roots:Readonly<Record<'emitter'|'receiver',Object3D>>){}
  show(action:GuideAction):void{
    this.clear();
    const id=action==='show-emitter'?'emitter':action==='show-receiver'?'receiver':null;if(!id)return;
    this.roots[id].traverse(object=>{
      if(!(object instanceof Mesh))return;
      const original=object.material,source=Array.isArray(original)?original:[original],owned=source.map(material=>material.clone());
      for(const material of owned)if('emissive' in material&&'emissiveIntensity' in material){const surface=material as MeshStandardMaterial;surface.emissive.set('#44cfe0');surface.emissiveIntensity=.8;surface.emissiveMap=null;surface.needsUpdate=true;}
      object.material=Array.isArray(original)?owned:owned[0];this.changed.push({mesh:object,original,owned});
    });
  }
  clear():void{for(const item of this.changed){item.mesh.material=item.original;for(const material of item.owned)material.dispose();}this.changed=[];}
}
