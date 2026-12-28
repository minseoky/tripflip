// FX33 조사: 범위(어디에·언제까지)가 있는 연산을 코인 면(기본+강화) 전수에서 세어 문구 예시와 함께 출력.
import fs from 'node:fs';
import { faceTextPlain } from '../src/shared/v2/migrate.js';
const d = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8'));
const names = Object.fromEntries(d.coins.map((c) => [c.id, c.name]));
const SCOPED = new Set(['clone', 'addCoin', 'vanishCoin', 'removeCoin', 'flip', 'transformCoin', 'upgradeFace', 'apply', 'draw', 'cleanse', 'modifier', 'heat', 'cool']);
const rows = new Map();
const walk = (list, fn) => { for (const e of list || []) { fn(e); if (e.op === 'if') { walk(e.then, fn); walk(e.else, fn); } if (e.op === 'repeat') walk(e.effects, fn); } };
for (const c of d.coins) {
  for (const F of ['H', 'T']) {
    for (const f of [c.faces[F], c.up && c.up[F] ? { ...c.faces[F], ...c.up[F] } : null]) {
      if (!f) continue;
      const text = faceTextPlain(f, { names, curse: c.curse ?? null });
      walk([...(f.instant || []), ...(f.payout || [])], (e) => {
        if (!SCOPED.has(e.op)) return;
        const key = [e.op, e.target ?? '', e.from ?? '', e.to ?? '', e.tag ?? '', e.temp === undefined ? '' : `temp:${e.temp}`, e.status ?? ''].filter((x, i) => i === 0 || x).join(' ');
        const r = rows.get(key) || { n: 0, ex: text };
        r.n++;
        rows.set(key, r);
      });
    }
  }
}
for (const [k, v] of [...rows].sort()) console.log(`${String(v.n).padStart(4)}  ${k.padEnd(48)} ${v.ex}`);
