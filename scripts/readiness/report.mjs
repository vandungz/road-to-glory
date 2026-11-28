import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='output/playwright/readiness/';
const read=async name=>{try{return JSON.parse(await readFile(root+name+'.json','utf8'));}catch{return null;}};
const profiles=[];
for(const name of ['smoke-1','scale-50','scale-100','scale-200','load-200','spike-200','stress-500','soak-100']){
 const result=await read(name),resources=await read(name+'-resources');if(!result)continue;
 const metric=name=>result.metrics?.[name]?.values;
 const points=resources?.resources?.flatMap(sample=>sample.stats)||[];
 const resourceSummary=[...new Set(points.map(point=>point.Name))].map(name=>{
  const samples=points.filter(point=>point.Name===name),cpu=samples.map(point=>Number.parseFloat(point.CPUPerc));
  return{name,averageCpuPercent:cpu.reduce((sum,n)=>sum+n,0)/cpu.length,peakCpuPercent:Math.max(...cpu),firstMemory:samples[0].MemUsage,lastMemory:samples.at(-1).MemUsage,peakMemoryPercent:Math.max(...samples.map(point=>Number.parseFloat(point.MemPerc)))};
 });
 profiles.push({name,exitCode:resources?.code,stopReason:resources?.stopReason,
  durationSeconds:result.state?.testRunDurationMs/1000,achievedMaxVus:metric('vus')?.max,requests:metric('http_reqs')?.count,rps:metric('http_reqs')?.rate,
  httpErrorRate:metric('http_req_failed')?.rate,semanticErrorRate:metric('semantic_errors')?.rate,
  p50Ms:metric('http_req_duration')?.med,p95Ms:metric('http_req_duration')?.['p(95)'],maxMs:metric('http_req_duration')?.max,
  thresholdsPass:Object.values(result.metrics||{}).every(m=>Object.values(m.thresholds||{}).every(t=>t.ok)),
  meetsNormalBudget:resources?.code===0&&!resources?.stopReason&&metric('http_req_duration')?.['p(95)']<3000&&metric('semantic_errors')?.rate===0&&metric('http_req_failed')?.rate===0,
  resourceSummary,
  routes:Object.fromEntries(Object.entries(result.metrics||{}).filter(([key])=>key.startsWith('route_')).map(([key,value])=>[key,value.values])),
  appMemorySamples:resources?.resources?.map(sample=>({at:sample.at,...sample.stats.find(stat=>stat.Name==='rtg-qa-app')}))});
}
const unit=await read('unit'),browser=await read('browser'),contracts=await read('contracts'),extra=await read('extra-contracts'),audit=await read('dependency-audit');
const report={generatedAt:new Date().toISOString(),environment:{target:'https://localhost:3443',build:'Next.js 15.5.29 optimized production build',appCpu:1,appMemoryGiB:1,cloudTraffic:false,dependencies:'local Supabase/PostgreSQL TLS + Redis HTTP adapter',sessions:512},
 unit:{passed:unit?.numPassedTests,failed:unit?.numFailedTests},browser:browser?.stats,
 contracts:[...(contracts||[]),...(extra||[])].map(({name,exitCode,skipped,durationMs})=>({name,exitCode,skipped,durationMs})),
 permissions:await read('permissions'),authRefresh:await read('session-refresh'),recovery:await read('recovery'),volume:await read('volume'),browserPerformance:await read('browser-performance'),profiles,
 dependencyAdvisories:audit?.metadata?.vulnerabilities,
 sourceSnapshot:await read('source-snapshot'),
 dependencyTriage:[
  {module:'zod',installed:'4.4.3',advisory:'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5',patched:'4.6.6',evidence:'actions/player.actions.ts:77-78,124 parses unbounded collection fields before ownership authentication',assessment:'Source-reachable input path for the advisory class. Memory exhaustion was not attempted.',recommendation:'Upgrade to a verified patched compatible release and bound input collections; regress CSP jitless behavior and all action contracts before release.'},
  {module:'sharp',advisory:'https://github.com/advisories/GHSA-f88m-g3jw-g9cj',evidence:'Next image processing dependency; next.config.ts has no remotePatterns and profile avatars use unoptimized images',assessment:'Advisory requires untrusted image processing. No attacker image upload path was established in this run.',recommendation:'Review all reported sharp advisories and a compatible patched image pipeline; do not force a major transitive override without regression checks.'},
 ],
 fixes:['Quick goalkeeper award count cannot exceed eligible unique awards; legacy exhausted saves recover.','Quick identity controls wait for hydration to prevent initial input loss.','Language controls include visible EN/VI in accessible names.'],
 limitations:['Hosted Vercel/Supabase/Upstash capacity and quotas were not tested.','Load mix covers authenticated reads and previews, not 200 concurrent season commits.','Automatic accessibility checks are not full WCAG conformance.','Visual comparisons use newly created baselines.','Bounded soak is not multi-hour endurance.','Dependency audit alerts require reachability triage; counts are not confirmed exploitable findings.','Real Google OAuth/email, external account linking, and every interactive game branch are not covered by this isolated run.'],
 tools:{vitest:'CLI',playwright:'MCP inspection plus CLI cross-browser suite',k6:'2.4.0 CLI; MCP extension download failed'}};
