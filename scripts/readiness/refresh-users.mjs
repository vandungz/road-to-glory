import {readFile,writeFile} from 'node:fs/promises';
import {createServerClient} from '@supabase/ssr';
const fixture=JSON.parse(await readFile('output/playwright/readiness-secrets/host.private.json','utf8'));
if(new URL(fixture.apiUrl).hostname!=='127.0.0.1')throw new Error('Only disposable local Auth is allowed');
const path='output/playwright/readiness-secrets/users.private.json';
const users=JSON.parse(await readFile(path,'utf8'));
for(let i=0;i<users.length;i++){
 const cookies=new Map();
 const client=createServerClient('http://rtg-qa-auth:8000',fixture.anonKey,{
  cookies:{getAll:()=>[],setAll:batch=>batch.forEach(c=>cookies.set(c.name,c.value))},
  global:{fetch:(url,options)=>fetch(String(url).replace('http://rtg-qa-auth:8000',fixture.apiUrl),{...options,headers:{...Object.fromEntries(new Headers(options?.headers)),'x-forwarded-for':`198.18.${Math.floor(i/250)}.${i%250+1}`}})},
 });
 const login=await client.auth.signInWithPassword({email:users[i].email,password:users[i].password});
 if(login.error)throw new Error('Disposable session refresh failed: '+login.error.code);
 users[i].cookie=[...cookies].map(([name,value])=>`${name}=${encodeURIComponent(value)}`).join('; ');
}
await writeFile(path,JSON.stringify(users));console.log(JSON.stringify({refreshedLocalSessions:users.length}));
