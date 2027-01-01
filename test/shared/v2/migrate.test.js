// Rules v2 — 데이터 이전 migrateContentV2(rawV1) → { content, manual, warnings, counts }: §6 변환표를 패턴별로, 면 열기 자동 산정 구간(경계값),
// type 산정, tags 정리, 면 텍스트 재생성 포맷, ID/이름/art/flavor 보존, 실제 데이터 전수 불변식(코인 90·유물 60·소모품 15·
// 적 43·보스 12·이벤트 25·종족 6), 수동 목록 manual[] = REDESIGN §6 기대 집합, 이전 결과로 v2 엔진 퍼저 smoke.
// 근거: REDESIGN_V2 §6.1~§6.8·§4.6(면 텍스트)·§4.7(유형)·§5.2(키워드). 계약: API_CONTRACT_V2 §14·§15, 결정 D3·D10·D21·D23~D25.
import { test, describe, before } from 'node:test';
import { displayHeatFor } from '../../../src/shared/v2/heatdisplay.js';
import assert from 'node:assert/strict';
import { fixtureRaw, hasRealContent, loadRealRaw, assertNotMutated } from '../../helpers/index.js';
import { loadV2, makePouchV2, makeV2Setup, fuzzBattle, checkV2Invariants, seededPicker, walkEffects } from '../../helpers/v2.js';

