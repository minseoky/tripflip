// FX16-8: v2 런 중/후에 플레이어에게 보이는 문자열에서 v1 폐기어를 찾는다.  usage: node tools/fx16_terms.mjs [--src]
// 데이터(data/v2/*.json 의 모든 문자열 값) + (--src) 클라이언트 소스의 한글 문자열 리터럴을 훑는다. 파일:경로: 문장 을 출력.
import fs from 'node:fs';
import path from 'node:path';

export const OLD_TERMS = /트립|모조|도즈|배드|공명|콜 |콜$|콜적|콜을|징크스|방해|약화|취약|용해|뒤집기|뽑기|가장자리|안전선|예지/;
const DATA = ['achievements', 'acts', 'bosses', 'coins', 'enemies', 'events', 'help', 'items', 'keywords', 'relics', 'species', 'tips'];

function* strings(v, p = '') {
  if (typeof v === 'string') yield [p, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], `${p}[${i}]`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yield* strings(x, p ? `${p}.${k}` : k);
}

export function scanData(root = '.') {
  const hits = [];
  for (const n of DATA) {
    const f = path.join(root, 'data/v2', `${n}.json`);
    if (!fs.existsSync(f)) continue;
    for (const [p, s] of strings(JSON.parse(fs.readFileSync(f, 'utf8')))) if (OLD_TERMS.test(s) && /[가-힣]/.test(s)) hits.push({ file: `data/v2/${n}.json`, path: p, text: s });
  }
  return hits;
}

if (process.argv[1] && process.argv[1].endsWith('fx16_terms.mjs')) {
  for (const h of scanData()) console.log(`${h.file} ${h.path}: ${h.text.slice(0, 160)}`);
}
