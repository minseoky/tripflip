#!/usr/bin/env node
// FX33: 면 텍스트를 새 표기("조건 ▶ 성공 or 실패"·이 코인 복제·손의 저주 코인 1장 소멸)로 재생성(멱등).
// coins.json 과 spec(coin_pool·curse·job)의 face/up text 를 faceTextPlain(면 정의)로 다시 만든다. 사용: node tools/fx33_apply.mjs [--dry-run] [--verbose]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceTextPlain } from '../src/shared/v2/migrate.js';
import { effectiveCoins } from './lib/eff_coins.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');
const VERBOSE = process.argv.includes('--verbose');
const P = (f) => path.join(ROOT, f);
const rd = (f) => JSON.parse(fs.readFileSync(P(f), 'utf8'));
const wr = (f, j) => { if (!DRY) fs.writeFileSync(P(f), `${JSON.stringify(j, null, 2)}\n`); };

const live = rd('data/v2/coins.json');
// FX78: 열기 접두는 튜닝 반영 유효 heat 를 따른다(tools/heat_text_apply.mjs 와 같은 값) — 재생성해도 접두가 되돌아가지 않게.
const eff = effectiveCoins(ROOT);
const names = {};
for (const c of live.coins) names[c.id] = c.name;
const fix = (list, label) => {
  let n = 0;
  for (const c of list || []) {
    names[c.id] ??= c.name;
    for (const F of ['H', 'T']) {
      const f = c.faces?.[F];
      if (!f) continue;
      const e = eff.get(c.id);
      const t = faceTextPlain({ ...f, heat: e ? (e.faces[F].heat ?? 0) : (f.heat ?? 0) }, { names, curse: c.curse ?? null });
      if (f.text !== t) { if (VERBOSE) console.log(`  ${label} ${c.id}.${F}: ${f.text} → ${t}`); f.text = t; n++; }
      const u = c.up?.[F];
      if (u) {
        const ut = faceTextPlain({ ...f, ...u, heat: e ? (e.up?.[F]?.heat ?? e.faces[F].heat ?? 0) : (u.heat ?? f.heat ?? 0) }, { names });
        if (u.text !== ut) { if (VERBOSE) console.log(`  ${label} ${c.id}.up.${F}: ${u.text} → ${ut}`); u.text = ut; n++; }
      }
    }
  }
  return n;
};
const n0 = fix(live.coins, 'coins');
console.log(`coins.json 면 텍스트 ${n0}건`);
if (n0) wr('data/v2/coins.json', live);
for (const [file, pick] of [['data/v2/coin_pool_spec.json', (j) => j.coins], ['data/v2/curse_spec.json', (j) => [...(j.curses || []), ...(j.supportCoins || [])]], ['data/v2/job_spec.json', (j) => j.newCoins]]) {
  if (!fs.existsSync(P(file))) continue;
  const j = rd(file);
  const n = fix(pick(j), path.basename(file));
  console.log(`${file} 면 텍스트 ${n}건`);
  if (n) wr(file, j);
}
