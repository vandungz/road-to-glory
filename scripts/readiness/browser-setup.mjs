import {execFileSync} from 'node:child_process';
import checkServer from './check-server.mjs';
export default async function setup(){
 if(JSON.parse(execFileSync('docker',['network','inspect','rtg-readiness-internal']))[0].Internal!==true)throw new Error('QA network is not isolated');
 for(const name of ['rtg-qa-app','rtg-qa-redis']){
  const container=JSON.parse(execFileSync('docker',['inspect',name]))[0];
  const networks=Object.keys(container.NetworkSettings.Networks);
  if(container.Name!=='/'+name||networks.length!==1||networks[0]!=='rtg-readiness-internal')throw new Error('Refusing to reset non-isolated fixtures');
 }
 // Fresh test budgets; repeated suite runs must not exhaust the real login guard.
 execFileSync('docker',['exec','rtg-qa-redis','redis-cli','FLUSHDB'],{stdio:'ignore'});
 // The limiter also caches denied identities in process memory.
 execFileSync('docker',['restart','rtg-qa-app'],{stdio:'ignore'});
 await checkServer();
}
