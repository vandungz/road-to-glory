import https from 'node:https';
import { readFile } from 'node:fs/promises';
export default async function checkServer(){
 const ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
 const start=Date.now();
 while(Date.now()-start<30000){
  const ready=await new Promise(resolve=>{
   const request=https.get('https://localhost:3443/__qa/metrics',{ca,timeout:1500},response=>{let text='';response.on('data',chunk=>text+=chunk);response.on('end',()=>{try{resolve(JSON.parse(text).fixture==='rtg-readiness');}catch{resolve(false);}});});
   request.on('error',()=>resolve(false));request.on('timeout',()=>request.destroy());
  });
  if(ready)return;
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw new Error('Isolated production build did not become ready');
}
