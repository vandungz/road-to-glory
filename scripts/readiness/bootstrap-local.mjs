import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import pg from 'pg';

const qa = resolve('output/playwright/readiness-secrets');
const status = JSON.parse(await readFile('output/playwright/readiness-stack/status.private.json', 'utf8'));
if (new URL(status.DB_URL).hostname !== '127.0.0.1' || new URL(status.API_URL).hostname !== '127.0.0.1') throw new Error('Only local Supabase fixtures are allowed');
const ca = await readFile(qa+'/cert.pem', 'utf8');
const admin = new pg.Client({ connectionString: status.DB_URL, ssl: { ca, rejectUnauthorized: true } });
await admin.connect();
const runtimePassword = randomBytes(24).toString('hex');
try {
  const existing = await admin.query("SELECT 1 FROM pg_roles WHERE rolname='football_life_runtime'");
  if (!existing.rowCount) await admin.query(`CREATE ROLE football_life_runtime LOGIN PASSWORD '${runtimePassword}'`);
  else await admin.query(`ALTER ROLE football_life_runtime PASSWORD '${runtimePassword}'`);
} finally { await admin.end(); }
const env = { ...process.env, DATABASE_URL: status.DB_URL+'?sslmode=require', DIRECT_URL: status.DB_URL+'?sslmode=require', PGSSL_CA: ca, NODE_ENV: 'test' };
const cwd=resolve('output/playwright/readiness-app');
const prisma=resolve('node_modules/prisma/build/index.js');
const tsx=resolve('node_modules/tsx/dist/cli.mjs');
execFileSync(process.execPath,[prisma,'generate'],{cwd,env,stdio:'inherit'});
execFileSync(process.execPath,[prisma,'migrate','deploy'],{cwd,env,stdio:'inherit'});
execFileSync(process.execPath,[tsx,'prisma/seed.ts'],{cwd,env,stdio:'inherit'});
await mkdir(qa,{recursive:true});
const runtime = {
 DATABASE_URL:`postgresql://football_life_runtime:${runtimePassword}@rtg-qa-db:5432/postgres?sslmode=require`,
 NEXT_PUBLIC_SUPABASE_URL:'http://rtg-qa-auth:8000',NEXT_PUBLIC_SUPABASE_ANON_KEY:status.ANON_KEY,
 NEXT_PUBLIC_SITE_URL:'https://localhost:3443',NEXT_PUBLIC_GAME_ANALYTICS:'0',
 UPSTASH_REDIS_REST_URL:'http://rtg-qa-redis-http',UPSTASH_REDIS_REST_TOKEN:'rtg-local-disposable',
 CAREER_SETUP_TOKEN_SECRET:randomBytes(32).toString('hex'), NODE_EXTRA_CA_CERTS:'/qa/cert.pem',
 PG_POOL_MAX:'3', NEXT_TELEMETRY_DISABLED:'1',
};
await writeFile(qa+'/runtime.private.env',Object.entries(runtime).map(([k,v])=>`${k}=${v}`).join('\n')+'\n');
await writeFile(qa+'/host.private.json',JSON.stringify({databaseUrl:status.DB_URL+'?sslmode=require',runtimePassword,apiUrl:status.API_URL,anonKey:status.ANON_KEY,serviceKey:status.SERVICE_ROLE_KEY}));
console.log('Local schema, reference catalog and least-privilege runtime configured; no hosted connection used.');
