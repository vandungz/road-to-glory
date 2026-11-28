import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import pg from 'pg';
const fixture=JSON.parse(await readFile('output/playwright/readiness-secrets/host.private.json','utf8'));
assert.equal(new URL(fixture.databaseUrl).hostname,'127.0.0.1');
assert.equal(new URL(fixture.apiUrl).hostname,'127.0.0.1');
const ca=await readFile('output/playwright/readiness-secrets/cert.pem','utf8');
const db=new pg.Client({connectionString:fixture.databaseUrl.replace('?sslmode=require',''),ssl:{ca,rejectUnauthorized:true}});
await db.connect();const results=[];
try{
 const role=(await db.query("SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname='football_life_runtime'")).rows[0];
 assert.ok(role);assert.ok(Object.values(role).every(value=>value===false));results.push({check:'runtime role has no administrative or RLS bypass privileges',pass:true});
 const tables=(await db.query("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations'")).rows;
 for(const table of tables){
  assert.equal(table.rowsecurity,true,table.tablename+' must have RLS');
  for(const roleName of ['anon','authenticated']){
   const privileges=(await db.query("SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') AS allowed",[roleName,'public.'+table.tablename])).rows[0];
   assert.equal(privileges.allowed,false,roleName+' direct access to '+table.tablename);
  }
 }
 results.push({check:'all application tables enforce RLS and revoke anonymous/authenticated direct table privileges',tables:tables.length,pass:true});
 const catalog=(await db.query("SELECT has_table_privilege('football_life_runtime','public.clubs','UPDATE') AS allowed")).rows[0];assert.equal(catalog.allowed,false);
 results.push({check:'runtime cannot write reference club catalog',pass:true});
 for(const table of ['game_sessions','career_players','clubs']){
  const r=await fetch(fixture.apiUrl+'/rest/v1/'+table+'?select=*&limit=1',{headers:{apikey:fixture.anonKey,Authorization:'Bearer '+fixture.anonKey}});
  assert.ok([401,403,404].includes(r.status),'PostgREST anonymous access unexpectedly allowed');
  results.push({check:'anonymous REST denied: '+table,status:r.status,pass:true});
 }
 // Parameters must treat injection-like input as a literal owner, leaving tables intact.
 const probe=await db.query('SELECT count(*)::integer AS count FROM game_sessions WHERE "userId"=$1',["' OR 1=1; DROP TABLE game_sessions; --"]);
 assert.equal(probe.rows[0].count,0);results.push({check:'parameterized owner filter treats SQL payload as literal data',pass:true});
}finally{await db.end();await writeFile('output/playwright/readiness/permissions.json',JSON.stringify(results,null,2));}
console.log(JSON.stringify(results));
