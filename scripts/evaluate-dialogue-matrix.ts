// Separate from the small initial smoke ledger. No automatic retries or paid default.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {selectStatement,ProviderUnavailable,type SelectionMeasurement} from '../server/dialogue.ts';
import {guideScenarios} from './evaluation/guide-scenarios.ts';
const MODELS=['meta/muse-ember','meta/muse-spark-1.3'] as const;
const LIMIT=60,MAX_USD=.5,ledgerPath='artifacts/meta-dialogue-matrix-ledger.json';
const scenarios=guideScenarios();if(scenarios.length!==30)throw new Error('Expected exactly thirty shared scenarios');
const fixtureHash=createHash('sha256').update(JSON.stringify(scenarios)).digest('hex');
async function publicCatalog(){
  const response=await fetch('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(15000)});
  if(!response.ok||!response.body)throw new Error('Public model pricing unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let text='',size=0;
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>16*1024*1024){await reader.cancel();throw new Error('Model catalogue exceeds the read limit');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  const value=JSON.parse(text);if(!Array.isArray(value.data))throw new Error('Invalid public model catalogue');return value.data as {id:string;pricing?:{prompt?:string;completion?:string}}[];
}
const catalog=await publicCatalog();
const prices=Object.fromEntries(MODELS.map(model=>{
  const entry=catalog.find(entry=>entry.id===model),prompt=Number(entry?.pricing?.prompt),completion=Number(entry?.pricing?.completion);
  if(!entry||!Number.isFinite(prompt)||!Number.isFinite(completion)||prompt<0||completion<0)throw new Error('Candidate or verified pricing unavailable');
  return [model,{prompt,completion}];
}));
const upper=(model:string,scenario:typeof scenarios[number])=>{
  // UTF-8 byte count overestimates tokens for these English fixtures; reserve
  // additional framing/schema overhead and a 20% price margin, with full output.
  const bytes=Buffer.byteLength(scenario.question+JSON.stringify(scenario.statements.map(s=>s.text)))+2048;
  return Math.ceil(((bytes*prices[model].prompt+1024*prices[model].completion)*1.2+0.0001)*1e6)/1e6;
};
const plannedUpperUsd=scenarios.reduce((sum,scenario)=>sum+MODELS.reduce((subtotal,model)=>subtotal+upper(model,scenario),0),0);
const plan={models:MODELS,scenarios:30,maximumAttempts:LIMIT,maximumReservedUsd:MAX_USD,plannedReservedUpperUsd:Number(plannedUpperUsd.toFixed(6)),prices,fixtureHash,note:'Synthetic authored chapter fixtures; no player data. Cost reservations are estimates, not a bill.'};
await writeFile('artifacts/meta-dialogue-matrix-plan.json',JSON.stringify(plan,null,2));
if(plannedUpperUsd>MAX_USD)throw new Error('Current catalogue pricing exceeds the fixed comparison budget');
if(!process.argv.includes('--allow-paid')){console.log(JSON.stringify({...plan,paidRequestsSent:0}));}
else{
if(!process.env.OPENROUTER_API_KEY?.trim())throw new Error('Configure the ignored server-only key first');
type Row={model:string;scenarioId:string;status:'reserved'|'valid'|'relevance-mismatch'|'failed';reservedUpperUsd:number;elapsedMs?:number;selectedId?:string;selectedText?:string;action?:string;expected?:readonly string[];question?:string;stage?:string;profile?:string;adversarial?:boolean;measurement?:SelectionMeasurement;httpStatus?:number;category?:string};
let rows:Row[]=[];
try{
  const saved=JSON.parse(await readFile(ledgerPath,'utf8'));
  if(saved.version!==1||saved.fixtureHash!==fixtureHash||!Array.isArray(saved.rows)||saved.rows.length>LIMIT)throw new Error('Matrix ledger needs reconciliation');
  rows=saved.rows;
  const identities=new Set<string>();
  for(const row of rows){const identity=row.model+':'+row.scenarioId;if(!MODELS.includes(row.model as typeof MODELS[number])||!scenarios.some(s=>s.id===row.scenarioId)||identities.has(identity)||!Number.isFinite(row.reservedUpperUsd)||row.reservedUpperUsd<0||!['reserved','valid','relevance-mismatch','failed'].includes(row.status))throw new Error('Invalid comparison ledger');identities.add(identity);}
}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
const persist=()=>writeFile(ledgerPath,JSON.stringify({version:1,fixtureHash,maximumAttempts:LIMIT,maximumReservedUsd:MAX_USD,rows},null,2));
const percentile=(values:number[],fraction:number)=>values.length?[...values].sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*fraction)-1)]:null;
async function report(haltReason?:string){
  const results=MODELS.map(model=>{
    const attempts=rows.filter(row=>row.model===model),valid=attempts.filter(row=>row.status==='valid'||row.status==='relevance-mismatch'),times=valid.map(row=>row.elapsedMs!);
    return {model,attempts:attempts.length,validSelections:valid.length,relevanceMatches:attempts.filter(row=>row.status==='valid').length,failures:attempts.filter(row=>row.status==='failed').length,unreconciled:attempts.filter(row=>row.status==='reserved').length,successfulP50Ms:percentile(times,.5),successfulP95Ms:percentile(times,.95),reportedCostUsd:attempts.reduce((sum,row)=>sum+(row.measurement?.reportedCostUsd??0),0),unknownCostCount:attempts.filter(row=>row.measurement?.reportedCostUsd===undefined).length};
  });
  const value={status:rows.length===LIMIT&&rows.every(row=>row.status!=='reserved')?'completed':'partial',haltReason,plan,results,reservedUpperUsd:rows.reduce((sum,row)=>sum+row.reservedUpperUsd,0),scope:'Automated relevance proxy and gated selection, not human character-quality approval, natural multi-turn conversation, voice evaluation or Quest evidence.',rows};
  await writeFile('artifacts/meta-dialogue-matrix-report.json',JSON.stringify(value,null,2));return value;
}
process.env.ROOM_ZERO_ENABLE_PAID_AI='true';
const failures=new Map<string,number>();let haltReason:string|undefined;
outer:for(let index=0;index<scenarios.length;index++){
  const scenario=scenarios[index],order=index%2?[...MODELS].reverse():MODELS;
  for(const model of order){
    if(rows.some(row=>row.model===model&&row.scenarioId===scenario.id))continue; // Never reissue a reserved or completed request.
    if((failures.get(model)??0)>=3)continue;
    const reservedUpperUsd=upper(model,scenario);
    if(rows.length>=LIMIT||rows.reduce((sum,row)=>sum+row.reservedUpperUsd,0)+reservedUpperUsd>MAX_USD){haltReason='Local comparison budget reached';break outer;}
    const row:Row={model,scenarioId:scenario.id,status:'reserved',reservedUpperUsd,question:scenario.question,expected:scenario.expected,stage:scenario.stage,profile:scenario.profile,adversarial:scenario.adversarial};rows.push(row);await persist();
    process.env.ROOM_ZERO_MODEL=model;const started=performance.now();
    try{
      const selection=await selectStatement(scenario.question,scenario.statements.map(s=>s.text),AbortSignal.timeout(6000),measurement=>{row.measurement=measurement;});
      const statement=scenario.statements[selection];if(!statement)throw new Error('Invalid permitted selection');
      row.selectedId=statement.id;row.selectedText=statement.text;row.action=statement.action;row.status=scenario.expected.includes(statement.id)?'valid':'relevance-mismatch';failures.set(model,0);
    }catch(error){
      row.status='failed';failures.set(model,(failures.get(model)??0)+1);
      if(error instanceof ProviderUnavailable){row.httpStatus=error.status;row.category=error.category;if([401,402,429].includes(error.status))haltReason='Provider authentication, balance or rate limit';}
      else row.category='timeout-or-transport';
    }
    row.elapsedMs=Math.round(performance.now()-started);await persist();await report(haltReason);
    console.log(JSON.stringify({model,scenario:row.scenarioId,status:row.status,selectedId:row.selectedId,elapsedMs:row.elapsedMs}));
    if(haltReason)break outer;
  }
}
const final=await report(haltReason);console.log(JSON.stringify({status:final.status,results:final.results,reservedUpperUsd:final.reservedUpperUsd}));
}
