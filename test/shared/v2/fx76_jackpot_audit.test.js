// FX76: 잭팟 효과 전수 점검·조정 — 잭팟이 손해가 되는 코인 0(속성 테스트), 잭팟 태그 12종 엄격 규칙, 두 얼굴 동전 시나리오,
// 데이터 jackpotEdit(잭팟 효과 명시) 엔진 지원·구 세이브 호환, 표시 줄(★ 잭팟:) 분기. 표·원칙: docs/JACKPOT_AUDIT.md.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../helpers/v2.js';
import { makeEnv, auditCoin, UP_COMBOS } from '../../../tools/fx76/jackpot_sim.mjs';
import { coinTooltipModel } from '../../../src/client/coininfo.js';
import { jackpotRowText } from '../../../src/client/gfx/coins.js';

const realRaw = () => {
  const raw = loadRawV2();
  raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
  return raw;
};
const RAW = realRaw();
const C = V.createContent(RAW);
const ALL = RAW.coins.coins;
const env = makeEnv();
const JP_COINS = ALL.filter((c) => (c.jackpot ?? 2) > 0 && !(c.rarity === 'curse' && c.curse?.mode === 'fixed'));
const TAGGED = ALL.filter((c) => (c.strat ?? []).includes('jackpot'));
const upsOf = (c) => (c.up ? UP_COMBOS : [UP_COMBOS[0]]);

