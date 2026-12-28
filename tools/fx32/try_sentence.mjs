// FX32: (소진) 면 문구의 풀어쓰기 문장을 전수 출력(눈으로 확인용).
import fs from 'node:fs';
import { faceSentence } from '../../src/client/gfx/facetone.js';

const coins = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8')).coins;
const seen = new Set();
for (const c of coins) for (const f of ['H', 'T']) {
  const t = c.faces[f].text;
  if (!t.includes('(소진)') || seen.has(t)) continue;
  seen.add(t);
  console.log(`${c.id}.${f}  ${t}\n   ${faceSentence(t, c.faces[f])}`);
}
