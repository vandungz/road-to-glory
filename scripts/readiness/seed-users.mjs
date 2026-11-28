import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import pg from 'pg';
const fixture=JSON.parse(await readFile('output/playwright/readiness-secrets/host.private.json','utf8'));
if(new URL(fixture.apiUrl).hostname!=='127.0.0.1'||new URL(fixture.databaseUrl).hostname!=='127.0.0.1')throw new Error('Local fixtures only');
const ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
const db=new pg.Client({connectionString:fixture.databaseUrl.replace('?sslmode=require',''),ssl:{ca,rejectUnauthorized:true}});await db.connect();
let users=[];
try{users=JSON.parse(await readFile('output/playwright/readiness-secrets/users.private.json','utf8'));}catch{}
const count=Number(process.env.QA_USERS_COUNT||512);
if(!Number.isInteger(count)||count<2||count>512)throw new Error('Fixture count exceeds budget');
try{
 const club=(await db.query('SELECT c.id,c.name,c."leagueId",l.name AS "leagueName" FROM clubs c JOIN leagues l ON l.id=c."leagueId" LIMIT 1')).rows[0];
 for(let i=users.length;i<count;i++){
  const email=`readiness-${i}@fixture.invalid`,password=randomBytes(24).toString('base64url');
  const admin=await fetch(fixture.apiUrl+'/auth/v1/admin/users',{method:'POST',headers:{apikey:fixture.serviceKey,Authorization:'Bearer '+fixture.serviceKey,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true,user_metadata:{display_name:'Readiness '+i}})});
  if(!admin.ok)throw new Error('Local fixture account creation failed: '+admin.status);
  const created=await admin.json();
  const cookies=new Map();
  const client=createServerClient('http://rtg-qa-auth:8000',fixture.anonKey,{cookies:{getAll:()=>[],setAll:batch=>batch.forEach(c=>cookies.set(c.name,c.value))},global:{fetch:(url,options)=>fetch(String(url).replace('http://rtg-qa-auth:8000',fixture.apiUrl),{...options,headers:{...Object.fromEntries(new Headers(options?.headers)), 'x-forwarded-for':`198.18.${Math.floor(i/250)}.${i%250+1}`}})}});
  const login=await client.auth.signInWithPassword({email,password});
  if(login.error)throw new Error('Local fixture session preparation failed: '+login.error.code);
  const gameId=randomUUID(),playerId=randomUUID();
  await db.query('INSERT INTO game_sessions(id,name,formation,"userId",status) VALUES($1,$2,$3,$4,$5)',[gameId,'Readiness squad '+i,'4-3-3',created.id,'in_progress']);
  await db.query(`INSERT INTO career_players(id,"gameSessionId","slotIndex",name,nationality,position,height,weight,"preferredFoot","debutAge","retireAge","careerLengthYears","debutOvr","peakOvr","cardRarity","statsTimeline","clubStints",events,"hiddenStats",achievements,"seasonHistory","currentAge","currentStep","currentWheel","checkpointVersion",revision) VALUES($1,$2,0,'Readiness Player','England','ST',180,75,'Right',18,35,17,78,78,'gold',$3,$4,'[]',$5,$6,'{}',18,'idle','career',2,0)`,[playerId,gameId,JSON.stringify([{age:18,ovr:78,pac:78,sho:78,pas:75,dri:78,def:40,phy:75}]),JSON.stringify([{clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.leagueName,startAge:18,endAge:18,yearsAtClub:1,ovrAtJoining:78,ovrAtLeaving:78}]),JSON.stringify({luckRating:10,professionalism:10,personality:'Balanced'}),JSON.stringify({ballonDor:0,trophies:[],seasonAwards:[]})]);
  users.push({id:created.id,email,password,gameId,playerId,cookie:[...cookies].map(([name,value])=>`${name}=${encodeURIComponent(value)}`).join('; ')});
  if(i%25===0)console.log(JSON.stringify({preparedUsers:i+1}));
 }
 await writeFile('output/playwright/readiness-secrets/users.private.json',JSON.stringify(users));
 console.log(JSON.stringify({preparedUsers:users.length,source:'local Supabase Auth sessions; distinct owners'}));
}finally{await db.end();}
