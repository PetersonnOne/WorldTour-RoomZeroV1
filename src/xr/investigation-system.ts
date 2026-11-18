import { createSystem, Pressed, Grabbed, GrabSystem, UIKitMLAsset, VisibilityState, Vector3, InputComponent, AssetManager, type Entity, type Object3D, type InstancedMesh } from '@iwsdk/core';
import { Evidence } from './evidence-component.js';
import { WorldTourSession } from '../application/world-tour-session.js';
import { getTraveller } from '../application/tourist-preferences.js';
import { STOP_IDS, type ProfileId } from '../case/tour-content.js';
import { CHAPTERS, CITY_ORDER, nextCity, type City } from '../case/chapters.js';
import type { TourCommand, EncounterCommand } from '../case/tour-core.js';
import { TourTarget } from './tour-target-component.js';
import { EVIDENCE, type EvidenceId, type Pose } from '../case/case-core.js';
import { journalPage } from '../case/travel-journal.js';
import { DEFAULT_PLACEMENT, adjustPlacement, placementFrame, type Placement } from '../application/workspace-placement.js';
import { CHECKPOINT_KEY, checkpointStorage } from '../application/journey-checkpoint.js';
import { HostAudio, WELCOME } from '../audio/host-audio.js';
import {GuideController} from './guide-controller.js';
import {GuideHighlight} from './guide-highlight.js';
import {DrainerMotion} from './drainer-motion.js';
import { CompassController } from './compass-controller.js';
import {FeedbackTracker, type ExperienceEvent} from '../application/experience-feedback.js';
import {EXPERIENCE_LINES,roomZeroBrief,roomZeroDebrief} from '../case/room-zero-content.js';
import {PREVIEW_FRAMES,type PreviewMode} from '../application/preview-frame.js';
import {Celebration} from './celebration.js';
import {devRecorder} from '../ui/dev-recorder.js';

