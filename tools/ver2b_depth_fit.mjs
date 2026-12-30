// VER2b: 종족 선택 도전 모드 — Trip Depth 설명(폭 170)·± 버튼이 6종족 × 깊이 1~10 에서 캔버스 바닥(360) 안에 드는지 실측.
// usage: node tools/ver2b_depth_fit.mjs
import { readFileSync } from 'node:fs';
import { layoutKeywordText } from '../src/client/keywords/draw.js';
import { relicExtra } from '../src/client/scenes/speciesselect.js';

const acts = JSON.parse(readFileSync('data/v2/acts.json', 'utf8'));
const species = JSON.parse(readFileSync('data/v2/species.json', 'utf8'));
const relics = JSON.parse(readFileSync('data/v2/relics.json', 'utf8'));
const tuning = (() => { try { return JSON.parse(readFileSync('data/v2/tuning.json', 'utf8')); } catch { return {}; } })();
const relicOf = (id) => ({ ...(relics.relics || relics).find((r) => r.id === id), ...((tuning.relics || {})[id] || {}) });
const list = species.species || species;
let worst = null;
for (const s of list) {
  const sh = 24 + relicExtra(relicOf(s.relic));
  for (const d of acts.doses) {
    const lines = layoutKeywordText(`${d.name} — ${d.text}`, 170, 'sm').lines.length;
    const bottom = Math.max(296 + sh + lines * 10, 296 + sh + 18);
    if (!worst || bottom > worst.bottom) worst = { sp: s.id, dose: d.dose ?? d.n, lines, sh, bottom };
    if (bottom > 358) console.log('OVER', s.id, d.dose ?? d.n, { lines, sh, bottom });
  }
}
console.log('worst', worst);
