import { AssetType, defineAssets } from '@iwsdk/core';
import { makeBench, makeBeam, makeEmitter, makeReceiver, makeShutter } from './scene-assets/bench.scene-asset.js';
import { makeTourMap, makeAvatar, makeDrainerProxy, makeStasis, makePortalLight } from './scene-assets/tour.scene-asset.js';
import { makeParisTabletop } from './scene-assets/paris-tabletop.scene-asset.js';
import { makeCairoTabletop } from './scene-assets/cairo-tabletop.scene-asset.js';
import { makeExhibition } from './scene-assets/exhibition.scene-asset.js';
import {makeCelebration} from './scene-assets/celebration.scene-asset.js';
export default defineAssets({
  bench: makeBench(), beam: makeBeam(), emitter: makeEmitter(), receiver: makeReceiver(), shutter: makeShutter(),
  'tour-map':makeTourMap(),avatar:makeAvatar(),stasis:makeStasis(),'portal-light':makePortalLight(),
  'paris-tabletop': makeParisTabletop(),
  'cairo-tabletop': makeCairoTabletop(),
  'exhibition-surround': makeExhibition(),
  'tabletop-confetti':makeCelebration(),
  'drainer-hit-proxy':makeDrainerProxy(),
  'case-panel': { url: `${import.meta.env.BASE_URL}ui/case.uikitml`, type: AssetType.UIKitML },
  'london-tower-bridge': {url:`${import.meta.env.BASE_URL}gltf/london-tower-bridge.glb`,type:AssetType.GLTF},
  'drainer-robot': {url:`${import.meta.env.BASE_URL}gltf/drainer-robot.glb`,type:AssetType.GLTF},
  'portal-terminal': {url:`${import.meta.env.BASE_URL}gltf/portal-terminal.glb`,type:AssetType.GLTF},
});
