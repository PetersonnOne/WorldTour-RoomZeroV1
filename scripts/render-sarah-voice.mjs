// Production-time speech generation. Only --generate permits paid requests.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { COMPASS_LINES, HOST_WELCOME } from '../src/application/compass-hints.ts';
import { guideStatements } from '../src/case/guide-content.ts';
import { newTour } from '../src/case/tour-core.ts';
import { initialState } from '../src/case/case-core.ts';
import {EXPERIENCE_LINES, LAB_LINES, DEBRIEF_LINES} from '../src/case/room-zero-content.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const modelId = 'elevenlabs/eleven-v4';
const demo=process.argv.includes('--demo');
const voice = demo?'brian':'sarah';
const output = resolve(root, demo?'../Submission Video Workspace/audio/brian':'public/audio/sarah');
const records = resolve(root, demo?'../Submission Video Workspace/work/voice-brian':'artifacts/sarah-voice');
const digest = value => createHash('sha256').update(value).digest('hex');
const lines = new Map();
for (const [id, text] of Object.entries(COMPASS_LINES)) lines.set(text, {id: `compass-${id}`, text, direction: ['welcome','proof','portal','complete'].includes(id) ? '[excited] ' : ''});
lines.set(HOST_WELCOME, {id: 'host-welcome', text: HOST_WELCOME, direction: ''});
for(const [group,values] of Object.entries({event:EXPERIENCE_LINES,briefing:LAB_LINES,debrief:DEBRIEF_LINES}))for(const [id,text] of Object.entries(values))if(!lines.has(text))lines.set(text,{id:group+'-'+id,text,direction:group==='event'&&['frozen','portal','complete'].includes(id)?'[excited] ':''});
for (const city of ['london','paris','cairo']) {
  for (const profile of ['detective','writer','tourist']) {
    for (const stop of ['arrival','market','quay','gate']) {
      for (const collected of [[], ['arrival','market','quay','gate']]) {
        for (const view of ['tour','lab']) {
          for (const progress of [{}, {proved: true}, {proved: true, resolved: true}]) {
            const tour = {...newTour(profile, undefined, city), stop, collected, view};
            for (const statement of guideStatements(tour, {...initialState(), ...progress})) {
              if (!lines.has(statement.text)) lines.set(statement.text, {id: `guide-${digest(statement.text).slice(0,24)}`, text: statement.text, direction: ''});
            }
          }
        }
      }
    }
  }
}
async function main() {
  if(demo){
    lines.clear();
    const text=await readFile(resolve(root,'../Submission Video Workspace/02_BRIAN_NARRATION.txt'),'utf8');
    const paragraphs=text.trim().split(/\r?\n\s*\r?\n/).map(value=>value.trim());
    if(paragraphs.length!==11)throw Error('Review the eleven narration beats before generation.');
    paragraphs.forEach((text,index)=>lines.set(text,{id:'brian-'+String(index+1).padStart(2,'0'),text,direction:''}));
  }
  if (process.argv.includes('--plan')) {
    const planned = Object.fromEntries([...lines.values()].map(line => [line.text, line.id + '.mp3']));
    if(demo){await mkdir(records,{recursive:true});await writeFile(resolve(records,'plan.json'),JSON.stringify(planned,null,2));}
    else await writeFile(resolve(root, 'src/audio/sarah-recordings.ts'), '// Planned speech catalogue. Packaging must verify every recording exists.\nexport const SARAH_RECORDINGS: Readonly<Record<string, string>> = ' + JSON.stringify(planned, null, 2) + ';\n');
    console.log(`Prepared ${lines.size} speech asset references without API calls.`);
    return;
  }
  const catalogueResponse = await fetch('https://openrouter.ai/api/v1/models?output_modalities=speech', {signal: AbortSignal.timeout(30000)});
  if (!catalogueResponse.ok) throw new Error(`Model catalogue HTTP ${catalogueResponse.status}`);
  const catalogue = await catalogueResponse.json();
  const model = catalogue.data.find(entry => entry.id === modelId);
  if (!model) throw new Error('Eleven v4 is absent from the current catalogue.');
  const voices = model.supported_voices;
  const voiceFound = Array.isArray(voices) && voices.some(entry => (typeof entry === 'string' ? entry : entry.id ?? entry.name)?.toLowerCase() === voice);
  const characters = [...lines.values()].reduce((total, line) => total + [...line.direction + line.text].length, 0);
  console.log(JSON.stringify({model: model.id, supportedVoices: voices, pricing: model.pricing, clips: lines.size, characters}));
  if (!process.argv.includes('--generate')) return;
  if (!voiceFound) throw new Error('The catalogue does not confirm the requested '+voice+' voice.');
  try { process.loadEnvFile(resolve(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) throw new Error('The project OpenRouter key is not configured.');
  await mkdir(output, {recursive: true});
  await mkdir(records, {recursive: true});
  const ledgerPath = resolve(records, 'ledger.json');
  const ledger = JSON.parse(await readFile(ledgerPath, 'utf8').catch(error => { if (error.code === 'ENOENT') return '[]'; throw error; }));
  const selected = process.argv.includes('--pilot') ? [demo?[...lines.values()][0]:lines.get(COMPASS_LINES.welcome)] : [...lines.values()];
  const completed = new Map();

  // Sequential requests keep the ledger durable and the spend bounded. A failure
  // stops the run. Rerunning reuses validated clips instead of regenerating them.
  for (const line of selected) {
    const payload = {model: modelId, voice, input: line.direction + line.text, response_format: 'mp3'};
    const requestHash = digest(JSON.stringify(payload));
    const file = resolve(output, line.id + '.mp3');
    const receipt = ledger.findLast(entry => entry.requestHash === requestHash && entry.status === 'complete');
    if (receipt) {
      const bytes = await readFile(file).catch(() => null);
      if (bytes && digest(bytes) === receipt.sha256) { completed.set(line.text, line.id + '.mp3'); console.log('Reused ' + line.id); continue; }
    }
    if (ledger.filter(entry => entry.requestHash === requestHash).length >= 2) throw new Error('Two attempts already recorded for ' + line.id + '. Review the ledger before more generation.');
    const entry = {id: line.id, model: modelId, voice, text: line.text, direction: line.direction, requestHash, status: 'pending', started: new Date().toISOString()};
    ledger.push(entry);
    await writeFile(ledgerPath, JSON.stringify(ledger, null, 2));
    try {
      const response = await fetch('https://openrouter.ai/api/v1/audio/speech', {
        method: 'POST', headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json'},
        body: JSON.stringify(payload), signal: AbortSignal.timeout(180000),
      });
      entry.httpStatus = response.status;
      entry.generationId = response.headers.get('x-generation-id');
      if (!response.ok) throw new Error(`Speech request HTTP ${response.status} for ${line.id}`);
      if (!response.headers.get('content-type')?.includes('audio/')) throw new Error('Speech response is not audio for ' + line.id);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 1000 || bytes.length > 4 * 1024 * 1024) throw new Error('Unexpected clip size for ' + line.id);
      const temporary = resolve(records, line.id + '.mp3');
      await writeFile(temporary, bytes);
      const probe = spawnSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',temporary], {encoding:'utf8', windowsHide:true});
      const duration = Number(probe.stdout?.trim());
      if (probe.status !== 0 || !Number.isFinite(duration) || duration < 1 || duration > 45) throw new Error('Invalid speech duration for ' + line.id);
      const decode = spawnSync('ffmpeg', ['-v','error','-i',temporary,'-f','null','-'], {encoding:'utf8', windowsHide:true});
      if (decode.status !== 0) throw new Error('Speech decoding failed for ' + line.id);
      await rename(temporary, file);
      Object.assign(entry, {status: 'complete', bytes: bytes.length, duration, sha256: digest(bytes), finished: new Date().toISOString()});
      completed.set(line.text, line.id + '.mp3');
      console.log(`Generated ${line.id}, ${duration.toFixed(2)} seconds`);
    } catch (error) {
      entry.status = 'failed';
      entry.failure = error.name === 'TimeoutError' ? 'timeout' : 'request-or-validation-failure';
      await writeFile(ledgerPath, JSON.stringify(ledger, null, 2));
      throw new Error(`Stopped at ${line.id}. HTTP ${entry.httpStatus ?? 'unavailable'}, ${entry.failure}. Existing clips are preserved.`);
    }
    await writeFile(ledgerPath, JSON.stringify(ledger, null, 2));
  }
  if (!process.argv.includes('--pilot')) {
    const manifest = '// Generated local speech catalogue. Reproduce with scripts/render-sarah-voice.mjs.\nexport const SARAH_RECORDINGS: Readonly<Record<string, string>> = ' + JSON.stringify(Object.fromEntries(completed), null, 2) + ';\n';
    if(demo)await writeFile(resolve(output,'manifest.json'),JSON.stringify(Object.fromEntries(completed),null,2));
    else await writeFile(resolve(root, 'src/audio/sarah-recordings.ts'), manifest);
    await writeFile(resolve(records, 'summary.json'), JSON.stringify({model: modelId, voice, clips: completed.size, characters, completed: new Date().toISOString(), scope: 'Generated and decoded audio. Human listening review remains separate.'}, null, 2));
    console.log(`Ready to integrate ${completed.size} ${voice} recordings.`);
  }
}
await main();
