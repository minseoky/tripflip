// FX78·FX82: 코인·강화 면 text 의 열기 접두(+ "열기 +n" 토막 합산)를 유효 heat(튜닝 반영 후)에 맞춰 정적 데이터에 박는다. 멱등 — 두 번째 실행은 0 건.
// 대상: data/v2/coins.json · coin_pool_spec.json · job_spec.json · curse_spec.json 의 (id, faces/up) 코인 객체. heat 필드는 건드리지 않는다.
// 사용: node tools/heat_text_apply.mjs [--dry]
import fs from 'fs';
import { heatText } from '../src/shared/v2/tuning.js';
import { effectiveCoins } from './lib/eff_coins.mjs';

const dry = process.argv.includes('--dry');
const eff = effectiveCoins();

let changed = 0;
const fixCoin = (c) => {
  const e = eff.get(c.id);
  if (!e) return;
  for (const g of ['faces', 'up']) {
    for (const k of ['H', 'T']) {
      const f = c[g]?.[k];
      const want = e[g]?.[k] ?? (g === 'up' ? e.faces[k] : undefined);
      // 접두만 고친다 — 본문은 각 파일이 가진 그대로(spec 이 coins.json 과 다를 수 있다).
      const t = f && want && typeof f.text === 'string' ? heatText(f.text, { heat: want.heat ?? 0, instant: f.instant ?? want.instant }) : null; // FX82: 표시 열기 = 면 열기(튜닝 반영) + 무조건 즉시 heat op 합
      if (t !== null && t !== f.text) { f.text = t; changed++; }
    }
  }
};
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== 'object') return;
  if (typeof o.id === 'string' && o.faces && typeof o.faces === 'object') fixCoin(o);
  for (const v of Object.values(o)) walk(v);
};

const report = {};
for (const f of ['coins', 'coin_pool_spec', 'job_spec', 'curse_spec']) {
  const p = `data/v2/${f}.json`;
  if (!fs.existsSync(p)) continue;
  const before = changed;
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  walk(j);
  report[f] = changed - before;
  if (changed > before && !dry) fs.writeFileSync(p, `${JSON.stringify(j, null, 2)}\n`);
}
console.log(dry ? '(dry)' : '', report, 'total', changed, heatText('방어 6', { heat: 1 }));