report.buildWarnings=['Supabase SDK process.version import warning in Edge middleware; local route checks passed, hosted Edge runtime not validated.','Prisma OpenSSL detection warning in the slim lab image; generation and real TLS/PostgreSQL integration passed.'];
assert.ok(report.unit.passed+report.unit.failed>0&&report.browser&&report.contracts.length&&profiles.length===8&&report.permissions?.length&&report.authRefresh&&report.recovery?.length&&report.volume?.length===3&&report.browserPerformance?.length&&report.sourceSnapshot?.files.length,'Required readiness evidence is missing; do not publish an incomplete report');
await writeFile(root+'report.json',JSON.stringify(report,null,2));
const escape=value=>String(value??'not run').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+escape(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const number=value=>Number.isFinite(value)?value.toFixed(1):'not run';
const navigationSamples=(report.browserPerformance||[]).filter(sample=>!sample.kind);
const interactionSamples=(report.browserPerformance||[]).filter(sample=>sample.kind);
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const appResources=profiles.map(profile=>({profile:profile.name,...profile.resourceSummary.find(resource=>resource.name==='rtg-qa-app')}));
const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>Football Life — local readiness evidence</title><style>body{font:16px/1.6 system-ui;max-width:1100px;margin:40px auto;padding:0 24px;color:#24231f;background:#f5f2ea}h1,h2{line-height:1.2}table{border-collapse:collapse;width:100%;background:#fff;margin:20px 0;font-size:14px}th,td{text-align:left;padding:10px;border-bottom:1px solid #ddd}th{background:#e8e3d8}li{margin:8px 0}code{background:#e8e3d8;padding:2px 5px}</style><h1>Football Life: local production readiness</h1><p>'+escape(report.generatedAt)+'</p><p>Optimized production build. 1 CPU / 1 GiB app. Local, isolated dependencies; no hosted load.</p>'+
 '<h2>Functional evidence</h2>'+table(['Check','Result'],[['Vitest',`${report.unit.passed} passed / ${report.unit.failed} failed`],['Playwright',`${browser?.stats?.expected} passed / ${browser?.stats?.unexpected} failed / ${browser?.stats?.skipped} skipped`],['Existing contract suites',`${report.contracts.filter(c=>c.exitCode===0&&!c.skipped).length} / ${report.contracts.length} passed`],['Application source vs tested container',`${report.sourceSnapshot.files.length} files verified`],['Dependency audit advisories',JSON.stringify(report.dependencyAdvisories)]])+
 '<h2>Load evidence</h2><p>4–6 seconds think time; owner reads and previews. Latencies include local TLS/proxy and server work. These are not serverless hosting measurements. Normal budget: p95 under 3 seconds and zero observed errors. Stress has a separate safety abort threshold; exit 0 alone is not a performance pass.</p>'+table(['Profile','Requests','RPS','p50 ms','p95 ms','Max ms','Semantic errors','Normal budget','Exit'],profiles.map(p=>[p.name,p.requests,number(p.rps),number(p.p50Ms),number(p.p95Ms),number(p.maxMs),number(100*p.semanticErrorRate)+'%',p.meetsNormalBudget?'met':'not met',p.exitCode]))+
 '<h2>Application resources</h2><p>Docker-accounted memory excludes some cache; it differs from Node RSS snapshots. Database and Auth use local containers without the app CPU/memory cap.</p>'+table(['Profile','Average CPU %','Peak CPU %','First memory','Last memory','Peak memory %'],appResources.map(r=>[r.profile,number(r.averageCpuPercent),number(r.peakCpuPercent),r.firstMemory,r.lastMemory,number(r.peakMemoryPercent)]))+
 '<h2>Browser lab measurements</h2><p>Single cold/warm samples per route/profile; descriptive measurements, not field percentiles. Constrained profile: 4 Mbps download, 80 ms latency, CPU 4× slower.</p>'+table(['Profile','Audience','Route','Cache','TTFB ms','FCP ms','LCP ms','CLS','Long tasks ms'],navigationSamples.map(s=>[s.scenario,s.audience,s.route,s.cache,number(s.ttfb),number(s.fcp),number(s.lcp),s.cls?.toFixed(4),number(s.longTaskMs)]))+
 table(['Profile','Interaction','Ready ms','Action ms','Full animation/result ms'],interactionSamples.map(s=>[s.scenario,s.route,number(s.readyMs),number(s.actionMs),number(s.spinCompleteMs)]))+
 '<h2>Database volume</h2><p>Minimal synthetic career rows distributed across other owners. Five actual owner page reads per dataset; not 100k complete histories or a 100k-career single owner.</p>'+table(['Additional careers','Database MiB','Owner page median ms','Page samples ms'],(report.volume||[]).map(s=>[s.additionalCareers,number(s.databaseBytes/1048576),median(s.responseMs),s.responseMs.join(', ')]))+
 '<h2>Security and recovery checks</h2>'+table(['Check','Result'],(report.permissions||[]).map(s=>[s.check,s.pass?'pass':'fail']).concat([['Real Auth refresh',report.authRefresh?.pass?'pass':'not run']]))+
 table(['Recovery phase','Status','Duration ms','Rejected','Allowed'],(report.recovery||[]).map(s=>[s.phase,s.status??'—',s.ms===undefined?'—':number(s.ms),s.denied??'—',s.allowed??'—']))+
 '<h2>Dependency follow-up before release</h2>'+table(['Module','Evidence / assessment','Next step'],report.dependencyTriage.map(item=>[item.module,item.evidence+'. '+item.assessment,item.recommendation]))+
 '<h2>Corrections verified</h2><ul>'+report.fixes.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ul><h2>Limits and outstanding release checks</h2><ul>'+report.limitations.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ul><p>See adjacent JSON reports for query plans, per-route metrics, resource samples, browser measurements and recovery evidence. Private fixture files are deliberately excluded.</p></html>';
await writeFile(root+'report.html',html);
console.log(JSON.stringify({unit:report.unit,browser:report.browser,profiles:profiles.map(({name,semanticErrorRate,p95Ms,exitCode})=>({name,semanticErrorRate,p95Ms,exitCode}))}));
