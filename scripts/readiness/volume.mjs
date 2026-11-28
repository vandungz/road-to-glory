import pg from 'pg';
import {readFile,writeFile} from 'node:fs/promises';
import https from 'node:https';
import {performance} from 'node:perf_hooks';
const fixture=JSON.parse(await readFile('output/playwright/readiness-secrets/host.private.json','utf8'));
const users=JSON.parse(await readFile('output/playwright/readiness-secrets/users.private.json','utf8'));
if(new URL(fixture.databaseUrl).hostname!=='127.0.0.1')throw new Error('Local volume fixture required');
const ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
const db=new pg.Client({connectionString:fixture.databaseUrl.replace('?sslmode=require',''),ssl:{ca,rejectUnauthorized:true}});await db.connect();
const prior=await db.query("SELECT count(*)::integer AS count FROM game_sessions WHERE \"userId\" LIKE 'volume-owner-%'");
if(prior.rows[0].count){await db.end();throw new Error('Previous volume fixtures exist; use a fresh disposable database for a true baseline');}
const samples=[];
async function browse(){const start=performance.now();return new Promise((resolve,reject)=>{const r=https.get('https://localhost:3443/classic',{ca,headers:{Cookie:users[0].cookie},timeout:10000},response=>{let text='';response.on('data',c=>text+=c);response.on('end',()=>{if(response.statusCode!==200||!text.includes('Readiness squad'))return reject(new Error('Owner scoped page failed'));resolve(Math.round(performance.now()-start));});});r.on('error',reject);r.on('timeout',()=>r.destroy(new Error('Volume probe exceeded 10s')));});}
try{
 for(const volume of [0,10000,100000]){
  const start=performance.now();
  if(volume){
   await db.query(`INSERT INTO game_sessions(id,name,formation,"userId",status) SELECT md5('rtg-volume-game-'||g)::uuid,'Volume fixture '||g,'4-3-3','volume-owner-'||(g%1000),'in_progress' FROM generate_series(1,$1::integer) g ON CONFLICT(id) DO NOTHING`,[volume]);
   await db.query(`INSERT INTO career_players(id,"gameSessionId","slotIndex",name,nationality,position,height,weight,"preferredFoot","debutAge","retireAge","careerLengthYears","debutOvr","peakOvr","cardRarity","statsTimeline","clubStints",events,"hiddenStats",achievements,"seasonHistory") SELECT md5('rtg-volume-player-'||g)::uuid,md5('rtg-volume-game-'||g)::uuid,0,'Volume Fixture','England','ST',180,75,'Right',18,35,17,75,75,'gold','[]','[]','[]','{}','{}','{}' FROM generate_series(1,$1::integer) g ON CONFLICT(id) DO NOTHING`,[volume]);
   await db.query('ANALYZE game_sessions');await db.query('ANALYZE career_players');
  }
  const prepareMs=Math.round(performance.now()-start),responseMs=[];
  for(let i=0;i<5;i++)responseMs.push(await browse());
  const plan=await db.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT id FROM game_sessions WHERE "userId"=$1 ORDER BY "createdAt" DESC',[users[0].id]);
  const databaseBytes=Number((await db.query('SELECT pg_database_size(current_database()) AS bytes')).rows[0].bytes);
  samples.push({additionalCareers:volume,prepareMs,responseMs,databaseBytes,ownerQueryPlan:plan.rows[0]['QUERY PLAN']});
  console.log(JSON.stringify({additionalCareers:volume,prepareMs,responseMs}));
 }
}finally{await db.end();await writeFile('output/playwright/readiness/volume.json',JSON.stringify(samples,null,2));}
