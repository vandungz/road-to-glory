/* global __ENV, __VU, __ITER, open */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Rate, Trend, Counter } from 'k6/metrics';

const base=__ENV.QA_BASE_URL||'https://localhost:3443';
if(base!=='https://localhost:3443'||__ENV.QA_ISOLATED!=='confirmed')throw new Error('Only the isolated loopback production build is allowed');
const users=new SharedArray('local synthetic sessions',()=>JSON.parse(open(__ENV.QA_USERS)));
const actions=JSON.parse(open(__ENV.QA_ACTIONS));
const profile=__ENV.QA_PROFILE||'smoke';
const vus=Number(__ENV.QA_VUS||1);
const seconds=Number(__ENV.QA_SECONDS||60);
if(vus<1||vus>500||seconds<10||seconds>900)throw new Error('Workload outside local resource budget');
const stages={
 smoke:[{duration:'10s',target:1}],
 scale:[{duration:'10s',target:vus},{duration:seconds+'s',target:vus},{duration:'10s',target:0}],
 load:[{duration:'15s',target:25},{duration:'15s',target:100},{duration:'15s',target:200},{duration:seconds+'s',target:200},{duration:'15s',target:0}],
 stress:[{duration:'20s',target:50},{duration:'20s',target:100},{duration:'20s',target:200},{duration:'20s',target:300},{duration:'20s',target:500},{duration:'30s',target:500},{duration:'20s',target:0}],
 spike:[{duration:'10s',target:10},{duration:'1s',target:200},{duration:'30s',target:200},{duration:'1s',target:10},{duration:'20s',target:10}],
 soak:[{duration:'15s',target:100},{duration:seconds+'s',target:100},{duration:'15s',target:0}],
};
if(!stages[profile])throw new Error('Unknown load profile');
const semanticErrors=new Rate('semantic_errors');
const limited=new Counter('rate_limited'),serverErrors=new Counter('server_errors');
const latency=Object.fromEntries(['home','classic-list','career-read','career-preview','transfer-preview-20'].map(name=>[name,new Trend('route_'+name.replaceAll('-','_')+'_ms',true)]));
export const options={
 scenarios:{journey:{executor:'ramping-vus',stages:stages[profile],gracefulRampDown:'10s',gracefulStop:'10s'}},insecureSkipTLSVerify:true,discardResponseBodies:false,
 maxRedirects:0,noCookiesReset:true,
 thresholds:{
  http_req_failed:[{threshold:profile==='stress'?'rate<0.20':'rate<0.05',abortOnFail:true,delayAbortEval:'30s'}],
  http_req_duration:[{threshold:profile==='stress'?'p(95)<15000':'p(95)<3000',abortOnFail:true,delayAbortEval:'30s'}],
  semantic_errors:[{threshold:profile==='stress'?'rate<0.20':'rate<0.05',abortOnFail:true,delayAbortEval:'30s'}],
 },
};
export function setup(){const r=http.get(base+'/__qa/metrics');if(r.status!==200||r.json('fixture')!=='rtg-readiness')throw new Error('QA marker missing');}
const career={careerSubStep:'dir_increase',isMounted:true,mode:'career',currentContinentalCup:'none',currentAge:24,playerDebutAge:18,playerCareerLength:17,playerNationality:'England',currentClub:{prestige:3},currentOvr:78,leagueSize:20,priorClubStanding:3,standingResult:2,selectedStatsList:[],position:'ST',yearSimResult:{matchRating:7.2,apps:38,goals:15,assists:8},selectorIndex:0,yearEvolutionDirection:'increase',currentStats:{pac:78,sho:78,pas:75,dri:78,def:40,phy:75},ballonDorNominationWeight:20,ballonDorRankWeights:[10,9,8,7,6,5,4,3,2,1]};
export default function journey(){
 const user=users[(__VU-1)%users.length];
 if(__ITER===0){for(const cookie of user.cookie.split('; ')){const split=cookie.indexOf('=');http.cookieJar().set(base,cookie.slice(0,split),decodeURIComponent(cookie.slice(split+1)),{path:'/',secure:true});}}
 const choice=(__VU+__ITER)%5;let response,valid;
 const path='/classic/'+user.gameId+'/draft/0';
 const post=(name,input,label)=>http.post(base+path,JSON.stringify([input]),{headers:{Origin:base,'Next-Action':actions[name],'Content-Type':'text/plain;charset=UTF-8',Accept:'text/x-component'},tags:{name:label},timeout:'20s'});
 if(choice===0){response=http.get(base+'/',{tags:{name:'home'},timeout:'20s'});valid=response.status===200&&response.body.includes('Road to Glory');}
 else if(choice===1){response=http.get(base+'/classic',{tags:{name:'classic-list'},timeout:'20s'});valid=response.status===200&&response.body.includes('Readiness squad')&&response.body.includes(user.gameId);}
 else if(choice===2){response=post('getCareerPlayerAction',{playerId:user.playerId},'career-read');valid=response.status===200&&response.body.includes('Readiness Player')&&response.body.includes(user.id);}
 else if(choice===3){response=post('getCareerWheelPreviewAction',career,'career-preview');valid=response.status===200&&response.body.includes('weight');}
 else{response=post('getTransferDisplayBatchAction',Array.from({length:20},()=>({kind:'fee',baseFee:30_000_000,buyout:25_000_000,prestige:4,tier:1})),'transfer-preview-20');valid=response.status===200&&response.body.includes('"kind":"fee"');}
 valid=valid&&!/(?:^|\n)[\da-f]+:E\{/.test(response.body||'');
 latency[['home','classic-list','career-read','career-preview','transfer-preview-20'][choice]].add(response.timings.duration);
 if(response.status===429)limited.add(1);if(response.status>=500)serverErrors.add(1);
 if(!valid&&__ITER<2&&__VU<=3)console.warn(JSON.stringify({choice,vu:__VU,iteration:__ITER,status:response.status,bytes:response.body?.length,hasPlayer:response.body?.includes('Readiness Player'),hasSquad:response.body?.includes('Readiness squad'),flightError:/(?:^|\n)[\da-f]+:E\{/.test(response.body||'')}));
 check(response,{'valid owner-scoped response':()=>valid});semanticErrors.add(!valid);
 sleep(4+(__VU%3));
}
export function handleSummary(data){return{[__ENV.QA_SUMMARY||'summary.json']:JSON.stringify(data,null,2)};}
