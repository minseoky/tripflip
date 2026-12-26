// src/client 전체 .js 문법 검사(`node --check` 대용). 사용: node tools/check_client_syntax.mjs
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../src/client/', import.meta.url).pathname;
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.js')) files.push(p);
  }
})(root);
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.log(`FAIL ${f}\n${r.stderr}`); }
}
console.log(bad ? `${bad} 개 실패` : `OK ${files.length} 개`);
process.exit(bad ? 1 : 0);
