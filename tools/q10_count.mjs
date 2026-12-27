// Q10 일회성: v2 테스트 파일별 테스트 수(구현 전이라 전부 cancelled — 개수만 센다). 실행: node tools/q10_count.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const dir = new URL('../test/shared/v2/', import.meta.url);
let total = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.test.js')).sort()) {
  let out = '';
  try {
    out = execFileSync(process.execPath, ['--test', '--test-reporter=tap', `test/shared/v2/${f}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = e.stdout || '';
  }
  const n = Number((out.match(/^# tests (\d+)/m) || [])[1] || 0);
  const todo = Number((out.match(/^# todo (\d+)/m) || [])[1] || 0);
  total += n;
  console.log(f.padEnd(24), n, todo ? `(todo ${todo})` : '');
}
console.log('total', total);
