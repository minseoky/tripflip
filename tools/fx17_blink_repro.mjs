// FX17: UNC_blink 2장 이상 판 위 → flip 선택 연쇄가 끝나지 않는지(소프트락) 재현
import { readFileSync, readdirSync } from 'node:fs';
import * as V from '../src/shared/v2/index.js';
const dir = new URL('../data/v2/', import.meta.url);
const raw = {};
for (const n of readdirSync(dir)) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(new URL(n, dir), 'utf8'));
const C = V.createContent(raw, { rules: 2 });
const ids = ['UNC_blink', 'UNC_blink', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'];
const pouch = ids.map((id, i) => ({ inst: `k${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));
let { state } = V.createBattle(C, {
  seed: 1, rng: null, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch, enemies: ['EN_slime_slot'], relics: [], items: [null, null, null],
  modifiers: null, extraModifiers: [], enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false }, playerStatus: {},
});
state = structuredClone(state);
// 손에 blink 2장 + jab 3장을 놓는다
const all = [...state.hand, ...state.drawPile];
const pick = (id, n) => all.filter((c) => c.id === id).slice(0, n);
state.hand = [...pick('UNC_blink', 2), ...pick('BAS_jab', 3)];
state.drawPile = all.filter((c) => !state.hand.includes(c));
for (const b of state.hand.filter((c) => c.id === 'UNC_blink')) {
  const r = V.dispatch(C, state, { type: 'toss', inst: b.inst });
  state = r.state;
  let n = 0;
  while (state.pending && n < 200) { state = V.dispatch(C, state, { type: 'choose', index: 0 }).state; n++; }
  console.log('toss', b.inst, 'chooses', n, 'pending', state.pending ? JSON.stringify(state.pending) : null, 'table', state.table.map((c) => c.id + c.face).join(','));
}
