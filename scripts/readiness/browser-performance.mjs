import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import checkServer from './check-server.mjs';
await checkServer();
const fixtures=JSON.parse(await readFile('output/playwright/readiness-secrets/users.private.json','utf8'));
const owner=fixtures[0],results=[];
const routes=[{path:'/',signedIn:false},{path:'/en',signedIn:false},{path:'/',signedIn:true},{path:'/login',signedIn:false},{path:'/quick',signedIn:false},{path:'/classic',signedIn:true},{path:'/classic/'+owner.gameId,signedIn:true},{path:'/settings',signedIn:true}];
// Playwright routing disables HTTP cache. A deny proxy preserves real cold/warm measurements.
const denyProxy=createServer((request,response)=>response.writeHead(403).end());
denyProxy.on('connect',(request,socket)=>socket.destroy());
await new Promise(resolve=>denyProxy.listen(0,'127.0.0.1',resolve));
const address=denyProxy.address();if(!address||typeof address==='string')throw new Error('Local deny proxy unavailable');
let browser;
try{
 browser=await chromium.launch({proxy:{server:'http://127.0.0.1:'+address.port,bypass:'localhost,127.0.0.1'}});
 for(const scenario of ['desktop','constrained']){
  for(const {path:route,signedIn} of routes){
   const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:1000}});
   context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(30000);
   if(signedIn){
    await context.addCookies(owner.cookie.split('; ').map(part=>{const i=part.indexOf('=');return{name:part.slice(0,i),value:decodeURIComponent(part.slice(i+1)),url:'https://localhost:3443',httpOnly:true,secure:true,sameSite:'Lax'};}));
   }
   const page=await context.newPage();const cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:false});
   if(scenario==='constrained'){
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:500000,uploadThroughput:125000});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   }
   await page.addInitScript(()=>{
    for(const id of ['quickSetup','quickPlay'])localStorage.setItem('football-life:guide:'+id+':v1','seen');
    const metrics={lcp:0,cls:0,longTaskMs:0};window.__qaPerf=metrics;
    for(const type of ['largest-contentful-paint','layout-shift','longtask'])new PerformanceObserver(list=>{for(const e of list.getEntries()){
     if(type==='largest-contentful-paint')metrics.lcp=e.startTime;
     if(type==='layout-shift'&&!e.hadRecentInput)metrics.cls+=e.value;
     if(type==='longtask')metrics.longTaskMs+=e.duration;
    }}).observe({type,buffered:true});
   });
   for(const cache of ['cold','warm']){
    console.log(JSON.stringify({phase:'navigation',scenario,audience:signedIn?'signed-in':'guest',route:route.includes(owner.gameId)?'/classic/[owned-game]':route,cache}));
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const response=await page.goto('https://localhost:3443'+route);
    await page.locator('h1').first().waitFor();await page.locator('.football-landing-startup').waitFor({state:'hidden'});
    // Fixed observation window, not a readiness wait: include late paints and shifts after the splash.
    await page.waitForTimeout(1500);
    const metrics=await page.evaluate(()=>{
     const n=performance.getEntriesByType('navigation')[0];
     const resources=performance.getEntriesByType('resource');
     return{...window.__qaPerf,ttfb:n.responseStart-n.requestStart,domContentLoaded:n.domContentLoadedEventEnd,load:n.loadEventEnd,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,transferBytes:resources.reduce((sum,r)=>sum+r.transferSize,0),cachedResources:resources.filter(r=>r.transferSize===0&&r.decodedBodySize>0).length};
    });
    results.push({scenario,audience:signedIn?'signed-in':'guest',route:route.includes(owner.gameId)?'/classic/[owned-game]':route,cache,status:response.status(),errors:[...errors],...metrics});
   }
   if(route==='/quick'){
    await page.getByLabel('Tên cầu thủ',{exact:true}).fill('Interaction Fixture');
    const start=performance.now();await page.locator('.football-quick-setup__footer button').click();
    const spin=page.locator('.football-quick-mode__action > button');await spin.waitFor();
    await spin.click({trial:true});const readyMs=performance.now()-start;
    const actionResponse=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/quick/play');
    const clicked=performance.now();await spin.click();await (await actionResponse).finished();const actionMs=performance.now()-clicked;
    await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('football-life:quick-mode:v5')).setupStep===1);
    results.push({scenario,route:'/quick/play',kind:'interaction with full wheel animation',readyMs,actionMs,spinCompleteMs:performance.now()-clicked});
   }
   await context.close();
  }
 }
}finally{denyProxy.closeAllConnections();await browser?.close();await new Promise(resolve=>denyProxy.close(resolve));await writeFile('output/playwright/readiness/browser-performance.json',JSON.stringify(results,null,2));}
const navigations=results.filter(r=>r.kind===undefined);
console.log(JSON.stringify({samples:results.length,errors:navigations.filter(r=>r.errors.length||r.status!==200).length,maxLcp:Math.round(Math.max(...navigations.map(r=>r.lcp))),maxCls:Math.max(...navigations.map(r=>r.cls))}));
