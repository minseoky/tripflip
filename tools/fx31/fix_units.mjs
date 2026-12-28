// FX31: data/v2/*.json 문구의 앞면·잭팟 확률 단위를 %p 로 통일(텍스트 치환, 서식 유지). 멱등.
import fs from 'node:fs';

const DIR = new URL('../../data/v2/', import.meta.url);
const RULES = [
  [/(앞면|잭팟) 확률 ([+−-]?\d+)%(?!p)/g, '$1 확률 $2%p'],
  [/앞면 ([+−-]\d+)%(?!p)/g, '앞면 $1%p'],
  [/앞면 확률이 (\d+)%(?!p)/g, '앞면 확률이 $1%p'],
  [/예지 영구 \+1 → 앞면 확률 \+5%p 영구\(전투 시작 축복 영구 수정자가 없어 headsBonus 로 대체\)/g, '예지 영구 +1 → 앞면 확률 +5%p 영구(전투 시작 수정자가 없어 headsBonus 로 대체)'],
];
let total = 0;
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json') && x !== 'status_spec.json')) {
  const p = new URL(f, DIR);
  let s = fs.readFileSync(p, 'utf8');
  let n = 0;
  for (const [re, to] of RULES) s = s.replace(re, (...a) => { n++; return to.replace(/\$(\d)/g, (_, i) => a[Number(i)]); });
  if (n) { fs.writeFileSync(p, s); console.log(f, n); total += n; }
}
console.log('total', total);
