// FX82: 시드 고정 10판(열기 코인 혼합 주머니, 무작위 합법 행동)의 전투 결과(승패·종료 턴·최종 열기)를 낸다.
// 엔진은 면 문구(text)를 읽지 않으므로 "문구를 옛 형식/빈 문자열로 바꿔도 결과가 같다"를 함께 확인한다(표기만 바꿨다는 증거).
// 사용: node tools/fx82/determinism.mjs
import fs from 'fs';
import * as V from '../../src/shared/v2/index.js';
import { applyTuning } from '../../src/shared/v2/tuning.js';
import { fuzzBattle, makeV2Setup, makePouchV2 } from '../../test/helpers/v2.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'tuning'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(`data/v2/${n}.json`, 'utf8'));
const POUCH = ['RAR_overdose', 'MOG_puffball', 'MOG_cap_shield', 'UNC_thermostat', 'COM_match_box', 'UNC_kiln', 'MOG_slow_burn', 'BAS_shell', 'BAS_jab', 'BAS_penny'];

const run = (mutate) => {
  const r = applyTuning(structuredClone(raw));
  if (mutate) for (const c of r.coins.coins) for (const g of [c.faces, c.up]) for (const k of ['H', 'T']) if (g?.[k]) g[k].text = mutate(g[k].text);
  const C = V.createContent(r);
  const out = [];
  for (let seed = 1; seed <= 10; seed++) {
    const setup = makeV2Setup({ seed, pouch: makePouchV2(POUCH), enemies: ['EN_spore_puff', 'EN_cap_dancer'], player: { hp: 60, maxHp: 60 } });
    const { state, steps } = fuzzBattle(V, C, setup, seed, { maxActions: 300 });
    out.push({ seed, phase: state.phase, winner: state.winner ?? null, turn: state.turn, heat: state.player.heat, hp: state.player.hp, steps });
  }
  return out;
};
const a = run(null);
const b = run(() => '');
const c = run((t) => String(t).replace(/^🔥(\d+)\s?/u, '열기 +$1 '));
console.log(a.map((x) => `seed ${x.seed}: ${x.phase}/${x.winner} turn ${x.turn} heat ${x.heat} hp ${x.hp} steps ${x.steps}`).join('\n'));
console.log('문구 제거 후 동일:', JSON.stringify(a) === JSON.stringify(b), '· 옛 접두 형식으로 바꿔도 동일:', JSON.stringify(a) === JSON.stringify(c));
