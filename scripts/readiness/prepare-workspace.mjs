import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, relative, dirname, join } from 'node:path';

const root = process.cwd();
const target = resolve(root, 'output/playwright/readiness-app');
if (relative(root, target) !== join('output', 'playwright', 'readiness-app')) throw new Error('Unexpected QA target');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z']).toString().split('\0').filter(Boolean);
for (const file of files) {
  if (/^(?:\.env|\.vercel|output[\\/]|public[\\/]media[\\/]portraits[\\/])/.test(file) || file.endsWith('.pem')) continue;
  const dest = resolve(target, file);
  if (relative(target, dest).startsWith('..')) throw new Error('Path escaped QA workspace');
  await mkdir(dirname(dest), { recursive: true });
  await cp(resolve(root, file), dest);
}
await mkdir(join(target, 'output/playwright/readiness'), { recursive: true });
await writeFile(join(target, '.dockerignore'), 'node_modules\n.next*\n.git\noutput\n.env*\n*.pem\n');
await writeFile(join(target, 'QA_ISOLATED'), 'local disposable readiness environment\n');
const pkg = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'));
if (!pkg.devDependencies.vitest) throw new Error('Vitest dependency missing');
console.log(JSON.stringify({ workspace: relative(root, target), copiedFiles: files.length, realEnvironmentCopied: false }));
