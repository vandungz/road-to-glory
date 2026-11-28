/* eslint-disable @typescript-eslint/no-require-imports -- Disposable Node test runner uses CommonJS. */
const fs=require('node:fs'),cp=require('node:child_process');
if(!fs.existsSync('QA_ISOLATED'))throw new Error('Isolated workspace required');
if(new URL(process.env.DATABASE_URL).hostname!=='rtg-qa-db')throw new Error('Local fixture database required');
process.env.NODE_ENV='test';process.env.PGSSL_CA=fs.readFileSync('/qa/cert.pem','utf8');
process.env.CAREER_TEST_DATABASE_URL=process.env.DATABASE_URL;
const pkg=require('../../package.json');
const extrasOnly=process.argv.includes('--extras-only');
const extraFiles=['squad-actions','signup-error','settings-return-path','security/auth-authorization','profile-avatar','landing-seo','audio-runtime','account-settings','account-oauth-return'];
const names=extrasOnly?extraFiles:Object.keys(pkg.scripts).filter(name=>name.startsWith('check:')&&name!=='check:oauth-csp');
const results=[];
for(const name of names){
 const start=Date.now();
 const args=extrasOnly?['exec','tsx','--tsconfig','tests/tsconfig.json',`tests/${name}.test.ts`]:[name];
 const r=cp.spawnSync('pnpm',args,{env:process.env,encoding:'utf8',timeout:120000,maxBuffer:2e6});
 const text=(r.stdout||'')+'\n'+(r.stderr||'');
 const result={name,exitCode:r.status,durationMs:Date.now()-start,skipped:/skipped —/.test(text),tail:text.split('\n').slice(-12).join('\n')};
 results.push(result);console.log(JSON.stringify({name,exitCode:r.status,skipped:result.skipped,durationMs:result.durationMs}));
}
fs.mkdirSync('output/playwright/readiness',{recursive:true});
fs.writeFileSync(`output/playwright/readiness/${extrasOnly?'extra-contracts':'contracts'}.json`,JSON.stringify(results,null,2));
if(results.some(r=>r.exitCode!==0||r.skipped))process.exitCode=1;
