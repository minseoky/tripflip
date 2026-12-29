// FX70: out/fx70/before.json → test/fixtures/fx70_before.json (원문 로그 줄은 빼고 해시만). 통합 "전" 데이터에서 한 번만 만든다.
import { readFileSync, writeFileSync } from 'node:fs';

const j = JSON.parse(readFileSync('out/fx70/before.json', 'utf8'));
const logs = Object.fromEntries(Object.entries(j.logs).map(([k, v]) => [k, v.map(({ seed, outcome, hp, n, hash, sortedHash }) => ({ seed, outcome, hp, n, hash, sortedHash }))]));
writeFileSync('test/fixtures/fx70_before.json', JSON.stringify({ data: j.data, logs }, null, 1));
console.log('fixture written');
