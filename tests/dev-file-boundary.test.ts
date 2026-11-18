import test from 'node:test';
import assert from 'node:assert/strict';
import {isPrivateDevRequest} from '../server/dev-file-boundary.ts';
test('preview denies private files through direct, raw-filesystem, encoded and Windows path aliases',()=>{
  for(const url of ['/artifacts/result.json','/output/meshy/meta.json','/.iwsdk/local-api.json','/.env','/.env.local?raw','/.env::$DATA','/.iwsdk::$INDEX_ALLOCATION/local-api.json','/%2eenv%3Fraw','/@fs/D:/Project/room-zero/OUTPUT/model.glb','/%2e%69wsdk/config.json','/%252eenv.local','/.iwsdk.%20/local-api.json','/folder\\artifacts\\capture.png','/.git/config','/.codex/config.toml','/.npmrc','/localhost.key','/%ZZ'])assert.equal(isPrivateDevRequest(url),true,url);
  for(const url of ['/','/src/index.ts','/gltf/drainer-robot.glb','/ui/case.uikitml','/node_modules/.vite/deps/chunk.js','/@id/__x00__/virtual:iwsdk-project','/@iwsdk/commands','/readme-output.txt'])assert.equal(isPrivateDevRequest(url),false,url);
});
