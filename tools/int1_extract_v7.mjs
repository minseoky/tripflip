// INT1: 배포된 v7(2fc4b49)의 src·data 를 out/int1_v7/ 에 풀어 옛 엔진으로 세이브를 만들 수 있게 한다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const REV = process.argv[2] || '2fc4b49';
const OUT = process.argv[3] || 'out/int1_v7';
const names = execFileSync('git', ['ls-tree', '-r', '--name-only', REV, 'src', 'data', 'package.json'], { encoding: 'utf8' }).split('\n').filter(Boolean);
for (const n of names) {
  const buf = execFileSync('git', ['show', `${REV}:${n}`], { maxBuffer: 1 << 28 });
  const p = join(OUT, n);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, buf);
}
console.log(names.length, 'files →', OUT);
