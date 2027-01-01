// FX82: 열기 op 를 가진 면 22개의 (튜닝 반영 후) 현재 문구를 coins.json 순서로 낸다 — FIXES 전/후 표용.
import fs from 'fs';
import { applyTuning } from '../../src/shared/v2/tuning.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'constants', 'tuning'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(`data/v2/${n}.json`, 'utf8'));
const has = (l) => (l || []).some((e) => e.op === 'heat' || (e.op === 'if' && (has(e.then) || has(e.else))));
let n = 0;
for (const c of applyTuning(raw).coins.coins) {
  for (const [g, faces] of [['', c.faces], ['+', c.up || {}]]) {
    for (const k of ['H', 'T']) {
      const f = faces[k];
      if (f && has(f.instant)) { n++; console.log(`${c.id}${g}.${k} | ${f.text}`); }
    }
  }
}
console.log(n);
