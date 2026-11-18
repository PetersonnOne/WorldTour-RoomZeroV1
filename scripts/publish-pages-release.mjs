// Publish only the verified static archive using the owner's existing Git login.
// Default invocation is read-only. --publish uploads and dispatches Pages.
import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const owner = 'PetersonnOne', repository = 'world-tour-room-zero';
const resource = `/repos/${owner}/${repository}`;
const folder = resolve(root, 'artifacts/final-release');
const credential = spawnSync('git', ['-c','credential.interactive=never','credential','fill'], {
  input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', windowsHide: true, timeout: 15000,
  env: {...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never'},
});
const fields = Object.fromEntries((credential.stdout ?? '').trim().split(/\r?\n/).filter(line => line.includes('=')).map(line => {
  const separator = line.indexOf('=');
  return [line.slice(0,separator), line.slice(separator+1)];
}));
const token = fields.password?.trim();

async function api(path, method = 'GET', body) {
  if (credential.status !== 0 || !token) throw new Error('Existing GitHub Git credentials are unavailable.');
  const response = await fetch('https://api.github.com' + path, {
    method,
    headers: {Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.object+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2026-03-10'},
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(180000),
  }).catch(() => { throw new Error(`GitHub network request failed for ${method} ${path}`); });
  const data = response.status === 204 ? null : await response.json();
  return {status: response.status, ok: response.ok, data, scopes: response.headers.get('x-oauth-scopes') ?? ''};
}

async function upsert(path, bytes, message) {
  const location = resource + '/contents/' + path;
  const current = await api(location + '?ref=main');
  if (!current.ok && current.status !== 404) throw new Error(`GitHub metadata HTTP ${current.status} for ${path}`);
  const sha = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (current.data?.sha === sha) return {path, sha, reused: true};
  const result = await api(location, 'PUT', {
    message, branch: 'main', content: bytes.toString('base64'),
    ...(current.ok ? {sha: current.data.sha} : {}),
  });
  if (!result.ok || result.data?.content?.sha !== sha) throw new Error(`GitHub upload HTTP ${result.status} for ${path}`);
  console.log('Published ' + path);
  return {path, sha, commit: result.data.commit.sha, url: result.data.content.html_url};
}

async function main() {
  const user = await api('/user');
  if (!user.ok || user.data.login?.toLowerCase() !== owner.toLowerCase()) throw new Error('The authenticated account does not match the project owner.');
  console.log(JSON.stringify({authenticatedOwner: owner, workflowScope: user.scopes.split(',').map(value => value.trim()).includes('workflow')}));
  if (process.argv.includes('--dispatch-staged')) {
    const checkout=resolve(root,'../.tool-cache/pages-release');
    const local=spawnSync('git',['rev-parse','HEAD'],{cwd:checkout,encoding:'utf8',windowsHide:true});
    const head=await api(resource+'/git/ref/heads/main');
    if(local.status!==0||!head.ok||head.data.object.sha!==local.stdout.trim())throw Error('Hosting checkout differs from remote main');
    const checksum=(await readFile(resolve(checkout,'room-zero-release.sha256'),'utf8')).split(/\s+/)[0];
    const archive=await readFile(resolve(checkout,'room-zero-release.zip'));
    if(createHash('sha256').update(archive).digest('hex')!==checksum)throw Error('Local staged release checksum differs');
    const remote=await api(resource+'/contents/room-zero-release.zip?ref=main');
    const blob=createHash('sha1').update('blob '+archive.length+'\0').update(archive).digest('hex');
    if(!remote.ok||remote.data.sha!==blob)throw Error('The published Git blob differs from the verified archive');
    const receipt={headSha:head.data.object.sha,zipSha256:checksum,expectedSite:`https://${owner.toLowerCase()}.github.io/${repository}/`};
    await mkdir(folder,{recursive:true});
    await writeFile(resolve(folder,'publication.json'),JSON.stringify(receipt,null,2));
    const result=await api(resource+'/actions/workflows/pages.yml/dispatches','POST',{ref:'main'});
    if(result.status!==204&&result.status!==200)throw Error('Pages dispatch HTTP '+result.status);
    console.log(JSON.stringify({...receipt,dispatched:true}));
    return;
  }
  if (process.argv.includes('--status')) {
    const receipt = JSON.parse(await readFile(resolve(folder,'publication.json'),'utf8'));
    const result = await api(resource + '/actions/workflows/pages.yml/runs?event=workflow_dispatch&per_page=5');
    if (!result.ok) throw new Error('Cannot read deployment status, HTTP ' + result.status);
    const run = result.data.workflow_runs.find(item => item.head_sha === receipt.headSha);
    console.log(JSON.stringify(run ? {id:run.id,status:run.status,conclusion:run.conclusion,url:run.html_url} : {status:'not-yet-listed'}));
    if (run?.conclusion === 'failure') {
      const jobs = await api(resource + `/actions/runs/${run.id}/jobs`);
      console.log(JSON.stringify(jobs.data.jobs.map(job => ({name:job.name,conclusion:job.conclusion,steps:job.steps.map(step => ({name:step.name,conclusion:step.conclusion}))}))));
    }
    return;
  }
  if (!process.argv.includes('--publish')) return;
  const bytes = await readFile(resolve(folder,'room-zero-release.zip'));
  if (bytes.length > 95*1024*1024 || bytes[0] !== 80 || bytes[1] !== 75) throw new Error('Expected a bounded static ZIP release.');
  const zipSha256 = createHash('sha256').update(bytes).digest('hex');
  const files = [];
  files.push(await upsert('room-zero-release.zip', bytes, 'Publish verified Travel Dossier and Sarah voice release'));
  files.push(await upsert('room-zero-release.sha256', Buffer.from(zipSha256 + '  room-zero-release.zip\n'), 'Record static release checksum'));
  files.push(await upsert('.github/workflows/pages.yml', await readFile(resolve(root,'release/pages-bundle.yml')), 'Verify the release checksum before Pages deployment'));
  const head = await api(resource + '/git/ref/heads/main');
  if (!head.ok) throw new Error('Cannot observe release commit.');
  const receipt = {repository:`https://github.com/${owner}/${repository}`,headSha:head.data.object.sha,zipSha256,files,expectedSite:`https://${owner.toLowerCase()}.github.io/${repository}/`,created:new Date().toISOString()};
  await mkdir(folder,{recursive:true});
  await writeFile(resolve(folder,'publication.json'),JSON.stringify(receipt,null,2));
  const dispatched = await api(resource + '/actions/workflows/pages.yml/dispatches','POST',{ref:'main'});
  if (dispatched.status !== 204) throw new Error('Pages dispatch HTTP ' + dispatched.status);
  console.log(JSON.stringify({dispatched:true,headSha:receipt.headSha,expectedSite:receipt.expectedSite}));
}

await main().catch(error => { console.error(error.message); process.exitCode = 1; });
