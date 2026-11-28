import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import https from 'node:https';
import {performance} from 'node:perf_hooks';
const users=JSON.parse(await readFile('output/playwright/readiness-secrets/users.private.json','utf8'));
const owner=users[506],ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
const parts=owner.cookie.split('; ');assert.equal(parts.length,1,'Fixture must use an unchunked local session');
const index=parts[0].indexOf('='),name=parts[0].slice(0,index),original=decodeURIComponent(parts[0].slice(index+1));
assert.ok(original.startsWith('base64-'),'Unexpected fixture cookie encoding');
const session=JSON.parse(Buffer.from(original.slice(7),'base64url').toString());
// Exercise the SDK refresh branch without changing the Auth clock or forging a JWT.
session.expires_at=Math.floor(Date.now()/1000)-1;
const expiredMetadata='base64-'+Buffer.from(JSON.stringify(session)).toString('base64url');
const started=performance.now();
const response=await new Promise((resolve,reject)=>{
 const request=https.get('https://localhost:3443/classic',{ca,headers:{Cookie:name+'='+encodeURIComponent(expiredMetadata)},timeout:15000},r=>{
  let body='';r.on('data',chunk=>body+=chunk);r.on('end',()=>resolve({status:r.statusCode,body,cookies:r.headers['set-cookie']||[]}));
 });request.on('error',reject);request.on('timeout',()=>request.destroy(new Error('Local session refresh timed out')));
});
assert.equal(response.status,200);assert.ok(response.body.includes(owner.gameId),'Refreshed session must still read its owner');
const auth=response.cookies.filter(cookie=>/auth-token/.test(cookie));
const rotated=auth.length>0&&auth.some(cookie=>!cookie.includes(encodeURIComponent(expiredMetadata)));
const secureCookies=auth.length>0&&auth.every(cookie=>/HttpOnly/i.test(cookie)&&/Secure/i.test(cookie)&&/SameSite=Lax/i.test(cookie));
assert.ok(rotated,'The server must replace expired session metadata with a real refreshed session');assert.ok(secureCookies,'Refreshed auth cookies must retain security attributes');
const result={test:'expired local session metadata invokes real local Auth refresh',status:response.status,durationMs:Math.round(performance.now()-started),rotated,secureCookies,pass:true};
await writeFile('output/playwright/readiness/session-refresh.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
