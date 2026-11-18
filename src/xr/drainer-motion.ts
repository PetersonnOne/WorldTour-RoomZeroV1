import {AnimationMixer,type AnimationClip,type AnimationAction,type Object3D} from '@iwsdk/core';
// Own animation bindings, while geometry, textures and source clips stay cached.
export class DrainerMotion{
  private mixer:AnimationMixer;
  private action:AnimationAction;
  private root:Object3D;
  constructor(root:Object3D,clips:readonly AnimationClip[]){
    const clip=clips.find(clip=>clip.duration>0&&Number.isFinite(clip.duration));
    if(!clip)throw new Error('Drainer movement clip missing');
    this.root=root;this.mixer=new AnimationMixer(root);this.action=this.mixer.clipAction(clip);this.action.play();
  }
  update(delta:number,speed=1):void{this.mixer.update(Math.max(0,Math.min(delta,.1))*speed);}
  reset():void{this.action.reset().play();this.mixer.setTime(0);}
  dispose():void{this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);}
}