describe('FX76 속성 — 잭팟 가치 ≥ max(앞면, 뒷면)', () => {
  test('잭팟이 날 수 있는 모든 코인 × 28 상황(직전 코인 없음·잽/껍질 × 잭팟/앞/뒤 · 열기 0/6 · 손 저주) × 강화 조합', () => {
    assert.ok(JP_COINS.length >= 179, `대상 ${JP_COINS.length}`);
    const bad = [];
    for (const c of JP_COINS) {
      for (const up of upsOf(c)) {
        const a = auditCoin(env, c.id, { up });
        for (const r of a.rows) if (!(r.gap >= 0)) bad.push(`${c.id} up${up.H}${up.T} ${r.key}: H${r.H} T${r.T} J${r.J}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('잭팟 태그 코인 12종(엄격): 어떤 상황·강화에서도 잭팟에 손해 성분이 없다 — 잭팟/앞면 코인을 뒤집지 않고 대가(징크스·자해·저주 추가)도 없다', () => {
    assert.deepEqual(TAGGED.map((c) => c.id).sort(), ['COM_edge_file', 'COM_side_bell', 'GLM_comet', 'GLM_eclipse', 'GLM_fortune_top', 'GLM_side_glance', 'GLM_star_string', 'GLM_sunspot', 'RAR_golden_edge', 'RAR_wild_coin', 'UNC_glitch_coin', 'UNC_two_faced']);
    const bad = [];
    for (const c of TAGGED) {
      for (const up of upsOf(c)) {
        for (const r of auditCoin(env, c.id, { up }).rows) {
          if (!(r.gap >= 0)) bad.push(`${c.id} up${up.H}${up.T} ${r.key} gap ${r.gap}`);
          if (r.harms.length) bad.push(`${c.id} up${up.H}${up.T} ${r.key} 손해 성분 ${r.harms.join(',')}`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });
});

// 실제 게임 콘텐츠로 직전 코인(네온 잽)을 face 로, 두 얼굴 동전을 잭팟으로 던지고 정산까지
function twoFaced(prevFace, up = { H: 0, T: 0 }) {
  const pouch = makePouchV2(['BAS_jab', 'UNC_two_faced', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell']);
  pouch[1].up = up;
  let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
  s = arrangeHand(s, ['BAS_jab', 'UNC_two_faced']);
  const evs = [];
  let r = tossAs(V, C, s, 'k1', prevFace);
  s = r.state; evs.push(...r.events);
  r = tossAs(V, C, s, 'k2', 'J');
  s = r.state; evs.push(...r.events);
  const table = s.table.map((c) => ({ inst: c.inst, id: c.id, face: c.face, temp: !!c.temp }));
  r = V.dispatch(C, s, { type: 'cashout' });
  evs.push(...r.events);
  const cut = evs.findIndex((e) => e.t === 'turnEnd');
  const mine = evs.slice(0, cut);
  const dmgBy = (inst) => mine.filter((e) => e.t === 'damage' && e.source === 'player' && e.inst === inst).map((e) => e.amount);
  const mult = mine.find((e) => e.t === 'payout' && e.inst === 'k2')?.mult ?? 100; // 직전 코인 면 열기의 배수
  return { table, flips: mine.filter((e) => e.t === 'flip'), dmgBy, mine, mult };
}

describe('FX76 두 얼굴 동전 — 잭팟 = 직전 코인 복제 + (직전 코인이 뒷면일 때만) 뒤집기 + 피해 4·4', () => {
  test('직전 코인이 잭팟이면: 복제는 잭팟 그대로, 직전 코인은 뒤집히지 않는다(예전: 잭팟 → 앞면으로 손해)', () => {
    const r = twoFaced('J');
    assert.deepEqual(r.flips, []);
    assert.deepEqual(r.table.map((c) => c.face), ['J', 'J', 'J']);
    assert.ok(r.table[2].temp && r.table[2].id === 'BAS_jab');
    assert.ok(r.mine.some((e) => e.t === 'fizzle' && e.op === 'flip' && e.reason === 'face'));
  });
  test('직전 코인이 앞면이면: 복제(앞면) + 뒤집지 않음', () => {
    const r = twoFaced('H');
    assert.deepEqual(r.flips, []);
    assert.deepEqual(r.table.map((c) => c.face), ['H', 'J', 'H']);
  });
  test('직전 코인이 뒷면이면: 복제(뒷면) 뒤에 직전 코인을 앞면으로 뒤집는다', () => {
    const r = twoFaced('T');
    assert.deepEqual(r.flips.map((e) => [e.inst, e.from, e.to]), [['k1', 'T', 'H']]);
    assert.deepEqual(r.table.map((c) => c.face), ['H', 'J', 'T']);
  });
  test('두 얼굴 동전 자신의 피해는 면 피해 4·4(강화 6·6) × 열기 배수 — 앞·뒷면 피해가 둘 다', () => {
    for (const [up, n] of [[{ H: 0, T: 0 }, 4], [{ H: 1, T: 1 }, 6]]) {
      const r = twoFaced('H', up);
      const want = Math.floor((n * r.mult) / 100);
      assert.deepEqual(r.dmgBy('k2'), [want, want], `up ${JSON.stringify(up)} mult ${r.mult}`);
    }
  });
  test('잭팟 줄 문구', () => {
    assert.equal(C.coinView({ id: 'UNC_two_faced', up: { H: 0, T: 0 } }).jackpotText, '직전 코인 복제 · 직전 코인이 뒷면이면 뒤집기 · 피해 4 · 피해 4');
    assert.equal(C.coinView({ id: 'UNC_two_faced', up: { H: 1, T: 1 } }).jackpotText, '직전 코인 복제 2 · 직전 코인이 뒷면이면 뒤집기 · 피해 6 · 피해 6');
  });
});

// 시험용 코인 하나를 덧붙인 콘텐츠
function withCoin(def, extra = (raw) => raw) {
  const raw = realRaw();
  const base = raw.coins.coins.find((c) => c.id === 'UNC_two_faced');
  raw.coins.coins.push({ ...structuredClone(base), id: 'UNC_fx76_test', name: '시험 코인', strat: ['clone'], ...def });
  extra(raw);
  return raw;
}

describe('FX76 jackpotEdit — 엔진 지원', () => {
  test('편집 없음 = 앞면+뒷면 그대로(custom false, 잭팟 줄 없음)', () => {
    const v = C.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } });
    assert.equal(v.jackpotFace.custom, false);
    assert.deepEqual([...v.jackpotFace.instant, ...v.jackpotFace.payout], [...v.faces.H.instant, ...v.faces.T.instant, ...v.faces.H.payout, ...v.faces.T.payout]);
    assert.equal(v.jackpotText, '');
  });
  test('omit(면·op)·flip tails·add 가 강화·면 교환에 따라 면 단위로 적용된다', () => {
    const CC = V.createContent(withCoin({ jackpotEdit: { omit: [{ face: 'H', op: 'clone' }], flip: 'tails', add: { payout: [{ op: 'block', n: 2 }] } } }));
    const v = CC.coinView({ id: 'UNC_fx76_test', up: { H: 0, T: 0 } });
    assert.equal(v.jackpotText, '직전 코인이 뒷면이면 뒤집기 · 피해 4 · 피해 4 · 방어 2');
    const vu = CC.coinView({ id: 'UNC_fx76_test', up: { H: 1, T: 0 } });
    assert.equal(vu.jackpotText, '직전 코인이 뒷면이면 뒤집기 · 피해 6 · 피해 4 · 방어 2');
    const vs = CC.coinView({ id: 'UNC_fx76_test', up: { H: 0, T: 0 }, swapped: true });
    assert.equal(vs.jackpotText, '직전 코인이 뒷면이면 뒤집기 · 피해 4 · 피해 4 · 방어 2', '교환돼도 원래 앞면의 복제가 빠진다');
    assert.deepEqual(vs.jackpotFace.instant, [{ op: 'flip', target: 'prev', onlyFace: 'T' }]);
  });
  test('면 이식(faceFrom): 이식된 면은 원래 코인의 편집을 따르고, 잭팟 전용 추가 효과는 빠진다', () => {
    const CC = V.createContent(withCoin({ jackpotEdit: { omit: [{ face: 'T', op: 'flip' }], add: { payout: [{ op: 'block', n: 2 }] } } }));
    const v = CC.coinView({ id: 'UNC_fx76_test', up: { H: 0, T: 0 }, faceFrom: { T: 'BAS_jab' } });
    assert.equal(v.jackpotText, '');
    assert.deepEqual(v.jackpotFace.payout, [...v.faces.H.payout, ...v.faces.T.payout]);
  });
  test('검증: 없는 효과를 가리키는 omit·모르는 키·잘못된 flip 은 콘텐츠 오류', () => {
    for (const je of [{ omit: [{ op: 'heal' }] }, { omit: [{ face: 'E', op: 'flip' }] }, { flip: 'heads' }, { foo: 1 }, { add: { payout: [{ op: 'nope' }] } }]) {
      const res = V.validateContent(withCoin({ jackpotEdit: je }));
      assert.ok(!res.ok && res.errors.some((e) => e.id === 'UNC_fx76_test'), JSON.stringify(je));
    }
    assert.ok(V.validateContent(withCoin({ jackpotEdit: { omit: [{ face: 'T', op: 'flip' }], rule: 'R1' } })).ok);
  });
  test("flip:'tails' 는 자동 뒤집기(직전·이 코인)만 바꾸고 고르기 뒤집기는 그대로 둔다(고르기는 건너뛸 수 있다)", () => {
    const H = { heat: 0, instant: [{ op: 'flip', target: 'choose' }], payout: [], text: '코인 하나 뒤집기' };
    const T = { heat: 0, instant: [{ op: 'flip', target: 'last' }], payout: [{ op: 'damage', n: 1 }], text: '이 코인 뒤집기 · 피해 1' };
    const CC = V.createContent(withCoin({ faces: { H, T }, up: undefined, jackpotEdit: { flip: 'tails' } }));
    const v = CC.coinView({ id: 'UNC_fx76_test', up: { H: 0, T: 0 } });
    assert.deepEqual(v.jackpotFace.instant, [{ op: 'flip', target: 'choose' }, { op: 'flip', target: 'last', onlyFace: 'T' }]);
    assert.equal(v.jackpotText, '코인 하나 뒤집기 · 이 코인이 뒷면이면 뒤집기 · 피해 1');
    const pouch = makePouchV2(['BAS_jab', 'UNC_fx76_test', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    let s = startV2(V, CC, { pouch, enemies: ['EN_slime_slot'] });
    s = arrangeHand(s, ['BAS_jab', 'UNC_fx76_test']);
    s = tossAs(V, CC, s, 'k1', 'T').state;
    let r = tossAs(V, CC, s, 'k2', 'J');
    assert.deepEqual(r.state.pending?.options, ['k1'], '고르기 후보는 판 전체에서 잭팟 코인(FX77 면 잠금)을 뺀 것');
    r = V.dispatch(CC, r.state, { type: 'choose', skip: true });
    assert.ok(r.events.some((e) => e.t === 'fizzle' && e.op === 'flip' && e.reason === 'face'), '잭팟인 자기 자신은 뒤집지 않는다');
    assert.equal(r.state.table.find((c) => c.inst === 'k2').face, 'J');
  });
});

describe('FX76 구 세이브·진행 중 런 호환(마이그레이션 없음)', () => {
  test('주머니·판의 코인은 id·강화 플래그·면만 저장한다 — 효과는 매번 데이터에서 읽으므로 새 잭팟 효과가 바로 적용된다', () => {
    const r = twoFaced('J');
    for (const c of r.table) assert.deepEqual(Object.keys(c).sort(), ['face', 'id', 'inst', 'temp']);
    const { run } = V.createRun(C, { seed: 3, speciesId: 'SP_echo', dose: 0 });
    const cards = Array.isArray(run.pouch) ? run.pouch : run.pouch.cards;
    assert.ok(cards.length > 0);
    const keys = new Set(cards.flatMap((c) => Object.keys(c)));
    for (const k of keys) assert.ok(['inst', 'id', 'up', 'merged', 'swapped', 'faceFrom', 'temp'].includes(k), k);
  });
  test('편집 전에 저장된 전투 상태(판에 잭팟 두 얼굴 동전·직전 잭팟 코인)를 JSON 으로 되살려도 정산이 새 규칙대로 돈다', () => {
    const pouch = makePouchV2(['BAS_jab', 'UNC_two_faced', 'BAS_shell', 'BAS_shell', 'BAS_shell']);
    let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
    s = arrangeHand(s, ['BAS_jab', 'UNC_two_faced']);
    s = tossAs(V, C, s, 'k1', 'J').state;
    const saved = JSON.parse(JSON.stringify(s)); // 저장 → 불러오기
    const r = tossAs(V, C, saved, 'k2', 'J');
    assert.ok(!r.events.some((e) => e.t === 'flip'));
    const c = V.dispatch(C, r.state, { type: 'cashout' });
    assert.ok(c.events.some((e) => e.t === 'cashoutEnd'));
  });
});

describe('FX76 표시 — 잭팟이 앞면+뒷면 그대로가 아닌 코인만 ★ 잭팟 줄', () => {
  test('줄 유무 = jackpotEdit 또는 잭팟 분기(FX44), 줄 접두는 "★ 잭팟: "', () => {
    const bad = [];
    for (const c of ALL) {
      const v = C.coinView({ id: c.id, up: { H: 0, T: 0 } });
      const want = V.hasJackpotLine(c);
      if (Boolean(v.jackpotText) !== want) bad.push(`${c.id} 줄 ${JSON.stringify(v.jackpotText)} 기대 ${want}`);
      if (c.jackpotEdit && !v.jackpotFace.custom) bad.push(`${c.id} 편집이 효과를 바꾸지 않음`);
      const row = jackpotRowText(v);
      if (want && !row.startsWith('★ 잭팟: ')) bad.push(`${c.id} 행 ${row}`);
      if (!want && row !== '') bad.push(`${c.id} 행이 있으면 안 됨: ${row}`);
      if ((coinTooltipModel(v, { level: 'basic' }).jackpotText || '') !== v.jackpotText) bad.push(`${c.id} 툴팁 모델`);
    }
    assert.deepEqual(bad, []);
  });
  test('조정된 코인은 jackpotEdit.rule(R1~R4) 로 원칙을 밝힌다 — 그 밖의 코인은 기존 안내(앞·뒤 효과가 둘 다) 그대로', () => {
    const edited = ALL.filter((c) => c.jackpotEdit);
    assert.ok(edited.length >= 30, `편집 ${edited.length}`);
    for (const c of edited) assert.match(c.jackpotEdit.rule ?? '', /^R[1-4](\+R[1-4])*$/, c.id);
    assert.equal(C.coinView({ id: 'CUR_rust_lock', up: { H: 0, T: 0 } }).jackpotText, '효과 없음');
  });
});
