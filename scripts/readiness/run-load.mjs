import { execFileSync, spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import checkServer from './check-server.mjs';
const profile=process.argv[2]||'smoke',vus=process.argv[3]||'1',seconds=process.argv[4]||'60';
if(!['smoke','scale','load','stress','spike','soak'].includes(profile))throw new Error('Unknown profile');
const inspect=JSON.parse(execFileSync('docker',['inspect','rtg-qa-app']).toString())[0];
const networks=Object.keys(inspect.NetworkSettings.Networks);
if(networks.length!==1||networks[0]!=='rtg-readiness-internal')throw new Error('App egress isolation missing');
if(JSON.parse(execFileSync('docker',['network','inspect',networks[0]]))[0].Internal!==true)throw new Error('Network is not internal');
await checkServer();
const root=resolve('output/playwright/readiness');await mkdir(root,{recursive:true});
const manifest=JSON.parse(execFileSync('docker',['exec','rtg-qa-app','cat','/app/.next/server/server-reference-manifest.json']).toString());
const actions={};for(const name of ['getCareerPlayerAction','getCareerWheelPreviewAction','getTransferDisplayBatchAction']){
 const entry=Object.entries(manifest.node).find(([,a])=>a.exportedName===name);if(!entry)throw new Error('Action missing');actions[name]=entry[0];
}
await writeFile(root+'/load-actions.json',JSON.stringify(actions));
const binary=resolve('output/playwright/tools/k6/k6-v2.4.0-windows-amd64/k6.exe');
const env={...process.env,QA_ISOLATED:'confirmed',QA_PROFILE:profile,QA_VUS:vus,QA_SECONDS:seconds,QA_USERS:resolve('output/playwright/readiness-secrets/users.private.json'),QA_ACTIONS:root+'/load-actions.json',QA_SUMMARY:root+`/${profile}-${vus}.json`,K6_NO_USAGE_REPORT:'true'};
const child=spawn(binary,['run','--quiet','scripts/readiness/load.k6.js'],{env,stdio:'inherit'});
const resources=[];let stopReason=null;
const timer=setInterval(()=>{try{
 const stats=execFileSync('docker',['stats','--no-stream','--format','{{json .}}','rtg-qa-app','supabase_db_readiness-stack','supabase_auth_readiness-stack','rtg-qa-redis'],{timeout:5000}).toString().trim().split('\n').map(JSON.parse);
 resources.push({at:Date.now(),stats});
 if(stats.some(s=>s.Name==='rtg-qa-app'&&Number.parseFloat(s.MemPerc)>90)){stopReason='Application exceeded 90% of its 1GiB memory budget';child.kill();}
}catch{stopReason='Resource observer unavailable';child.kill();}},5000);
child.on('error',error=>{stopReason=error.message;clearInterval(timer);process.exitCode=1;});
child.on('exit',async code=>{clearInterval(timer);await writeFile(root+`/${profile}-${vus}-resources.json`,JSON.stringify({profile,code,stopReason,resources},null,2));process.exitCode=stopReason?1:(code??1);});
