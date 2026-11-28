import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=execFileSync('git',['ls-files','--','app','components','features','lib','actions','i18n','types','messages','styles','next.config.ts','middleware.ts','prisma/schema.prisma']).toString().trim().split('\n').filter(file=>file&&!file.startsWith('app/generated/'));
const script=String.raw`
const fs=require('node:fs'),c=require('node:crypto');let text='';
process.stdin.on('data',chunk=>text+=chunk);
process.stdin.on('end',()=>process.stdout.write(JSON.stringify(Object.fromEntries(JSON.parse(text).map(file=>[file,c.createHash('sha256').update(fs.readFileSync(file)).digest('hex')])))));
`;
const built=JSON.parse(execFileSync('docker',['exec','-i','rtg-qa-app','node','-e',script],{input:JSON.stringify(files),maxBuffer:2e6}));
const rows=files.map(file=>{
 const sha256=createHash('sha256').update(readFileSync(file)).digest('hex');
 return{file,sha256,containerMatches:sha256===built[file]};
});
assert.deepEqual(rows.filter(row=>!row.containerMatches).map(row=>row.file),[],'Current application source differs from the tested container');
writeFileSync('output/playwright/readiness/source-snapshot.json',JSON.stringify({baseCommit:execFileSync('git',['rev-parse','HEAD']).toString().trim(),image:execFileSync('docker',['inspect','rtg-qa-app','--format','{{.Image}}']).toString().trim(),files:rows},null,2));
console.log(JSON.stringify({verifiedFiles:rows.length,allMatch:true}));
