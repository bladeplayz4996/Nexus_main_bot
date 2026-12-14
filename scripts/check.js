import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]
  );

for (const f of [...walk('bot'), ...walk('dashboard/api')].filter((x) => x.endsWith('.js'))) {
  const r = spawnSync(process.execPath, ['--check', f], { stdio: 'inherit' });
  if (r.status) {
    process.exit(r.status);
  }
}

console.log('Server source syntax valid');