export class InvestigationSystem extends createSystem({
  evidence: { required: [Evidence] },
  pressed: { required: [Evidence, Pressed] },
  held: { required: [Evidence, Grabbed] },
  tourTargets: {required:[TourTarget,Pressed]},
}) {
  private journey=new WorldTourSession();
  private session=this.journey.investigation;
  private temp = new Vector3();
  private panel!: UIKitMLAsset;
  private beam!: Object3D;
  private grabs!: GrabSystem;
  private avatar!:Object3D;
  private drainer!:Object3D;
  private stasis!:Object3D;
  private map!:Object3D;
  private cityMaps=new Map<City,readonly Object3D[]>();
  private welcomeOpen=true;
  private welcomePlaying=false;
  private host=new HostAudio();
  private portal!:Object3D;
  private pulse!:Object3D;
  private pulseStart=new Vector3();
  private pulseEnd=new Vector3();
  private pulseDirection=new Vector3();
  private pulseAxis=new Vector3(1,0,0);
  private pulseUntil=0;
  private avatarTarget=new Vector3();
  private journalIndex=0;
  private workspace!:Object3D;
  private placement:Placement=DEFAULT_PLACEMENT;
  private headPosition=new Vector3();
  private headForward=new Vector3();
  private settingsOpen=false;
  private deleteBefore=0;
  private guide!:GuideController;
  private highlight!:GuideHighlight;
  private guideOpen=false;
  private portalShell?:Object3D;
  private drainerMotion?:DrainerMotion;
  private compass?: CompassController;
  private feedback=new FeedbackTracker();
  private celebration?:Celebration;
  private eventUntil=0;
  private eventVoice=true;
  private reducedEffects=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private debriefPage=0;
  private previewMode:PreviewMode='overview';
  private previousLab=false;

  init(): void {
    // The local emulator draws two high-resolution eyes on an older desktop GPU.
    // Reduce the raster cost while preserving geometry and the viewing angle.
    // This affects development emulation before XR starts; headset builds retain
    // their normal resolution. Public WebXRManager API, no camera override.
    if(import.meta.env.DEV&&Object.prototype.hasOwnProperty.call(navigator,'xr')&&!this.world.renderer.xr.isPresenting)this.world.renderer.xr.setFramebufferScaleFactor(.5);
    if(import.meta.env.DEV)this.cleanupFuncs.push(devRecorder(this.world.renderer.domElement,this.host));
    this.panel = this.world.requireSceneObject<UIKitMLAsset>('case-panel');
    this.workspace=this.world.requireSceneObject('workspace');
    this.celebration=new Celebration(this.world.requireSceneObject<InstancedMesh>('tabletop-celebration'));
    this.portalShell=this.world.getSceneObject('portal-terminal');
    this.beam = this.world.requireSceneObject('beam');
    this.beam.visible = false;
    this.grabs = this.world.getSystem(GrabSystem)!;
    this.avatar=this.world.requireSceneObject('avatar');
    this.drainer=this.world.requireSceneObject('drainer');
    const drainerShell=this.world.getSceneObject('drainer-robot-shell');
    if(drainerShell){this.drainerMotion=new DrainerMotion(drainerShell,AssetManager.getGLTF('drainer-robot',{shared:true})!.animations);this.cleanupFuncs.push(()=>this.drainerMotion?.dispose());}
    this.stasis=this.world.requireSceneObject('stasis');
    this.map=this.world.requireSceneObject('tour-map');
    for(const city of CITY_ORDER){
      this.cityMaps.set(city,CHAPTERS[city].mapNodes.map(id=>this.world.requireSceneObject(id)));
    }
    const exhibition=this.world.requireSceneObject('exhibition-surround');
    const xr=this.world.renderer.xr;
    const renderSurround=()=>{
      const blend=xr.getSession()?.environmentBlendMode;
      // IWER installs its XR system as an own property, even when it spoofs the Quest user agent.
      const emulated=Object.prototype.hasOwnProperty.call(navigator,'xr');
      exhibition.visible=emulated || (blend!=='alpha-blend' && blend!=='additive');
      this.panel.requireElementById('xr-enter').setProperties({display:xr.isPresenting?'none':'flex'});
      this.panel.requireElementById('xr-exit').setProperties({display:xr.isPresenting?'flex':'none'});
      this.applyPreview(this.previewMode);
    };
    xr.addEventListener('sessionstart',renderSurround);
    xr.addEventListener('sessionend',renderSurround);
    renderSurround();
    this.cleanupFuncs.push(()=>{
      xr.removeEventListener('sessionstart',renderSurround);
      xr.removeEventListener('sessionend',renderSurround);
      this.host.dispose();
    });
    this.portal=this.world.requireSceneObject('portal-light');
    this.pulse=this.world.requireSceneObject('lumen-shot');this.pulse.visible=false;
    const observe = (entity: Entity) => {
      if(this.journey.state.view!=='lab') return;
      const id = entity.getValue(Evidence,'evidenceId') as EvidenceId;
      if (EVIDENCE.includes(id)) this.investigate({type:'inspect',evidence:id});
    };
    this.cleanupFuncs.push(this.queries.pressed.subscribe('qualify', observe));
    this.cleanupFuncs.push(this.queries.held.subscribe('qualify', (entity) => {
      if (this.journey.state.view!=='lab' || this.session.state.paused || this.session.state.resolved) this.grabs.forceRelease(entity);
      else observe(entity);
    }));
    this.cleanupFuncs.push(this.queries.held.subscribe('disqualify', entity => this.settle(entity)));
    this.bind('time-before', () => this.investigate({type:'time',value:0}));
    this.bind('time-pulse', () => this.investigate({type:'time',value:1}));
    this.bind('time-after', () => this.investigate({type:'time',value:2}));
    this.bind('test', () => this.test());
    this.bind('turn', () => {
      if (this.journey.state.view!=='lab'||this.session.state.paused || this.session.state.resolved) return;
      const entity=this.world.requireSceneEntity('shutter');
      this.grabs.forceRelease(entity);
      const object=this.world.requireSceneObject('shutter');
      object.rotation.y += Math.PI/2;
      this.caption(`Turned the ${roomZeroBrief(this.journey.state,this.session.state).barrier}. Place it in the middle dock, then test the recorded time.`);
    });
    this.bind('confront', () => this.investigate({type:'confront'}));
    this.bind('deduce', () => this.investigate({type:'deduce',theory:'shutter-open'}));
    this.bind('pause', () => {
      if(this.guideOpen){this.guide.cancel();this.panel.requireElementById('guide-action').setProperties({text:'Audio and pending turn stopped. Close the guide before resuming the journey.'});return;}
      if(this.settingsOpen){this.caption('Close settings before resuming the journey.');return;}
      this.releaseAll();
      this.travel({type:'pause',value:!this.journey.state.paused});
    });
    this.bind('reset', () => { this.finishWelcome(); this.reset(); });
    this.bind('welcome-start',()=>this.finishWelcome());
    this.bind('welcome-audio',()=>{void this.hearWelcome();});
    this.bind('welcome-sound',()=>this.toggleSound());
    this.bind('settings-sound',()=>this.toggleSound());
    this.bind('settings-music',()=>{
      this.host.toggleMusic(this.musicActive());
      this.panel.requireElementById('settings-music-label').setProperties({text:this.host.musicOn?'Music enabled':'Music muted'});
    });
    this.bind('settings-effects',()=>{
      this.host.toggleEffects();
      this.panel.requireElementById('settings-effects-label').setProperties({text:this.host.effectsOn?'Effects enabled':'Effects muted'});
    });
    this.bind('preview-overview',()=>this.applyPreview('overview'));
    this.bind('preview-bench',()=>this.applyPreview('bench'));
    this.bind('preview-read',()=>this.applyPreview('read'));
    this.bind('event-voice',()=>{
      this.eventVoice=!this.eventVoice;this.host.stopSpeech();
      this.panel.requireElementById('event-voice-label').setProperties({text:`Sarah events: ${this.eventVoice?'on':'off'}`});
    });
    this.bind('reduced-effects',()=>{
      this.reducedEffects=!this.reducedEffects;this.celebration?.stop();
      this.panel.requireElementById('reduced-effects-label').setProperties({text:`Celebrations: ${this.reducedEffects?'reduced':'on'}`});
    });
    this.panel.requireElementById('reduced-effects-label').setProperties({text:`Celebrations: ${this.reducedEffects?'reduced':'on'}`});
    this.bind('debrief-next',()=>{this.debriefPage=(this.debriefPage+1)%3;this.renderJourney();});
    this.bind('debrief-prev',()=>{this.debriefPage=(this.debriefPage+2)%3;this.renderJourney();});
    this.bind('debrief-listen',()=>{
      const result=roomZeroDebrief(this.journey.state,this.session.state);
      if(result.complete){if(!this.host.soundEnabled)this.caption('Enable sound in Settings to hear Sarah. The written debrief remains available.');else this.announce({caption:'Reading your finding. The aim, result and next step remain in the debrief.',speech:result.speech});}
    });
    for(const profile of ['detective','writer','tourist'] as const) this.bind(`profile-${profile}`,()=>this.reset(profile));
    for(const stop of STOP_IDS)this.bind(`go-${stop}`,()=>this.travel({type:'go',stop}));
    this.bind('meet',()=>{if(this.travel({type:'interact'}).accepted)this.host.chime('record');});
    this.bind('open-lab',()=>this.travel({type:'lab'}));
    this.bind('return-tour',()=>{
      this.releaseAll();
      const recap=roomZeroDebrief(this.journey.state,this.session.state);
      if(this.travel({type:'tour'}).accepted&&!recap.complete)this.announce({caption:recap.finding+' '+recap.relevance,speech:''});
    });
    this.bind('bank',()=>{if(this.travel({type:'bank'}).accepted)this.host.chime('vita');});
    this.bind('depart',()=>{if(this.travel({type:'depart'}).accepted){this.journalIndex=0;this.host.chime();}});
    this.bind('travel-next',()=>{
      const result=this.travel({type:'travel-next'});
      if(!result.accepted)return;
      this.guide.reset();
      this.resetInstruments();
      this.drainerMotion?.reset();
      this.journalIndex=0;
      this.pulseUntil=0;
      this.avatar.position.copy(this.avatarTarget);
      this.host.chime();
    });
    this.bind('city-stories',()=>this.travel({type:'stories'}));
    this.bind('story-supported',()=>this.travel({type:'insight',answer:'supported'}));
    this.bind('story-correct',()=>this.travel({type:'insight',answer:'correct'}));
    this.bind('story-back',()=>this.travel({type:'tour'}));
    this.bind('power-cell',()=>this.travel({type:'cell'}));
    this.bind('recover',()=>this.travel({type:'recover'}));
    this.bind('read-records',()=>{
      this.lastActionMessage=journalPage(this.journey.journal,this.journalIndex++);
      this.caption(this.lastActionMessage);
    });
    this.bind('departure-notebook',()=>{
      const findings=this.journey.journal.filter(entry=>entry.category==='Outcome');
      this.lastActionMessage=journalPage(findings,this.journalIndex++,false);
      this.caption(this.lastActionMessage);
    });
    this.bind('journey-journal',()=>{
      this.lastActionMessage=journalPage(this.journey.journal,this.journalIndex++);
      this.caption(this.lastActionMessage);
    });
    this.bind('assist',()=>this.travel({type:'assist',value:!this.journey.state.assisted}));
    this.bind('settings',()=>{
      this.host.stopSpeech();
      this.guide.close();
      this.releaseAll();this.settingsOpen=!this.settingsOpen;this.deleteBefore=0;
      if(this.settingsOpen)this.travel({type:'pause',value:true});
      this.renderJourney();this.caption(this.settingsOpen?'Journey paused for settings.':'Settings closed. Resume when ready.');
    });
    for(const [id,axis,delta] of [['place-lower','height',-.05],['place-higher','height',.05],['place-nearer','distance',-.05],['place-farther','distance',.05]] as const){
      this.bind(id,()=>{this.placement=adjustPlacement(this.placement,axis,delta);this.placeWorkspace(false);});
    }
    this.bind('place-center',()=>this.placeWorkspace(true));
    this.bind('save-checkpoint',()=>this.saveCheckpoint());
    this.bind('load-checkpoint',()=>this.loadCheckpoint());
    this.bind('delete-checkpoint',()=>{
      if(performance.now()>this.deleteBefore){this.deleteBefore=performance.now()+5000;this.saveCaption('Tap Delete save again within five seconds to remove the saved slot.');return;}
      try{const storage=checkpointStorage();if(!storage)throw new Error();storage.removeItem(CHECKPOINT_KEY);this.deleteBefore=0;this.saveCaption('Local save deleted. Your current journey is unchanged.');}
      catch{this.saveCaption('Browser storage is unavailable. The current journey is safe.');}
    });
    this.cleanupFuncs.push(this.queries.tourTargets.subscribe('qualify',entity=>{
      if(entity.getValue(TourTarget,'targetId')==='drainer'){
        const result=this.journey.dispatch({type:'pulse'});this.lastActionMessage=result.message;
        if(result.accepted){
          this.host.chime('lumen');
          this.host.chime('freeze',.081);
          const side=this.input.xr.gamepads.left?.getButtonPressed(InputComponent.Trigger)?'left':'right';
          this.player.raySpaces[side].getWorldPosition(this.pulseStart);
          this.drainer.getWorldPosition(this.pulseEnd);this.pulseEnd.y+=.06;
          this.workspace.worldToLocal(this.pulseStart);this.workspace.worldToLocal(this.pulseEnd);
          this.pulseDirection.subVectors(this.pulseEnd,this.pulseStart);
          const length=this.pulseDirection.length();
          if(length>.001){
            this.pulse.position.copy(this.pulseStart).add(this.pulseEnd).multiplyScalar(.5);
            this.pulse.quaternion.setFromUnitVectors(this.pulseAxis,this.pulseDirection.normalize());
            this.pulse.scale.set(length/.56,1,1);this.pulseUntil=performance.now()+180;this.pulse.visible=true;
          }
        }
      }
    }));
    this.bind('xr-enter', () => {
      void (async()=>{try{await this.world.launchXR();}catch{this.caption('Immersive view could not start. Check browser permissions and XR support.');}})();
    });
    this.bind('xr-exit', () => {
      this.host.stopSpeech();
      this.guide?.cancel();
      this.releaseAll();this.travel({type:'pause',value:true});
      void (async()=>{try{await this.world.exitXR();}catch{this.caption('Journey paused. Immersive view is already closed or unavailable.');}})();
    });
    this.cleanupFuncs.push(this.session.subscribe(result => {
      this.caption(result.message);
      const state=result.state;
      this.panel.requireElementById('pause-label').setProperties({text:state.paused ? 'Resume' : 'Pause'});
      this.panel.requireElementById('status').setProperties({color:'#faf3df'});
      this.beam.visible=state.proved;
      this.renderJourney();
    }));
    this.cleanupFuncs.push(this.world.visibilityState.subscribe(value => {
      if (value === VisibilityState.VisibleBlurred || value === VisibilityState.NonImmersive) {
        this.host.stopSpeech();
        this.guide?.cancel();
        this.releaseAll(); this.travel({type:'pause',value:true});
      }
    }));
    this.cleanupFuncs.push(this.journey.subscribe(result=>{this.renderJourney();this.caption(result.message);}));
    this.highlight=new GuideHighlight({emitter:this.world.requireSceneObject('emitter'),receiver:this.world.requireSceneObject('receiver')});
    this.guide=new GuideController(this.panel,this.journey,open=>{
      if(open)this.host.stopSpeech();
      this.guideOpen=open;if(open){this.settingsOpen=false;this.releaseAll();this.travel({type:'pause',value:true});}this.renderJourney();
    },action=>this.highlight.show(action),()=>{
      const left=this.input.xr.gamepads.left?.getButtonPressed(InputComponent.Trigger),right=this.input.xr.gamepads.right?.getButtonPressed(InputComponent.Trigger);
      return left&&right?'both':left?'left':right?'right':null;
    });
    this.cleanupFuncs.push(()=>{this.guide.dispose();this.highlight.clear();});
    this.compass = new CompassController(this.panel, this.journey, this.host, () => this.guide.toggle());
    this.cleanupFuncs.push(() => this.compass?.dispose());
    // Domain timers are outside the render loop. Paused and safe-room states
    // freeze the encounter; no game-state allocations occur in update().
    const timer=window.setInterval(()=>{
      const before=this.journey.state;
      if(before.paused||before.departed) return;
      if((before.view==='tour'&&['approaching','frozen'].includes(before.encounter))||before.cooldown>0){
        const result=this.journey.dispatch({type:'tick',seconds:.25});
        if(before.encounter===result.state.encounter)this.caption(this.lastActionMessage);
        else this.lastActionMessage=result.message;
      }
    },250);
    this.cleanupFuncs.push(()=>window.clearInterval(timer));
    this.reset();
  }

  private lastActionMessage='';
  private travel(command:TourCommand|EncounterCommand) {
    const result=this.journey.dispatch(command);this.lastActionMessage=result.message;
    return result;
  }
  private investigate(command:import('../case/case-core.js').Command):void {
    const result=this.journey.investigate(command);this.lastActionMessage=result.message;
    if(result.accepted&&command.type==='reconstruct')this.host.chime('proof');
    if(!result.accepted){this.caption(result.message);if(command.type==='reconstruct')this.host.chime('retry');}
  }
  private finishWelcome():void {
    if(!this.welcomeOpen)return;
    this.host.stopSpeech();
    this.welcomeOpen=false;
    this.renderJourney();
    this.caption('Choose Detective Kai, Mira Vale, or My journey.');
    if(!this.journey.state.paused)this.announce({caption:EXPERIENCE_LINES[this.journey.state.city],speech:EXPERIENCE_LINES[this.journey.state.city]});
  }
  private async hearWelcome():Promise<void> {
    if(this.welcomePlaying)return;
    this.compass?.stopVoice();
    this.welcomePlaying=true;
    this.host.syncMusic(false);
    const label=this.panel.requireElementById('welcome-audio-label');
    label.setProperties({text:'Welcome audio'});
    this.panel.requireElementById('host-caption').setProperties({text:WELCOME});
    try{
      const spoken=await this.host.welcome();
      if(this.welcomeOpen&&!spoken)label.setProperties({text:'Try local audio again'});
      else label.setProperties({text:'Hear the welcome'});
    }finally{
      this.welcomePlaying=false;
      this.host.syncMusic(this.musicActive());
    }
  }
  private musicActive():boolean {
    return !this.journey.state.paused&&!this.guideOpen&&!this.settingsOpen&&!this.welcomePlaying;
  }
  private toggleSound():void {
    this.host.toggleSound(this.musicActive());
    const enabled=this.host.soundEnabled;
    this.panel.requireElementById('welcome-sound-label').setProperties({text:enabled?'Sound on':'Sound off'});
    this.panel.requireElementById('settings-sound-label').setProperties({text:enabled?'Music and effects on':'Music and effects off'});
  }
  private renderJourney():void {
    const state=this.journey.state, lab=state.view==='lab';
    const chapter=this.journey.chapter, profile=chapter.profiles[state.profile], reconstruction=chapter.reconstruction;
    if(!this.session.state.resolved)this.debriefPage=0;
    const next=nextCity(state.city);
    const destination=next?CHAPTERS[next].city:undefined;
    if(state.paused)this.host.stopSpeech();
    this.host.setMood(state.encounter==='approaching'&&state.view==='tour'?'danger':lab||state.view==='stories'||this.guideOpen?'investigate':'travel');
    this.host.syncMusic(this.musicActive());
    this.compass?.sync(this.welcomeOpen, this.settingsOpen || this.guideOpen);
    const showingWelcome=this.welcomeOpen&&!this.settingsOpen&&!this.guideOpen;
    this.panel.requireElementById('welcome-view').setProperties({display:showingWelcome?'flex':'none'});
    this.panel.requireElementById('profile-heading').setProperties({display:showingWelcome?'none':'flex'});
    this.panel.requireElementById('dossier-heading').setProperties({display:showingWelcome?'none':'flex'});
    this.panel.requireElementById('chapter-title').setProperties({display:showingWelcome||lab?'none':'flex'});
    this.panel.requireElementById('tour-view').setProperties({display:state.view==='tour'&&!state.departed&&!this.welcomeOpen&&!this.settingsOpen&&!this.guideOpen?'flex':'none'});
    this.panel.requireElementById('lab-view').setProperties({display:lab&&!this.settingsOpen&&!this.guideOpen?'flex':'none'});
    this.panel.requireElementById('settings-view').setProperties({display:this.settingsOpen?'flex':'none'});
    this.panel.requireElementById('settings-label').setProperties({text:this.settingsOpen?'Close settings':'Settings'});
    this.panel.requireElementById('story-view').setProperties({display:state.view==='stories'&&!this.settingsOpen&&!this.guideOpen?'flex':'none'});
    this.panel.requireElementById('guide-view').setProperties({display:this.guideOpen?'flex':'none'});
    this.panel.requireElementById('departure-view').setProperties({display:state.departed&&!this.settingsOpen&&!this.guideOpen?'flex':'none'});
    this.panel.requireElementById('departure-heading').setProperties({text:destination?`PORTAL READY / ${destination.toUpperCase()}`:'LONDON / PARIS / CAIRO'});
    this.panel.requireElementById('travel-next').setProperties({display:destination?'flex':'none'});
    this.panel.requireElementById('travel-next-label').setProperties({text:destination?`Travel to ${destination}`:'Continue'});
    this.panel.requireElementById('onward-brief').setProperties({text:destination
      ?`Your ${chapter.city} finding is recorded. Travel to ${destination} for the next investigation.`
      :'You completed all three investigations. Review your findings or open the notebook.'});
    this.panel.requireElementById('status').setProperties({display:this.guideOpen||showingWelcome?'none':'flex'});
    const story=chapter.stories[state.stop];
    this.panel.requireElementById('story-title').setProperties({text:story.title});
    this.panel.requireElementById('story-claim').setProperties({text:`Claim to check: ${story.claim}`});
    this.panel.requireElementById('story-fact').setProperties({text:`Source note: ${story.fact}`});
    this.panel.requireElementById('story-source').setProperties({text:`${story.sourceLabel} / checked ${story.verified}. Full reference in the browser field guide.`});
    this.panel.requireElementById('story-progress').setProperties({text:`Source checks ${state.insights.length}/4${state.insights.includes(state.stop)?' / This check is recorded.':''}`});
    this.panel.requireElementById('profile-heading').setProperties({text:`${this.journey.name} / ${lab?'ROOM ZERO':'CITY EXPLORATION'}`});
    this.panel.requireElementById('tour-question').setProperties({text:profile.question});
    this.panel.requireElementById('travel-notebook').setProperties({text:`Discoveries ${state.collected.length}/4 | At ${chapter.stops[state.stop].label}`});
    this.panel.requireElementById('energy-ledger').setProperties({text:`Vita ${state.carried} | Secured ${state.banked}/80 | Credits ${state.credits} | Lumen ${state.charges}`});
    const warning=state.encounter==='approaching'?`DRAINER: ${Math.ceil(state.remaining)}s. Aim at red target and pinch, or escape to Gate.`:
      state.encounter==='frozen'?`FROZEN ${Math.ceil(state.remaining)}s. Move to a safe stop.`:state.encounter==='robbed'?'Encounter ended. Recover missing Vita at Arrival.':'Route secure. Discoveries and secured Vita are protected.';
    this.panel.requireElementById('encounter-status').setProperties({text:warning,color:state.encounter==='approaching'?'#8b2e26':'#205953'});
    this.panel.requireElementById('pause-label').setProperties({text:state.paused?'Resume':'Pause'});
    this.panel.requireElementById('assist-label').setProperties({text:state.assisted?'Relaxed: on':'Relaxed: off'});
    this.panel.requireElementById('chapter-title').setProperties({text:state.departed?(next?'CHAPTER COMPLETE':'JOURNEY COMPLETE'):this.session.state.resolved?'PROOF ESTABLISHED':this.session.state.proved?'CONTRADICTION PROVED':chapter.title});
    this.panel.requireElementById('outcome').setProperties({display:this.session.state.resolved?'flex':'none',text:profile.outcome});
    for(const [index,stopId] of STOP_IDS.entries())this.panel.requireElementById(stopId+'-label').setProperties({text:chapter.routeLabels[index]});
    this.panel.requireElementById('lab-claim').setProperties({text:`Claim: "${reconstruction.claim}" Inspect all three instruments and rebuild the light path.`});
    const brief=roomZeroBrief(state,this.session.state);
    this.panel.requireElementById('lab-heading').setProperties({text:brief.title});
    this.panel.requireElementById('lab-question').setProperties({text:brief.question});
    this.panel.requireElementById('lab-instruments').setProperties({text:brief.instruments});
    this.panel.requireElementById('lab-step').setProperties({text:brief.next});
    this.panel.requireElementById('turn-label').setProperties({text:`Turn ${brief.barrier}`});
    const debrief=roomZeroDebrief(state,this.session.state);
    this.panel.requireElementById('debrief-view').setProperties({display:lab&&debrief.complete?'flex':'none'});
    for(const id of ['lab-claim','lab-instruments','lab-step','time-row','proof-row'])this.panel.requireElementById(id).setProperties({display:debrief.complete?'none':'flex'});
    const pages=[`YOUR AIM\n${debrief.aim}\n\nYOUR FINDING\n${debrief.finding}`,`WHY IT MATTERS\n${debrief.relevance}\n\nSTILL UNKNOWN\n${debrief.unknown}`,`YOUR NEXT STEP\n${debrief.next}\nYour finding and its meaning remain in the notebook.`];
    this.panel.requireElementById('debrief-title').setProperties({text:`${chapter.city.toUpperCase()} / FINDING RECORDED`});
    this.panel.requireElementById('debrief-body').setProperties({text:pages[this.debriefPage]});
    this.panel.requireElementById('debrief-page').setProperties({text:`Next / ${this.debriefPage+1} of 3`});
    if(lab!==this.previousLab){this.previousLab=lab;this.applyPreview(lab?'bench':'overview');}
    for(const [index,key] of ['before','pulse','after'].entries())this.panel.requireElementById(`time-${key}-label`).setProperties({text:reconstruction.times[index]});
    const investigation=this.session.state;
    this.panel.requireElementById('notebook').setProperties({text:`Evidence: ${investigation.observed.length}/3 | Time: ${reconstruction.times[investigation.time]} | ${investigation.resolved?'RESOLVED':investigation.proved?'CONTRADICTION PROVED':'UNTESTED ACCOUNT'}`});
    const paper=state.city==='cairo'?'#f3e0bc':state.city==='paris'?'#f1e5dc':'#f3e5c9';
    this.panel.requireElementById('case-surface').setProperties({backgroundColor:state.departed||this.session.state.resolved?'#d3e5d6':lab&&this.session.state.proved?'#efdaaa':paper});
    this.panel.requireElementById('dossier-city').setProperties({text:chapter.city.toUpperCase()});
    this.panel.requireElementById('evidence-count').setProperties({text:`${lab?investigation.observed.length:state.collected.length}/${lab?3:4}`});
    this.panel.requireElementById('vita-count').setProperties({text:`${state.banked}/80`});
    for(const id of EVIDENCE)this.world.requireSceneObject(id).visible=lab;
    this.beam.visible=lab&&this.session.state.proved;
    this.map.visible=!lab; this.avatar.visible=!lab;
    for(const [city,nodes] of this.cityMaps){
      for(const node of nodes)node.visible=city===state.city;
    }
    if(this.portalShell)this.portalShell.visible=!lab;
    this.portal.visible=!lab&&state.banked===80;
    this.drainer.visible=!lab&&['approaching','frozen'].includes(state.encounter);
    this.stasis.visible=this.drainer.visible&&state.encounter==='frozen';
    if(lab||state.paused||state.departed)this.pulse.visible=false;
    const stop=chapter.stops[state.stop];this.avatarTarget.set(stop.x,.95,stop.z-.65+(state.stop==='gate'?.10:0));
    if(this.welcomeOpen||this.settingsOpen||this.guideOpen||state.paused){
      this.feedback.prime(state,this.session.state,this.journey.epoch);
      this.celebration?.stop();this.eventUntil=0;
      this.panel.requireElementById('event-feedback').setProperties({visibility:'hidden'});
    } else {
      const event=this.feedback.observe(state,this.session.state,this.journey.epoch);
      if(event){if(this.session.state.resolved)this.debriefPage=0;this.announce(event);}
    }
  }

  private announce(event:ExperienceEvent):void {
    if(this.journey.state.paused||this.guideOpen||this.settingsOpen)return;
    this.compass?.stopVoice();this.host.stopSpeech();
    this.panel.requireElementById('event-caption').setProperties({text:event.caption});
    this.panel.requireElementById('event-feedback').setProperties({visibility:'visible'});
    this.eventUntil=performance.now()+Math.max(10000,Math.min(45000,event.caption.length*52));
    if(event.speech===EXPERIENCE_LINES.danger)this.host.chime('warning');
    if(event.celebrate&&!this.reducedEffects){this.celebration?.start(event.celebrate==='complete');this.host.chime('portal');}
    if(this.eventVoice&&event.speech)void this.host.announce(event.speech);
  }

  private applyPreview(mode:PreviewMode):void {
    const xr=this.world.renderer.xr;
    const emulated=Object.prototype.hasOwnProperty.call(navigator,'xr');
    const allowed=!xr.isPresenting||emulated;
    this.panel.requireElementById('preview-controls').setProperties({display:allowed?'flex':'none'});
    this.panel.requireElementById('preview-mode-label').setProperties({text:allowed?`Preview: ${mode}`:'View: headset controlled'});
    if(!allowed)return;
    this.releaseAll();this.previewMode=mode;
    if(xr.isPresenting){
      const frame=PREVIEW_FRAMES[mode];
      this.player.position.set(0,frame.y,frame.z);this.player.rotation.set(frame.pitch,0,0);
    }else{
      this.player.position.set(0,0,0);this.player.rotation.set(0,0,0);
      this.world.camera.position.set(0,mode==='read'?1.52:1.45,mode==='read'?.1:mode==='bench'?.45:.55);
      this.world.camera.lookAt(0,mode==='read'?1.52:mode==='bench'?1.3:1.35,-.65);
    }
  }
  update(delta:number):void {
    this.guide.update(Boolean(this.input.xr.gamepads.left?.getButtonPressed(InputComponent.Trigger)),Boolean(this.input.xr.gamepads.right?.getButtonPressed(InputComponent.Trigger)));
    if(this.journey.state.paused)return;
    this.celebration?.update(delta);
    if(this.eventUntil&&performance.now()>this.eventUntil){this.eventUntil=0;this.panel.requireElementById('event-feedback').setProperties({visibility:'hidden'});}
    this.pulse.visible=this.journey.state.view==='tour'&&performance.now()<this.pulseUntil;
    this.avatar.position.lerp(this.avatarTarget,Math.min(1,delta*5));
    if(this.journey.state.view==='tour'&&this.journey.state.encounter==='approaching'){
      this.drainerMotion?.update(delta,this.journey.state.assisted?.2:1);
      this.drainer.position.set(this.avatar.position.x+.20*Math.min(1,this.journey.state.remaining/(this.journey.state.assisted?60:12)),.95,this.avatar.position.z+.07);
      this.drainer.rotation.y=Math.atan2(this.avatar.position.x-this.drainer.position.x,this.avatar.position.z-this.drainer.position.z);
    }
    this.stasis.position.copy(this.drainer.position);
  }

  private bind(id: string, action: () => unknown): void {
    const element=this.panel.requireElementById(id); element.name=id;
    element.addEventListener('click',action);
    this.cleanupFuncs.push(() => element.removeEventListener('click',action));
  }
  private caption(text: string): void { this.panel.requireElementById('status').setProperties({text:text.replace(/\|/g,' / ').replace('turn the shutter edge-on',`turn the ${roomZeroBrief(this.journey.state,this.session.state).barrier} edge-on`)}); }
  private releaseAll(): void { for (const entity of this.queries.held.entities) this.grabs.forceRelease(entity); }
  private settle(entity: Entity): void {
    const id=entity.getValue(Evidence,'evidenceId') as EvidenceId;
    if (id !== 'shutter' && id !== 'receiver') return;
    const object=this.world.requireSceneObject(id);
    // Keep the prototype on its bench; invalid drops return to a reachable tray.
    const p=object.position;
    if (!Number.isFinite(p.x+p.y+p.z) || Math.abs(p.x)>.47 || p.z < -.94 || p.z > -.34) {
      p.set(id==='shutter' ? -.14 : .18,.91,-.44); object.rotation.set(0,0,0);
    }
    p.y=.91; object.rotation.x=0; object.rotation.z=0;
    const target=id==='shutter' ? 0 : .28;
    if (Math.hypot(p.x-target,p.z+.65)<.055) { p.x=target; p.z=-.65; }
  }
  private pose(id: string): Pose {
    const object=this.world.requireSceneObject(id);
    object.getWorldPosition(this.temp);this.workspace.worldToLocal(this.temp);
    return {x:this.temp.x,z:this.temp.z+.65,yaw:Math.atan2(Math.sin(object.rotation.y),Math.cos(object.rotation.y))};
  }
  private test(): void {
    if (this.queries.held.entities.size) { this.caption('Set the instruments down before testing.'); return; }
    this.investigate({type:'reconstruct',shutter:this.pose('shutter'),receiver:this.pose('receiver')});
  }
  private resetInstruments():void {
    this.releaseAll();
    for (const id of ['shutter','receiver']) {
      const object=this.world.requireSceneObject(id);
      object.position.set(id==='shutter' ? -.14 : .18,.91,-.44); object.rotation.set(0,0,0);
    }
  }
  private reset(profile:ProfileId=this.journey.state.profile): void {
    this.celebration?.stop();this.eventUntil=0;this.debriefPage=0;this.host.stopSpeech();
    this.compass?.reset();
    this.guide?.reset();
    this.drainerMotion?.reset();
    this.resetInstruments();
    this.journalIndex=0;
    const traveller=getTraveller();
    this.journey.reset(profile,traveller.name,traveller.label);
    this.pulseUntil=0;this.pulse.visible=false;
    this.journey.dispatch({type:'assist',value:true});
    this.avatar.position.copy(this.avatarTarget);
    if(this.settingsOpen)this.journey.dispatch({type:'pause',value:true});
    const assignment=this.journey.chapter.profiles[profile];
    this.lastActionMessage=`${this.journey.name}: ${assignment.mission} ${assignment.question}`;
    this.caption(this.lastActionMessage);
  }
  private placeWorkspace(recenter:boolean):void {
    this.releaseAll();
    this.player.head.getWorldPosition(this.headPosition);this.player.head.getWorldDirection(this.headForward).negate();
    const frame=placementFrame(this.headPosition,this.headForward,this.placement);
    if(!frame){this.caption('Look ahead, then try Recenter again.');return;}
    if(recenter){this.workspace.position.set(frame.x,frame.y,frame.z);this.workspace.rotation.set(0,frame.yaw,0);}
    else {
      // Height/distance changes preserve the last anchored heading and location.
      const oldHeight=this.workspace.userData.height??0,oldDistance=this.workspace.userData.distance??0;
      this.workspace.position.y=Math.max(-.35,Math.min(.45,this.workspace.position.y+this.placement.height-oldHeight));
      this.workspace.position.x-=Math.sin(this.workspace.rotation.y)*(this.placement.distance-oldDistance);
      this.workspace.position.z-=Math.cos(this.workspace.rotation.y)*(this.placement.distance-oldDistance);
    }
    this.workspace.userData.height=this.placement.height;this.workspace.userData.distance=this.placement.distance;
    this.workspace.updateMatrixWorld(true);
    this.panel.requireElementById('placement-status').setProperties({text:`Height ${Math.round(this.placement.height*100)} cm / distance ${Math.round(this.placement.distance*100)} cm. Workspace anchored.`});
    this.caption('Workspace positioned. Clear nearby objects before resuming.');
  }
  private saveCaption(text:string):void{this.panel.requireElementById('save-status').setProperties({text});}
  private saveCheckpoint():void {
    this.releaseAll();this.deleteBefore=0;
    try{
      const storage=checkpointStorage();if(!storage)throw new Error();
      const text=this.journey.checkpoint({shutter:this.pose('shutter'),receiver:this.pose('receiver')});
      storage.setItem(CHECKPOINT_KEY,text);this.saveCaption('Saved on this browser/device. Use Load save after reloading.');
    }catch{this.saveCaption('Save unavailable or save limit reached. The previous slot and current journey are preserved.');}
  }
  private loadCheckpoint():void {
    this.compass?.reset();
    this.releaseAll();this.deleteBefore=0;
    try{
      const text=checkpointStorage()?.getItem(CHECKPOINT_KEY);
      if(!text){this.saveCaption('No local save is available on this browser/device.');return;}
      const instruments=this.journey.restore(text);
      if(!instruments){this.saveCaption('This save is incompatible or invalid. The current journey was preserved.');return;}
      this.finishWelcome();
      this.guide.reset();
      for(const id of ['shutter','receiver'] as const){const pose=instruments[id],object=this.world.requireSceneObject(id);object.position.set(pose.x,.91,pose.z-.65);object.rotation.set(0,pose.yaw,0);}
      this.journalIndex=0;this.pulseUntil=0;this.pulse.visible=false;this.avatar.position.copy(this.avatarTarget);
      this.saveCaption(`Restored ${this.journey.name}. Journey paused; close settings and resume.`);
    }catch{this.saveCaption('Could not read browser storage. The current journey was preserved.');}
  }
}