let V;
describe('Rules v2 · migrate(데이터 이전)', () => {
  before(async () => {
    V = await loadV2();
  });

  // ---------------------------------------------------------------- v1 코인 빌더(v1 문법)
  const d1 = (n, extra = {}) => ({ op: 'damage', n, ...extra });
  const b1 = (n, extra = {}) => ({ op: 'block', n, ...extra });
  const f1 = (o) => ({ text: '옛 문구', ...o });
  function v1coin(id, H, T, extra = {}) {
    return { id, name: `이름 ${id}`, rarity: 'common', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['strike'], faces: { H: f1(H), T: f1(T) }, art: `coin_${id.toLowerCase()}`, flavor: `향 ${id}`, ...extra };
  }
  function migrateWith(coins = [], edit = null) {
    const raw = fixtureRaw();
    raw.coins.coins.push(...coins);
    if (edit) edit(raw);
    return V.migrateContentV2(raw);
  }
  const coinOf = (out, id) => out.content.coins.coins.find((c) => c.id === id);

  describe('§15.3 faceHeatFor — D = Σ n×times×(allEnemies 1.5): ≥9→3, 6~8→2, 1~5→1, 0→0', () => {
    const H = (payout, instant) => ({ payout, instant });
    const cases = [
      ['피해 없음', H([]), 0], ['방어만', H([b1(12)]), 0], ['회복·조작만', H([{ op: 'heal', n: 5 }], [{ op: 'draw', n: 2 }]), 0],
      ['D 1', H([d1(1)]), 1], ['D 5', H([d1(5)]), 1], ['D 6', H([d1(6)]), 2], ['D 8', H([d1(8)]), 2], ['D 9', H([d1(9)]), 3], ['D 20', H([d1(20)]), 3],
      ['3×3 = 9', H([d1(3, { times: 3 })]), 3], ['2×3 = 6', H([d1(2, { times: 3 })]), 2],
      ['모든 적 4 → 6', H([d1(4, { target: 'allEnemies' })]), 2], ['모든 적 3 → 4.5 → 4', H([d1(3, { target: 'allEnemies' })]), 1],
      ['모든 적 6 → 9', H([d1(6, { target: 'allEnemies' })]), 3], ['피해 4 + 피해 2', H([d1(4), d1(2)]), 2],
      ['if 분기 최댓값', H([{ op: 'if', cond: { var: 'trip', op: '>=', value: 3 }, then: [d1(10)], else: [d1(2)] }]), 3],
      ['repeat 2 × 피해 4 = 8', H([{ op: 'repeat', n: 2, effects: [d1(4)] }]), 2],
      ['scale 은 무시(기본 n)', H([d1(0, { scale: { by: 'trip', mul: 2 } })]), 0],
      ['즉시 trip +1 가산', H([d1(6)], [{ op: 'trip', n: 1 }]), 3], ['즉시 trip +1, 피해 없음', H([], [{ op: 'trip', n: 1 }]), 1],
      ['trip +2 · D 9 → 상한 3', H([d1(9)], [{ op: 'trip', n: 2 }]), 3], ['trip −1 은 가산하지 않는다', H([d1(2)], [{ op: 'trip', n: -1 }]), 1],
    ];
    for (const [name, faceDef, want] of cases) test(name, () => assert.equal(V.faceHeatFor(faceDef), want));
    test('coinTrip 2(버섯 북): 피해 3 → 2, 방어 → 1, 피해 9 → 3', () => {
      assert.equal(V.faceHeatFor({ payout: [d1(3)] }, { coinTrip: 2 }), 2);
      assert.equal(V.faceHeatFor({ payout: [b1(5)] }, { coinTrip: 2 }), 1);
      assert.equal(V.faceHeatFor({ payout: [d1(3, { times: 3 })] }, { coinTrip: 2 }), 3);
    });
  });

  describe('§15.2 coinType', () => {
    const C2 = (hHeat, tHeat, hInstant = []) => ({ faces: { H: { heat: hHeat, instant: hInstant, payout: [] }, T: { heat: tHeat, instant: [], payout: [] } } });
    test('양면 🔥0 · instant 에 heat 없음 → safe', () => assert.equal(V.coinType(C2(0, 0)), 'safe'));
    test('어느 면이든 🔥2 이상 → gamble', () => {
      assert.equal(V.coinType(C2(2, 0)), 'gamble');
      assert.equal(V.coinType(C2(0, 3)), 'gamble');
    });
    test('그 외 → prep(🔥1/0, 🔥1/1, 🔥0/0 + instant heat)', () => {
      assert.equal(V.coinType(C2(1, 0)), 'prep');
      assert.equal(V.coinType(C2(1, 1)), 'prep');
      assert.equal(V.coinType(C2(0, 0, [{ op: 'heat', n: 1 }])), 'prep');
    });
    test('데이터에 type 이 있으면 우선', () => assert.equal(V.coinType({ ...C2(3, 3), type: 'safe' }), 'safe'));
  });

  describe('§15.1 faceText — [🔥n ]효과 · 효과 (한 줄, 🔥0 생략)', () => {
    const T = (heat, o = {}) => V.faceTextPlain({ heat, instant: o.instant || [], payout: o.payout || [] });
    test('REDESIGN §4.6 예시', () => {
      assert.equal(T(2, { payout: [d1(6)] }), '🔥2 피해 6');
      assert.equal(T(0, { payout: [b1(6)] }), '방어 6');
      assert.equal(T(3, { payout: [d1(3, { times: 3 })] }), '🔥3 피해 3×3');
      assert.equal(T(0, { instant: [{ op: 'draw', n: 1 }, { op: 'cool', n: 1 }] }), '뽑기 1 · 식히기 1');
      assert.equal(T(1, { payout: [d1(4), { op: 'apply', status: 'weak', n: 1 }] }), '🔥1 피해 4 · 적 약화 1');
      assert.equal(T(0, { instant: [{ op: 'flip', target: 'prev' }] }), '직전 코인 뒤집기');
    });
    test('대상·상태·기타 op 문구', () => {
      assert.equal(T(2, { payout: [d1(4, { target: 'allEnemies' })] }), '🔥2 모든 적 피해 4');
      assert.equal(T(0, { instant: [{ op: 'apply', status: 'blessed', n: 2 }] }), '축복 2');
      assert.equal(T(0, { instant: [{ op: 'apply', status: 'spikes', n: 2, target: 'self' }] }), '가시 2');
      assert.equal(T(0, { instant: [{ op: 'heat', n: 2 }] }), '🔥2');
      assert.equal(T(1, { instant: [{ op: 'clone', target: 'last' }], payout: [d1(3)] }), '🔥1 이 코인 복제 · 피해 3');
      assert.equal(T(0, { payout: [{ op: 'heal', n: 4 }] }), '회복 4');
      assert.equal(T(0, {}), '없음');
      assert.equal(T(1, {}), '🔥1 없음');
    });
    test('scale 은 변수 n 없이: 피해 4+연속×2', () => {
      assert.equal(T(1, { payout: [d1(4, { scale: { by: 'streak', mul: 2 } })] }), '🔥1 피해 4+연속×2');
      assert.equal(T(0, { payout: [d1(0, { scale: { by: 'heat', mul: 2 } })] }), '피해 0+열기×2');
    });
  });

  describe('§14.1 op 변환표 — 패턴별(코인 면 instant/payout, 대상 유지)', () => {
    // [이름, v1 면(H), 기대 v2 H 면의 {instant, payout}]
    const rows = [
      ['trip −2 → cool 2', { instant: [{ op: 'trip', n: -2 }] }, { instant: [{ op: 'cool', n: 2 }], payout: [] }],
      ['apply chill 2 → cool 2', { instant: [{ op: 'apply', status: 'chill', n: 2 }] }, { instant: [{ op: 'cool', n: 2 }], payout: [] }],
      ['apply hype 2(payout) → instant 끝 heat 2 (D21)', { payout: [d1(4), { op: 'apply', status: 'hype', n: 2 }] }, { instant: [{ op: 'heat', n: 2 }], payout: [d1(4)] }],
      ['luck +10 → 축복 1', { instant: [{ op: 'luck', n: 10 }] }, { instant: [{ op: 'apply', status: 'blessed', n: 1 }], payout: [] }],
      ['luck +15 → 축복 2', { instant: [{ op: 'luck', n: 15 }] }, { instant: [{ op: 'apply', status: 'blessed', n: 2 }], payout: [] }],
      ['luck +4 → 축복 1(최소 1)', { instant: [{ op: 'luck', n: 4 }] }, { instant: [{ op: 'apply', status: 'blessed', n: 1 }], payout: [] }],
      ['luck −5 → 징크스 1', { instant: [{ op: 'luck', n: -5 }] }, { instant: [{ op: 'apply', status: 'jinx', n: 1 }], payout: [] }],
      ['luck −25 → 징크스 3', { instant: [{ op: 'luck', n: -25 }] }, { instant: [{ op: 'apply', status: 'jinx', n: 3 }], payout: [] }],
      ['blessed 3 → ceil(3/2) = 2', { instant: [{ op: 'apply', status: 'blessed', n: 3 }] }, { instant: [{ op: 'apply', status: 'blessed', n: 2 }], payout: [] }],
      ['jinx 4 → 2(대상 유지)', { instant: [{ op: 'apply', status: 'jinx', n: 4, target: 'self' }] }, { instant: [{ op: 'apply', status: 'jinx', n: 2, target: 'self' }], payout: [] }],
      ['hex 2 → jinx 2', { instant: [{ op: 'apply', status: 'hex', n: 2 }] }, { instant: [{ op: 'apply', status: 'jinx', n: 2 }], payout: [] }],
      ['glitch 3 → jinx 1', { instant: [{ op: 'apply', status: 'glitch', n: 3 }] }, { instant: [{ op: 'apply', status: 'jinx', n: 1 }], payout: [] }],
      ['tilt 2 → ember 2', { instant: [{ op: 'apply', status: 'tilt', n: 2 }] }, { instant: [{ op: 'apply', status: 'ember', n: 2 }], payout: [] }],
      ['dazed 2 → ember 1', { instant: [{ op: 'apply', status: 'dazed', n: 2, target: 'self' }] }, { instant: [{ op: 'apply', status: 'ember', n: 1, target: 'self' }], payout: [] }],
      ['frail 2 → weak 2', { payout: [{ op: 'apply', status: 'frail', n: 2, target: 'enemy' }] }, { instant: [], payout: [{ op: 'apply', status: 'weak', n: 2, target: 'enemy' }] }],
      ['marked 3 → vulnerable 1', { payout: [{ op: 'apply', status: 'marked', n: 3 }] }, { instant: [], payout: [{ op: 'apply', status: 'vulnerable', n: 1 }] }],
      ['stun 1 → weak 2', { instant: [{ op: 'apply', status: 'stun', n: 1 }] }, { instant: [{ op: 'apply', status: 'weak', n: 2 }], payout: [] }],
      ['regen 2(instant) → payout 앞 heal 2', { instant: [{ op: 'apply', status: 'regen', n: 2, target: 'self' }], payout: [b1(3)] }, { instant: [], payout: [{ op: 'heal', n: 2 }, b1(3)] }],
      ['dexterity 2 → payout block 6', { instant: [{ op: 'apply', status: 'dexterity', n: 2, target: 'self' }] }, { instant: [], payout: [{ op: 'block', n: 6 }] }],
      ['mojo 2 → draw 2', { instant: [{ op: 'mojo', n: 2 }] }, { instant: [{ op: 'draw', n: 2 }], payout: [] }],
      ['calls 1 → draw 1', { instant: [{ op: 'calls', n: 1 }] }, { instant: [{ op: 'draw', n: 1 }], payout: [] }],
      ['retoss prev → flip prev', { instant: [{ op: 'retoss', target: 'prev' }] }, { instant: [{ op: 'flip', target: 'prev' }], payout: [] }],
      ['foresee 3 → draw 1', { instant: [{ op: 'foresee', n: 3 }] }, { instant: [{ op: 'draw', n: 1 }], payout: [] }],
      ['doubleStatus · discard → 삭제', { instant: [{ op: 'discard', n: 1 }], payout: [{ op: 'doubleStatus', status: 'weak' }, b1(2)] }, { instant: [], payout: [b1(2)] }],
      ['if 안쪽도 재귀(조건 trip → heat, then luck → 축복)', { instant: [{ op: 'if', cond: { var: 'trip', op: '>=', value: 3 }, then: [{ op: 'luck', n: 10 }] }] },
        { instant: [{ op: 'if', cond: { var: 'heat', op: '>=', value: 3 }, then: [{ op: 'apply', status: 'blessed', n: 1 }] }], payout: [] }],
      ['조건 edgesOnTable → jackpotsOnTable, pattern E → J', { payout: [{ op: 'if', cond: { all: [{ var: 'edgesOnTable', op: '>=', value: 1 }, { pattern: 'HE' }] }, then: [d1(2)] }] },
        { instant: [], payout: [{ op: 'if', cond: { all: [{ var: 'jackpotsOnTable', op: '>=', value: 1 }, { pattern: 'HJ' }] }, then: [d1(2)] }] }],
      ['scale trip → heat', { payout: [d1(0, { scale: { by: 'trip', mul: 2 } })] }, { instant: [], payout: [d1(0, { scale: { by: 'heat', mul: 2 } })] }],
    ];
    let out;
    before(() => {
      out = migrateWith(rows.map(([, H], i) => v1coin(`COM_mig_${i}`, H, { payout: [b1(1)] }, { tags: ['trick'] })));
    });
    rows.forEach(([name, , want], i) => {
      test(name, () => {
        const c = coinOf(out, `COM_mig_${i}`);
        assert.deepEqual({ instant: c.faces.H.instant || [], payout: c.faces.H.payout || [] }, want);
      });
    });
    test('코인 즉시 trip +n 은 면 열기에 합산되고 op 는 사라진다(D23): 포자 폭탄형', () => {
      const o = migrateWith([v1coin('COM_bombish', { instant: [{ op: 'trip', n: 1 }], payout: [d1(6)] }, { instant: [{ op: 'trip', n: -1 }], payout: [d1(2)] }, { heads: 40 })]);
      const c = coinOf(o, 'COM_bombish');
      assert.equal(c.faces.H.heat, 3);
      assert.deepEqual(c.faces.H.instant || [], []);
      assert.equal(c.faces.T.heat, 1);
      assert.deepEqual(c.faces.T.instant, [{ op: 'cool', n: 1 }]);
      assert.equal(c.faces.H.text, '🔥3 피해 6');
      assert.equal(c.faces.T.text, '🔥1 식히기 1 · 피해 2');
    });
    test('유물·소모품 문맥의 trip +n 은 heat op, 트리거 on edge → jackpot, filter face E → J', () => {
      const o = migrateWith([], (raw) => {
        raw.relics.relics.push({ id: 'REL_mig_a', name: 'a', kind: 'common', text: '트립 +1', art: 'relic_mig_a', triggers: [{ on: 'edge', filter: { face: 'E' }, effects: [{ op: 'trip', n: 1 }] }] });
        raw.items.items.push({ id: 'ITM_mig_a', name: 'a', text: '트립 +2', art: 'item_mig_a', price: 40, target: 'none', effects: [{ op: 'trip', n: 2 }] });
      });
      const r = o.raw.relics.relics.find((x) => x.id === 'REL_mig_a');
      assert.equal(r.triggers[0].on, 'jackpot');
      assert.deepEqual(r.triggers[0].filter, { face: 'J' });
      assert.deepEqual(r.triggers[0].effects, [{ op: 'heat', n: 1 }]);
      assert.deepEqual(o.raw.items.items.find((x) => x.id === 'ITM_mig_a').effects, [{ op: 'heat', n: 2 }]);
      assert.ok(o.warnings.some((w) => w.code === 'TEXT_REVIEW' && w.id === 'REL_mig_a'));
      assert.ok(!r.text.includes('트립'), '용어 치환(트립→열기)');
    });
  });

  describe('§14.2 코인 — 필드·면·type·tags·텍스트', () => {
    let out;
    before(() => {
      out = migrateWith([
        v1coin('COM_t_d5', { payout: [d1(5)] }, { payout: [d1(6)] }),
        v1coin('COM_t_d8', { payout: [d1(8)] }, { payout: [d1(9)] }),
        v1coin('COM_t_drum', { payout: [d1(3, { times: 3 })] }, { payout: [b1(5)] }, { trip: 2, cost: 2, tags: ['strike', 'guard', 'trip'] }),
        v1coin('COM_t_safe', { payout: [b1(6)] }, { payout: [b1(3)] }, { tags: ['guard', 'vision', 'combo'] }),
        v1coin('COM_t_prep', { instant: [{ op: 'mojo', n: 1 }, { op: 'trip', n: -1 }] }, { payout: [d1(3)] }, { tags: ['luck', 'trip'] }),
        v1coin('COM_t_edge', { payout: [d1(6)] }, { payout: [b1(6)] }, { edge: 10, tags: ['strike', 'edge'], faces: { H: f1({ payout: [d1(6)] }), T: f1({ payout: [b1(6)] }), E: f1({ payout: [d1(12)] }) } }),
        v1coin('COM_t_up', { payout: [d1(3)] }, { payout: [b1(3)] }, { up: { H: { payout: [d1(9)], text: '피해 9' }, T: { text: '문구만' }, E: { payout: [d1(1)], text: 'x' }, cost: 0, edge: 5 } }),
        v1coin('COM_t_retain', { payout: [d1(7)] }, { payout: [d1(7)] }, { retain: true }),
        v1coin('COM_t_vision', { instant: [{ op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [{ op: 'luck', n: 5 }] }] }] }, { payout: [b1(3)] }, { tags: ['vision'] }),
        v1coin('COM_t_empty', { payout: [d1(9)] }, {}),
      ]);
    });

    test('면 열기 경계: 피해 5→1, 6→2, 8→2, 9→3', () => {
      assert.deepEqual([coinOf(out, 'COM_t_d5').faces.H.heat, coinOf(out, 'COM_t_d5').faces.T.heat], [1, 2]);
      assert.deepEqual([coinOf(out, 'COM_t_d8').faces.H.heat, coinOf(out, 'COM_t_d8').faces.T.heat], [2, 3]);
    });
    test('trip 2 코인(버섯 북형): 양면 +1 → H 3, T 1', () => {
      const c = coinOf(out, 'COM_t_drum');
      assert.deepEqual([c.faces.H.heat, c.faces.T.heat], [3, 1]);
    });
    test('삭제 필드(cost·trip·edge·retain·faces.E·up.E·up.cost·up.edge) 없음, edge → jackpot', () => {
      for (const c of out.content.coins.coins) {
        for (const k of ['cost', 'trip', 'edge', 'retain']) assert.ok(!(k in c), `${c.id}.${k}`);
        assert.deepEqual(Object.keys(c.faces).sort(), ['H', 'T'], c.id);
        for (const k of Object.keys(c.up || {})) assert.ok(['H', 'T', 'heads'].includes(k), `${c.id}.up.${k}`);
      }
      assert.equal(coinOf(out, 'COM_t_edge').jackpot, 10);
      assert.equal(coinOf(out, 'COM_t_d5').jackpot, 2);
      assert.equal(coinOf(out, 'RAR_golden_edge').jackpot, 20);
    });
    test('강화면도 따로 열기 산정(payout 없는 강화면은 원본 기준), 텍스트 재생성', () => {
      const c = coinOf(out, 'COM_t_up');
      assert.equal(c.up.H.heat, 3);
      assert.equal(c.up.H.text, '🔥3 피해 9');
      assert.equal(c.up.T.heat, 0);
      assert.notEqual(c.up.T.text, '문구만', '사람이 쓴 문구는 버린다');
    });
    test('type: 방어만 → safe, 🔥2+ → gamble, 그 외 → prep', () => {
      assert.equal(coinOf(out, 'COM_t_safe').type, 'safe');
      assert.equal(coinOf(out, 'COM_t_d8').type, 'gamble');
      assert.equal(coinOf(out, 'COM_t_prep').type, 'prep');
      assert.equal(coinOf(out, 'BAS_jab').type, 'gamble');
      assert.equal(coinOf(out, 'BAS_shell').type, 'safe');
    });
    test('tags: strike/guard/trick/combo 만, 비면 ["trick"](D10)', () => {
      assert.deepEqual(coinOf(out, 'COM_t_safe').tags, ['guard', 'combo']);
      assert.deepEqual(coinOf(out, 'COM_t_prep').tags, ['trick']);
      assert.deepEqual(coinOf(out, 'COM_t_edge').tags, ['strike']);
      assert.deepEqual(coinOf(out, 'COM_t_drum').tags, ['strike', 'guard']);
    });
    test('텍스트: 잽 🔥2 피해 6 / 🔥1 피해 3, 강화 🔥3 피해 9, 껍질 방패 6, 빈 면 없음', () => {
      const jab = coinOf(out, 'BAS_jab');
      assert.equal(jab.faces.H.text, '🔥2 피해 6');
      assert.equal(jab.faces.T.text, '🔥1 피해 3');
      assert.equal(jab.up.H.text, '🔥3 피해 9');
      assert.equal(coinOf(out, 'BAS_shell').faces.H.text, '방어 6');
      assert.equal(coinOf(out, 'COM_t_empty').faces.T.text, '없음');
      assert.equal(coinOf(out, 'COM_t_prep').faces.H.text, '뽑기 1 · 식히기 1');
    });
    test('ID·이름·art·flavor·rarity·species·heads 보존', () => {
      const raw = fixtureRaw();
      for (const c1 of raw.coins.coins) {
        const c2 = coinOf(out, c1.id);
        for (const k of ['id', 'name', 'art', 'rarity', 'species', 'heads', 'unlock', 'flavor']) assert.deepEqual(c2[k], c1[k], `${c1.id}.${k}`);
      }
      assert.equal(coinOf(out, 'COM_t_d5').flavor, '향 COM_t_d5');
    });
    test('수동 규칙: 보유(retain)·비전 코인 → manual[] (reason retain·vision), 종족 전부', () => {
      const has = (kind, id, reason) => out.manual.some((m) => m.kind === kind && m.id === id && (!reason || m.reason === reason));
      assert.ok(has('coins', 'COM_t_retain', 'retain'));
      assert.ok(has('coins', 'COM_t_vision', 'vision'));
      assert.ok(has('coins', 'RAR_third_eye', 'vision'));
      assert.ok(has('species', 'SP_glim', 'species'));
      assert.ok(!has('coins', 'COM_t_d5'));
      for (const m of out.manual) assert.deepEqual(Object.keys(m).sort(), ['id', 'kind', 'reason']);
    });
    test('수동 코인도 엔진이 돌 수 있게 자동 대체값을 넣는다: 이전 결과 validateContent ok', () => {
      const v = V.validateContent(out.content);
      assert.deepEqual(v.errors, []);
      assert.ok(!JSON.stringify(coinOf(out, 'COM_t_vision')).includes('"vision"'));
    });
    test('결정론·입력 불변·throw 하지 않음', () => {
      const raw = fixtureRaw();
      const a = assertNotMutated(raw, (r) => V.migrateContentV2(r));
      assert.deepEqual(V.migrateContentV2(fixtureRaw()), a);
      assert.throws(() => V.migrateContentV2(null), { code: 'BAD_ARG' });
    });
  });

  describe('§14.3 수정자 키 변환', () => {
    test('REDESIGN §6.3 표(픽스처 유물·종족)', () => {
      const out = migrateWith([], (raw) => {
        const add = (id, modifiers) => raw.relics.relics.push({ id, name: id, kind: 'common', text: '시험', art: `relic_${id.slice(4).toLowerCase()}`, modifiers });
        add('REL_m_a', { luckBase: 5, tripSafe: -1, mojoPerTurn: 1 });
        add('REL_m_b', { tripMulBonus: 3, edgeBonus: 15, headsBonus: -10 });
        add('REL_m_c', { luckPerTurn: 5, firstTurnMojo: 1, mergedEdgeBonus: 5 });
        add('REL_m_d', { noTrip: true, tiltImmune: true, ignoreFirstVibe: true, vibeReveal: true, payoutBonus: 1, maxHp: -10 });
        add('REL_m_e', { drawPerTurn: 2, mojoPerTurn: -1, bustDamagePct: 200, keepBlockPct: 25 });
      });
      const m = (id) => out.content.relics.relics.find((r) => r.id === id).modifiers;
      assert.deepEqual(m('REL_m_a'), { headsBonus: 5, safeHeat: -1, drawPerTurn: 1 });
      assert.deepEqual(m('REL_m_b'), { multBonus: 30, jackpotBonus: 15, headsBonus: -10 });
      assert.deepEqual(m('REL_m_c'), { headsBonus: 5, firstTurnDraw: 1, jackpotBonus: 5 });
      assert.deepEqual(m('REL_m_d'), { noHeat: true, emberImmune: true, ignoreFirstJinx: true, hinderReveal: true, payoutBonus: 1, maxHp: -10 });
      assert.deepEqual(m('REL_m_e'), { drawPerTurn: 1, bustDamagePct: 200, keepBlockPct: 25 });
      assert.deepEqual(out.content.species.species.find((s) => s.id === 'SP_glim').modifiers, { headsBonus: 10 }, '글림: luckBase 10 → headsBonus 10, calls 삭제');
      assert.ok(out.warnings.some((w) => w.code === 'DROPPED_MODIFIER' && w.id === 'SP_glim'));
    });
  });

  // ---------------------------------------------------------------- 실제 데이터 전수
  const real = hasRealContent();
  describe('실제 data/*.json 전수 이전', { skip: real ? false : 'data/*.json 없음' }, () => {
    let raw1;
    let out;
    let raw2;
    before(() => {
      raw1 = loadRealRaw();
      out = V.migrateContentV2(raw1);
      raw2 = out.content;
    });

    test('수량 보존: 코인 90 · 유물 60 · 소모품 15 · 적 43 · 보스 12 · 이벤트 25 · 종족 6 (D24)', () => {
      const n = (r) => ({
        coins: r.coins.coins.length, relics: r.relics.relics.length, items: r.items.items.length, enemies: r.enemies.enemies.length,
        bosses: r.bosses.bosses.length, events: r.events.events.length, species: r.species.species.length,
      });
      assert.deepEqual(n(raw2), n(raw1));
      assert.deepEqual(n(raw2), { coins: 90, relics: 60, items: 15, enemies: 43, bosses: 12, events: 25, species: 6 });
      assert.deepEqual(out.counts, n(raw1));
    });

    test('validateContent(이전 결과) — errors 0', () => {
      const v = V.validateContent(raw2);
      assert.deepEqual(v.errors, [], JSON.stringify(v.errors.slice(0, 5)));
      assert.equal(v.ok, true);
      V.createContent(raw2);
    });

    test('모든 코인: H/T 양면, 열기 정수 0..3(강화면 포함), jackpot 0..50, type = coinType, tags ⊂ v2 TAGS(1~3)', () => {
      for (const c of raw2.coins.coins) {
        assert.deepEqual(Object.keys(c.faces).sort(), ['H', 'T'], c.id);
        const faces = [c.faces.H, c.faces.T, ...Object.entries(c.up || {}).filter(([k]) => k === 'H' || k === 'T').map(([, f]) => f)];
        for (const f of faces) assert.ok(Number.isInteger(f.heat) && f.heat >= 0 && f.heat <= 3, `${c.id} heat ${f.heat}`);
        assert.ok(Number.isInteger(c.jackpot) && c.jackpot >= 0 && c.jackpot <= 50, `${c.id} jackpot`);
        assert.equal(c.type, V.coinType({ faces: c.faces }), `${c.id} type`);
        assert.ok(c.tags.length >= 1 && c.tags.length <= 3 && c.tags.every((t) => V.TAGS.includes(t)), `${c.id} tags ${c.tags}`);
        for (const k of ['cost', 'trip', 'edge', 'retain']) assert.ok(!(k in c), `${c.id}.${k}`);
      }
    });

    test('ID·이름·art·flavor 보존(코인·유물·소모품·적·보스·이벤트·종족)', () => {
      for (const file of ['coins', 'relics', 'items', 'enemies', 'bosses', 'events', 'species']) {
        const a = raw1[file][file];
        const b = raw2[file][file];
        assert.deepEqual(b.map((x) => x.id), a.map((x) => x.id), file);
        a.forEach((x, i) => {
          for (const k of ['name', 'art', 'flavor', 'sprite', 'portrait', 'lines', 'party']) {
            if (k in x) assert.deepEqual(b[i][k], x[k], `${file} ${x.id}.${k}`);
          }
        });
      }
    });

    test('모든 효과 op 가 v2 DSL 에 있고(삭제 op 0), apply 상태·트리거 on·수정자 키·상태 키가 v2 목록 안', () => {
      const bad = [];
      const chk = (where, effects) => walkEffects(effects, (e) => {
        if (!(e.op in V.OPS)) bad.push(`${where}: op ${e.op}`);
        if (V.REMOVED_OPS.includes(e.op)) bad.push(`${where}: 삭제 op ${e.op}`);
        if (e.op === 'apply' && !V.STATUS_KEYS.includes(e.status)) bad.push(`${where}: 상태 ${e.status}`);
        if (e.op === 'nextCombat' && !V.STATUS_KEYS.includes(e.status)) bad.push(`${where}: nextCombat ${e.status}`);
        if (e.op === 'combat') for (const k of Object.keys(e.playerStatus || {})) if (!V.STATUS_KEYS.includes(k)) bad.push(`${where}: playerStatus ${k}`);
        if (e.op === 'modifier' && !V.MODIFIER_KEYS.includes(e.key)) bad.push(`${where}: modifier ${e.key}`);
      });
      const trig = (where, ts) => (ts || []).forEach((t, i) => {
        if (!(t.on in V.TRIGGER_EVENTS)) bad.push(`${where}.triggers[${i}].on ${t.on}`);
        chk(`${where}.triggers[${i}]`, t.effects);
      });
      const mods = (where, m) => Object.keys(m || {}).forEach((k) => { if (!V.MODIFIER_KEYS.includes(k)) bad.push(`${where}: 수정자 ${k}`); });
      for (const c of raw2.coins.coins) {
        for (const [k, f] of Object.entries({ ...c.faces, ...Object.fromEntries(Object.entries(c.up || {}).filter(([x]) => x !== 'heads').map(([x, f]) => [`up${x}`, f])) })) {
          chk(`${c.id}.${k}.instant`, f.instant);
          chk(`${c.id}.${k}.payout`, f.payout);
        }
      }
      for (const r of raw2.relics.relics) { trig(r.id, r.triggers); mods(r.id, r.modifiers); if (r.manual) chk(`${r.id}.manual`, r.manual.effects); }
      for (const it of raw2.items.items) chk(it.id, it.effects);
      for (const e of [...raw2.enemies.enemies, ...raw2.bosses.bosses]) {
        for (const [mid, m] of Object.entries(e.moves)) chk(`${e.id}.${mid}`, m.effects);
        trig(e.id, e.triggers);
        for (const s of e.immune || []) if (!V.STATUS_KEYS.includes(s)) bad.push(`${e.id}: immune ${s}`);
      }
      for (const ev of raw2.events.events) for (const [i, ch] of ev.choices.entries()) {
        chk(`${ev.id}[${i}]`, ch.effects);
        if (ch.chance) { chk(`${ev.id}[${i}].chance`, ch.chance.effects); chk(`${ev.id}[${i}].else`, ch.chance.else); }
      }
      for (const sp of raw2.species.species) { trig(sp.id, sp.triggers); mods(sp.id, sp.modifiers); }
      for (const d of raw2.acts.doses || []) mods(`dose ${d.n}`, d.modifiers);
      assert.deepEqual(bad, []);
    });

    test('수동 목록 manual[] = MANUAL_EXPECTED = REDESIGN §6 기대 집합(코인 10·유물 7·소모품 1·적 1+보스 2·이벤트 4·종족 6 = 31, D3)', () => {
      const EXPECTED = {
        coins: ['GLM_oracle_eye', 'UNC_prophecy', 'COM_call_card', 'COM_peek_lens', 'RAR_third_eye', 'UNC_insurance_chip', 'UNC_safety_net', 'RAR_house_key', 'RAR_dealer_glove', 'RAR_infinity_coin'],
        relics: ['REL_callers_ring', 'REL_prophets_tongue', 'REL_double_or_nothing', 'REL_pair_pin', 'REL_crystal_ball', 'REL_infinite_bag', 'REL_monks_calm'],
        items: ['ITM_oracle_lens'],
        enemies: ['EL_sand_sphinx'],
        bosses: ['BOSS_bishop_404', 'BOSS_the_house'],
        events: ['EV_tarot_slug', 'EV_vending_alien', 'EV_zen_garden', 'EV_mirror_booth'], // 모래 점쟁이는 v1 에서 보스 공개(지도가 이미 보여 줌)·예지를 빼 자동 변환 대상이 됨,
        species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'],
      };
      const norm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()]));
      assert.deepEqual(norm(V.MANUAL_EXPECTED), norm(EXPECTED));
      const got = {};
      for (const m of out.manual) (got[m.kind] ||= []).push(m.id);
      assert.deepEqual(norm(got), norm(EXPECTED));
      assert.equal(out.manual.length, 31);
      assert.equal(new Set(out.manual.map((m) => `${m.kind}:${m.id}`)).size, 31, '중복 없음');
    });

    test('경고: 콜·예지 자동 변환(IDENTITY_REVIEW) · 도달 불가 업적(UNREACHABLE_ACH)', () => {
      const w = (code) => new Set(out.warnings.filter((x) => x.code === code).map((x) => x.id));
      for (const id of ['GLM_star_chart', 'GLM_fortune_dart', 'RAR_fate_dial', 'ITM_call_token']) assert.ok(w('IDENTITY_REVIEW').has(id), id);
      for (const id of ['ACH_trip_12', 'ACH_call_10', 'ACH_call_streak', 'ACH_luck_60', 'ACH_luck_m60']) assert.ok(w('UNREACHABLE_ACH').has(id), id);
      for (const x of out.warnings) for (const k of ['code', 'kind', 'id', 'msg']) assert.ok(k in x, `warning.${k}`);
    });

    test('면 텍스트: 한 줄, 🔥0 없음, 🔥n 접두 = 면 열기, 변수 기호 없음, 24자 초과면 TEXT_LONG 경고', () => {
      const longIds = new Set(out.warnings.filter((x) => x.code === 'TEXT_LONG').map((x) => x.id));
      for (const c of raw2.coins.coins) {
        const faces = [['H', c.faces.H], ['T', c.faces.T], ...['H', 'T'].filter((k) => c.up && c.up[k]).map((k) => [`up${k}`, c.up[k]])];
        for (const [k, f] of faces) {
          const t = f.text;
          assert.equal(typeof t, 'string', `${c.id}.${k}`);
          assert.ok(t.length > 0 && !/[\n\r]/.test(t), `${c.id}.${k} 한 줄: ${t}`);
          assert.ok(!t.includes('🔥0'), `${c.id}.${k}: ${t}`);
          const dh = displayHeatFor(f); // FX82: 접두 = 면 열기 + 무조건 즉시 heat op 합
          if (dh > 0) assert.ok(t === `🔥${dh}` || t.startsWith(`🔥${dh} `), `${c.id}.${k} 열기 ${dh}: ${t}`);
          else assert.ok(!t.replace(/혹은 🔥\d+/u, '').includes('🔥'), `${c.id}.${k}: ${t}`);
          assert.ok(!/(^|[\s(+×÷])[nNxX]($|[\s)·])/.test(t), `${c.id}.${k} 변수 기호: ${t}`);
          if ([...t].length > 24) assert.ok(longIds.has(c.id), `${c.id}.${k} ${[...t].length}자인데 TEXT_LONG 경고 없음`);
        }
      }
    });

    test('대표 변환: 포자 폭탄 🔥3/🔥1 · 버섯 북 🔥3/🔥1 · 납 조각 T 🔥1 징크스 1 · 배드 바이브 불씨 1 / 징크스 1 · 황금 가장자리 잭팟 20', () => {
      const c = (id) => raw2.coins.coins.find((x) => x.id === id);
      assert.deepEqual([c('MOG_spore_bomb').faces.H.heat, c('MOG_spore_bomb').faces.T.heat], [3, 1]);
      assert.deepEqual(c('MOG_spore_bomb').faces.T.instant, [{ op: 'cool', n: 1 }]);
      assert.deepEqual([c('MOG_mushroom_drum').faces.H.heat, c('MOG_mushroom_drum').faces.T.heat], [3, 1]);
      assert.equal(c('CUR_lead_slug').faces.T.text, '🔥1 징크스 1');
      assert.equal(c('CUR_bad_vibe').faces.H.text, '불씨 1');
      assert.equal(c('CUR_bad_vibe').faces.T.text, '징크스 1');
      assert.equal(c('RAR_golden_edge').jackpot, 20);
      assert.equal(c('BAS_jab').faces.H.text, '🔥2 피해 6');
    });

    test('유물·종족·적 대표 변환', () => {
      const r = (id) => raw2.relics.relics.find((x) => x.id === id);
      assert.deepEqual(r('REL_hot_sauce').modifiers, { multBonus: 10 });
      assert.deepEqual(r('REL_blood_chips').modifiers, { multBonus: 30 });
      assert.deepEqual(r('REL_chill_stone').modifiers, { safeHeat: 1 });
      assert.deepEqual(r('REL_mojo_jar').modifiers, { drawPerTurn: 1, safeHeat: -1 });
      assert.deepEqual(r('REL_edge_lord').modifiers, { jackpotBonus: 15, headsBonus: -10 });
      assert.equal(r('REL_monks_calm').modifiers.noHeat, true);
      const sp = (id) => raw2.species.species.find((x) => x.id === id);
      assert.deepEqual(sp('SP_moog').modifiers, { safeHeat: 1, bustDamagePct: 0, multBonus: -10 });
      assert.deepEqual(sp('SP_null').modifiers, { headsBonus: -20, tailsBonus: 2 });
      const house = raw2.bosses.bosses.find((x) => x.id === 'BOSS_the_house');
      assert.ok(house.triggers.some((t) => t.on === 'playerJackpot'));
      assert.ok(!(house.immune || []).includes('stun'));
    });

    test('smoke: 이전 결과로 v2 엔진 무작위 퍼저 60판(종족 시작 주머니·무작위 코인·무작위 유물·막별 인카운터) — 오류 없음', () => {
      const C = V.createContent(raw2);
      const pick = seededPicker(606);
      const coinIds = raw2.coins.coins.map((c) => c.id);
      const relicIds = raw2.relics.relics.filter((r) => r.kind !== 'starter').map((r) => r.id);
      const species = raw2.species.species;
      for (let n = 0; n < 60; n++) {
        const sp = species[n % species.length];
        const starter = sp.pouch.flatMap((p) => Array(p.count).fill(p.id));
        const ids = n % 2 ? starter : Array.from({ length: 10 }, () => pick.pick(coinIds));
        const act = 1 + (n % 4);
        const enc = C.getEncounters(act);
        const group = pick.pick([...enc.weak, ...enc.strong, ...enc.elite, [enc.boss[0]]].filter((g) => g && g.length));
        const relics = [sp.relic, ...new Set(Array.from({ length: pick.int(4) }, () => pick.pick(relicIds)))];
        const setup = makeV2Setup({ seed: 900 + n, speciesId: sp.id, player: { hp: sp.maxHp, maxHp: sp.maxHp }, pouch: makePouchV2(ids), enemies: group, relics, kind: group[0].startsWith('BOSS_') ? 'boss' : group[0].startsWith('EL_') ? 'elite' : 'normal' });
        fuzzBattle(V, C, setup, 1300 + n, {
          maxActions: 120,
          onStep(st, action) {
            const errs = checkV2Invariants(st);
            assert.deepEqual(errs, [], `smoke ${n} ${sp.id} ${JSON.stringify(action)}`);
          },
        });
      }
    });
  });
});
