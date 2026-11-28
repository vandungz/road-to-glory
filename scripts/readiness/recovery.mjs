import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import https from 'node:https';
import {performance} from 'node:perf_hooks';
import {randomInt} from 'node:crypto';
import {createInitialState} from '../../features/quick-mode/lib/quick-initial-state.ts';
const manifest=JSON.parse(execFileSync('docker',['exec','rtg-qa-app','cat','/app/.next/server/server-reference-manifest.json']));
const action=Object.entries(manifest.node).find(([,v])=>v.exportedName==='prepareQuickWheelAction')?.[0];assert.ok(action);
const ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
const subnet=randomInt(200,255),host=randomInt(1,126)*2;
const healthyIp=`198.18.${subnet}.${host}`,limitedIp=`198.18.${subnet}.${host+1}`;
function probe(ip=healthyIp){return new Promise((resolve,reject)=>{
 const start=performance.now();const r=https.request('https://localhost:3443/quick/play',{ca,method:'POST',headers:{Origin:'https://localhost:3443','Next-Action':action,'Content-Type':'text/plain;charset=UTF-8','x-real-ip':ip},timeout:30000},response=>{
  let text='';response.on('data',c=>text+=c);response.on('end',()=>resolve({status:response.statusCode,ms:Math.round(performance.now()-start),failed:/(?:^|\n)[\da-f]+:E\{/.test(text),bytes:text.length}));
 });r.on('error',reject);r.on('timeout',()=>r.destroy(new Error('Recovery probe exceeded 30s')));r.end(JSON.stringify([createInitialState()]));
});}
const results=[];
try{
 const before=await probe();assert.equal(before.status,200);assert.equal(before.failed,false);results.push({phase:'healthy',...before});
 let denied=0,allowed=0;
 for(let i=0;i<32;i++){const r=await probe(limitedIp);if(r.failed||r.status>=400)denied++;else allowed++;}
 assert.equal(allowed,30);assert.equal(denied,2);results.push({phase:'real Redis rate-limit boundary',allowed,denied});
 execFileSync('docker',['stop','rtg-qa-redis-http'],{stdio:'ignore'});
 const outage=await probe();assert.ok(outage.failed||outage.status>=400,'Limiter must fail closed');results.push({phase:'limiter unavailable',...outage});
}finally{
 execFileSync('docker',['start','rtg-qa-redis-http'],{stdio:'ignore'});
 let after;
 for(let attempt=0;attempt<10;attempt++){
  await new Promise(resolve=>setTimeout(resolve,500));after=await probe();if(after.status===200&&!after.failed)break;
 }
 results.push({phase:'restored',...after});await writeFile('output/playwright/readiness/recovery.json',JSON.stringify(results,null,2));
 assert.equal(after.status,200);assert.equal(after.failed,false);console.log(JSON.stringify(results));
}
