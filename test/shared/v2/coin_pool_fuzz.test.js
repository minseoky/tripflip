// D2: 새 코인 풀 전체 무작위 퍼저 — 모든 코인 × 강제 면(앞/뒤/잭팟) × 시작 열기(0/5/10) → 토스 → 선택 → 무작위 합법 행동 → 정산.
// 오류·예외·불변식 위반·이벤트 순서 위반 0 을 확인한다(엔진은 content 를 믿으므로 데이터 오류가 여기서 드러난다).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand, checkV2Invariants, checkEventOrder, seededPicker } from '../../helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const COINS = raw.coins.coins;
const SPEC = JSON.parse(readFileSync(new URL('../../../data/v2/coin_pool_spec.json', import.meta.url), 'utf8'));
const byId = new Map(COINS.map((c) => [c.id, c]));
const FILLER = COINS.filter((c) => c.rarity !== 'curse').map((c) => c.id);

// 터짐 뒤 새 턴이 열리며 저주 코인이 자동 토스되면 한 행동에 bustCheck 가 둘 이상 나온다(정상) — 그 경우만 순서 검사의 해당 항목을 건너뛴다.
const orderErrs = (action, events) => checkEventOrder(action, events).filter((m) => !(/bustCheck \d+회/.test(m) && (events.some((e) => e.t === 'bust') || events.filter((e) => e.t === 'toss').length > 1)));

function step(s, action, where, pouchInsts) {
  const res = V.dispatch(C, s, action);
  assert.ok(!(res.events[0] && res.events[0].t === 'rejected'), `${where}: 거부 ${JSON.stringify(action)} ${res.events[0] && res.events[0].reason}`);
  const errs = [...checkV2Invariants(res.state, { pouchInsts }), ...orderErrs(action, res.events)];
  assert.deepEqual(errs, [], `${where}: ${JSON.stringify(action)} ${res.events.map((e) => e.t).join(' ')}`);
  return res;
}

// 한 시나리오: subject 를 손 맨 앞에 두고 면을 강제해 던진 뒤 무작위로 이어 가다 정산한다.
function run({ subject, face, heat, seed, relics = [], mates = [], up = false }) {
  const pick = seededPicker(seed);
  const ids = [subject, ...mates];
  while (ids.length < 8) ids.push(pick.pick(FILLER));
  const pouch = makePouchV2(ids, up ? { up: { 0: { H: 1, T: 1 } } } : {});
  const insts = pouch.map((p) => p.inst);
  let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'], relics, seed }, (x) => {
    x.player.heat = heat;
    x.enemies[0].hp = x.enemies[0].maxHp = 9999;
  });
  const curse = byId.get(subject).rarity === 'curse'; // 저주 코인은 손에 들지 않고 자동 토스된다 — 주머니에 섞어 두고 손의 첫 코인을 던진다
  if (!curse) s = arrangeHand(s, [subject, ...mates.slice(0, 4)]);
  const where = `${subject}/${face}/열기${heat}/seed${seed}${up ? '/강화' : ''}`;
  // FX22: 저주는 직접 던질 수 없으므로 손의 첫 일반 코인을 던진다(저주는 그 직후 따라 던져진다)
  const firstCoin = s.hand.find((c) => byId.get(c.id).rarity !== 'curse') ?? s.hand[0];
  const first = tossAs(V, C, s, firstCoin.inst, face, { bust: false });
  assert.ok(!(first.events[0] && first.events[0].t === 'rejected'), `${where}: 첫 토스 거부 ${first.events[0] && first.events[0].reason}`);
  assert.deepEqual([...checkV2Invariants(first.state, { pouchInsts: insts }), ...orderErrs({ type: 'toss' }, first.events)], [], where);
  s = first.state;
  for (let i = 0; i < 14 && s.phase !== 'over'; i++) {
    const legal = V.legalActions(C, s);
    assert.ok(legal.length > 0, `${where}: legalActions 비어 있음`);
    // 정산 쪽으로 기울여(마지막 3걸음) 정산 경로도 매번 지난다.
    const action = i >= 11 ? (s.pending ? { type: 'choose', skip: true } : { type: 'cashout' }) : pick.pick(legal);
    s = step(s, action, where, insts).state;
  }
  if (s.phase !== 'over') s = step(s, s.pending ? { type: 'choose', skip: true } : { type: 'cashout' }, where, insts).state;
  return s;
}

describe('코인 풀 v2 — 엔진 무작위 퍼저', () => {
  test(`모든 코인(${COINS.length}) × 면(H·T·J) × 열기(0·5·10)`, () => {
    let runs = 0;
    for (const c of COINS) {
      for (const face of ['H', 'T', 'J']) {
        for (const heat of [0, 5, 10]) {
          run({ subject: c.id, face, heat, seed: 1000 + runs });
          runs++;
        }
      }
    }
    assert.equal(runs, COINS.length * 9);
  });

  test('강화된 코인(양면 ★)도 같은 조건에서 오류 없음', () => {
    let runs = 0;
    for (const c of COINS) {
      if (!c.up) continue;
      for (const face of ['H', 'T']) run({ subject: c.id, face, heat: runs % 2 ? 5 : 0, seed: 5000 + runs, up: true });
      runs++;
    }
    assert.ok(runs > 100);
  });

  test('종족 시작 주머니 + 종족 유물로 전체 전투 퍼저(종족당 6시드)', () => {
    for (const sp of raw.species.species) {
      for (let k = 0; k < 6; k++) {
        const pouch = makePouchV2(sp.pouch.flatMap((p) => Array(p.count).fill(p.id)));
        const insts = pouch.map((p) => p.inst);
        const pick = seededPicker(9000 + k);
        let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'], relics: [sp.relic], speciesId: sp.id, seed: 9000 + k, modifiers: undefined });
        for (let i = 0; i < 200 && s.phase !== 'over'; i++) s = step(s, pick.pick(V.legalActions(C, s)), `${sp.id}#${k}`, insts).state;
      }
    }
  });

  test('새 유물 12개: 연결 코인과 함께 퍼저', () => {
    for (const r of SPEC.relics) {
      const links = (SPEC.relicMeta[r.id].links || []).filter((id) => COINS.some((c) => c.id === id));
      for (let k = 0; k < 8; k++) {
        const face = ['H', 'T', 'J'][k % 3];
        run({ subject: links[k % Math.max(1, links.length)] || 'BAS_jab', face, heat: [0, 5, 8][k % 3], seed: 7000 + k, relics: [r.id], mates: links.slice(0, 4) });
      }
    }
  });
});
