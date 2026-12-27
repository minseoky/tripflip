// K8: 키워드가 든 코인 id 목록(스모크 풀 선정용). 사용: node tools/k8_coins.mjs 취약,용해,예지
import { readFileSync } from 'node:fs';

const coins = JSON.parse(readFileSync(new URL('../data/coins.json', import.meta.url), 'utf8')).coins;
for (const w of process.argv[2].split(',')) {
  const ids = coins.filter((c) => Object.values(c.faces).some((f) => (f.text || '').includes(w))).map((c) => c.id);
  console.log(w, ids.slice(0, 8).join(' '));
}
