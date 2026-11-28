/* eslint-disable @typescript-eslint/no-require-imports -- Node production harness uses CommonJS. */
const fs = require('node:fs');
const https = require('node:https');
const { monitorEventLoopDelay } = require('node:perf_hooks');
if (!fs.existsSync('QA_ISOLATED')) throw new Error('Refusing to run outside disposable QA workspace');
for (const key of ['DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'UPSTASH_REDIS_REST_URL']) {
  if (!['rtg-qa-db', 'rtg-qa-auth', 'rtg-qa-redis-http'].includes(new URL(process.env[key]).hostname)) throw new Error('Non-QA dependency: '+key);
}
process.env.PGSSL_CA = fs.readFileSync('/qa/cert.pem', 'utf8');
const next = require('next');
const loop = monitorEventLoopDelay({ resolution: 20 }); loop.enable();
const app = next({ dev: false, hostname: 'localhost', port: 3443 });
let requests = 0;
app.prepare().then(() => {
  const handle = app.getRequestHandler();
  // Keep idle sockets beyond k6's 4–6s think time; Node's 5s default races reused POSTs.
  https.createServer({ key: fs.readFileSync('/qa/key.pem'), cert: fs.readFileSync('/qa/cert.pem'), keepAliveTimeout: 65_000 }, (req, res) => {
    if (req.url === '/__qa/metrics') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ fixture: 'rtg-readiness', requests, memory: process.memoryUsage(), uptime: process.uptime(), eventLoopP95Ms: loop.percentile(95)/1e6 })); return;
    }
    requests++; req.headers['x-forwarded-proto'] = 'https';
    handle(req, res);
  }).listen(3443, '::', () => console.log('Isolated production build listening on 3443'));
});
