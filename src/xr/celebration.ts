import {InstancedMesh,Object3D} from '@iwsdk/core';

export class Celebration {
  private elapsed=0;
  private active=false;
  private dummy=new Object3D();
  constructor(private mesh:InstancedMesh){mesh.visible=false;}
  start(final=false):void {this.elapsed=0;this.active=true;this.mesh.count=final?72:42;this.mesh.visible=true;}
  stop():void {this.active=false;this.mesh.visible=false;}
  update(delta:number):void {
    if(!this.active)return;
    this.elapsed+=Math.min(delta,.1);
    if(this.elapsed>2.7){this.stop();return;}
    for(let i=0;i<this.mesh.count;i++){
      const fall=this.elapsed*.23+(i%9)*.025;
      this.dummy.position.set(((i*37)%71/71-.5)*.86+Math.sin(i+this.elapsed*2)*.015,1.55-fall,-.65+((i*19)%71/71-.5)*.48);
      this.dummy.rotation.set(i+this.elapsed*1.7,i*.7+this.elapsed,i*.3);
      this.dummy.scale.setScalar(Math.max(0,Math.min(1,(2.7-this.elapsed)*2)));
      this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
  }
}
