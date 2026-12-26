// 계약 §18.5 coinrender.js(순수, 신규) — ART_BIBLE §5 코인 합성(13프레임 표·엠블럼 사각형·몸체 시트·그리기 목록)과
// 규칙형 에셋 ID(assetIdFor). 구현 모듈: src/client/coinrender.js
//
// [결정·메모] assetIdFor 의 intent/face 매핑은 계약 §18.5·§20#37 표기(vibe→rig, face→heads/tails/edge) 대신
//   **실제 에셋 파일**(assets/icons/: icon_intent_vibe·icon_intent_stun(번개)·icon_face_h/t/e — ART §5.1 메모 ⑦)을 따른다.
//   계약 표기대로면 존재하지 않는 icon_intent_rig·icon_face_heads 를 가리키게 된다. 노드는 계약대로 combat→battle.
//   매핑 근거는 아래 '실제 에셋 존재' 테스트가 파일 시스템으로 확인한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COIN_FRAMES, frameSide, emblemRect, emblemAssetId, bodyAsset, coinDrawList, shadowSize, assetIdFor,
} from '../../src/client/coinrender.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// ART §5.3 표를 손으로 옮긴 것
const FRAMES = [
  { k: 0, theta: 0, side: 'H', faceRy: 15, bandH: 0, bandPos: null, emblem: 'full' },
  { k: 1, theta: 30, side: 'H', faceRy: 13, bandH: 2, bandPos: 'top', emblem: 'squash' },
  { k: 2, theta: 60, side: 'H', faceRy: 8, bandH: 3, bandPos: 'top', emblem: 'dot' },
  { k: 3, theta: 90, side: 'edge', faceRy: 0, bandH: 4, bandPos: 'full', emblem: null },
  { k: 4, theta: 120, side: 'T', faceRy: 8, bandH: 3, bandPos: 'top', emblem: 'dot' },
  { k: 5, theta: 150, side: 'T', faceRy: 13, bandH: 2, bandPos: 'top', emblem: 'squash' },
  { k: 6, theta: 180, side: 'T', faceRy: 15, bandH: 0, bandPos: null, emblem: 'full' },
  { k: 7, theta: 210, side: 'T', faceRy: 13, bandH: 2, bandPos: 'bottom', emblem: 'squash' },
  { k: 8, theta: 240, side: 'T', faceRy: 8, bandH: 3, bandPos: 'bottom', emblem: 'dot' },
  { k: 9, theta: 270, side: 'edge', faceRy: 0, bandH: 4, bandPos: 'full', emblem: null },
  { k: 10, theta: 300, side: 'H', faceRy: 8, bandH: 3, bandPos: 'bottom', emblem: 'dot' },
  { k: 11, theta: 330, side: 'H', faceRy: 13, bandH: 2, bandPos: 'bottom', emblem: 'squash' },
  { k: 12, theta: null, side: 'stand', faceRy: 0, bandH: 0, bandPos: 'sides', emblem: null },
];

// §4.4.1 CoinView(+ up). BAS_jab 앞면 강화 예시.
function view(over = {}) {
  return {
    id: 'BAS_jab', name: '네온 잽', rarity: 'basic', species: null, cost: 1, heads: 50, edge: 2, trip: 1,
    tags: ['strike'], retain: false, vanish: false, merged: false, swapped: false, art: 'coin_bas_jab',
    faces: {
      H: { instant: [], payout: [{ op: 'damage', n: 9 }], text: '피해 9', up: true, from: 'BAS_jab' },
      T: { instant: [], payout: [{ op: 'damage', n: 3 }], text: '피해 3', up: false, from: 'BAS_jab' },
      E: null,
    },
    hasEdgeFace: false, edgeFx: false, up: { H: 1, T: 0 },
    ...over,
  };
}
const plain = () => view({
  faces: {
    H: { instant: [], payout: [{ op: 'damage', n: 6 }], text: '피해 6', up: false, from: 'BAS_jab' },
    T: { instant: [], payout: [{ op: 'damage', n: 3 }], text: '피해 3', up: false, from: 'BAS_jab' },
    E: null,
  },
  up: { H: 0, T: 0 },
});
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

describe('계약 §18.5 COIN_FRAMES — ART §5.3 회전 프레임 표(12 + 세움 1)', () => {
  test('§18.5 13개, 표 전체 일치', () => {
    assert.equal(COIN_FRAMES.length, 13);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(COIN_FRAMES)), FRAMES);
  });

  test('§18.5 계약 예시: COIN_FRAMES[1]·[12]', () => {
    assert.deepStrictEqual({ ...COIN_FRAMES[1] }, { k: 1, theta: 30, side: 'H', faceRy: 13, bandH: 2, bandPos: 'top', emblem: 'squash' });
    assert.deepStrictEqual({ ...COIN_FRAMES[12] }, { k: 12, theta: null, side: 'stand', faceRy: 0, bandH: 0, bandPos: 'sides', emblem: null });
  });

  test('§18.5 / ART §5.3 식 검산: faceRy = round(15|cos θ|), bandH = round(4|sin θ|), θ = 30k (k 0..11)', () => {
    // 부동소수 보정 +1e-9: JS 에서 15·|cos 120°| = 7.4999… 이지만 수학값 7.5 → 8 (표와 같음)
    for (let k = 0; k < 12; k++) {
      const r = (30 * k * Math.PI) / 180;
      assert.equal(COIN_FRAMES[k].theta, 30 * k);
      assert.equal(COIN_FRAMES[k].faceRy, Math.round(15 * Math.abs(Math.cos(r)) + 1e-9), `k=${k}`);
      assert.equal(COIN_FRAMES[k].bandH, Math.round(4 * Math.abs(Math.sin(r)) + 1e-9), `k=${k}`);
    }
  });

  test('§18.5 / ART §5.3 에지 띠 "가까운 쪽": θ∈(0°,180°) 위, (180°,360°) 아래, 0°·180° 없음', () => {
    for (let k = 1; k < 12; k++) {
      if (k === 3 || k === 6 || k === 9) continue;
      assert.equal(COIN_FRAMES[k].bandPos, k < 6 ? 'top' : 'bottom', `k=${k}`);
    }
  });

  test('§18.5 / ART §5.3 압축 0.5 이하(faceRy 8 = 0.53)는 중심 점만: faceRy 15 → full, 13 → squash, 8 → dot, 0 → 없음', () => {
    const by = { 15: 'full', 13: 'squash', 8: 'dot', 0: null };
    for (const f of COIN_FRAMES) assert.equal(f.emblem, by[f.faceRy], `k=${f.k}`);
  });
});

describe('계약 §18.5 frameSide·emblemRect', () => {
  test('§18.5 frameSide: 0,1,2,10,11 → H / 4~8 → T / 3,9 → edge / 12 → stand', () => {
    assert.deepStrictEqual(Array.from({ length: 13 }, (_, k) => frameSide(k)), ['H', 'H', 'H', 'edge', 'T', 'T', 'T', 'T', 'T', 'edge', 'H', 'H', 'stand']);
  });

  test('§18.5 frameSide 는 COIN_FRAMES[k].side 와 같다', () => {
    for (let k = 0; k < 13; k++) assert.equal(frameSide(k), COIN_FRAMES[k].side);
  });

  test('§18.5 emblemRect: full (8,8,16,16) — k 0, 6', () => {
    for (const k of [0, 6]) assert.deepStrictEqual(emblemRect(k), { x: 8, y: 8, w: 16, h: 16 });
  });

  test('§18.5 emblemRect: squash (8,9,16,14) — k 1, 5, 7, 11 (세로만 0.87)', () => {
    for (const k of [1, 5, 7, 11]) assert.deepStrictEqual(emblemRect(k), { x: 8, y: 9, w: 16, h: 14 });
  });

  test('§18.5 emblemRect: dot (15,15,2,2) — k 2, 4, 8, 10', () => {
    for (const k of [2, 4, 8, 10]) assert.deepStrictEqual(emblemRect(k), { x: 15, y: 15, w: 2, h: 2 });
  });

  test('§18.5 emblemRect: 에지·세움 프레임(3, 9, 12) → null', () => {
    for (const k of [3, 9, 12]) assert.equal(emblemRect(k), null);
  });

  test('§18.5 성질: 모든 엠블럼 사각형은 32×32 코인 정중앙(중심 16,16)', () => {
    for (let k = 0; k < 13; k++) {
      const r = emblemRect(k);
      if (!r) continue;
      assert.equal(r.x * 2 + r.w, 32, `k=${k}`);
      assert.equal(r.y * 2 + r.h, 32, `k=${k}`);
    }
  });
});

describe('계약 §18.5 emblemAssetId·bodyAsset', () => {
  test('§18.5 emblemAssetId: "coin_" + 소문자 ID + "_" + 소문자 면 — BAS_jab,H → coin_bas_jab_h', () => {
    assert.equal(emblemAssetId('BAS_jab', 'H'), 'coin_bas_jab_h');
    assert.equal(emblemAssetId('RAR_third_eye', 'T'), 'coin_rar_third_eye_t');
    assert.equal(emblemAssetId('GLM_star_chart', 'H'), 'coin_glm_star_chart_h');
  });

  test('§18.5 / ART §12.1 실제 엠블럼 파일 존재: coin_bas_jab_h/t.png', () => {
    for (const face of ['H', 'T']) assert.ok(fs.existsSync(path.join(REPO, 'assets', 'coins', `${emblemAssetId('BAS_jab', face)}.png`)), face);
  });

  test('§18.5 bodyAsset 기본: {asset:"coin_body", frame:k}', () => {
    assert.deepStrictEqual(bodyAsset(0), { asset: 'coin_body', frame: 0 });
    assert.deepStrictEqual(bodyAsset(5, { edgeFx: false, phase: 3 }), { asset: 'coin_body', frame: 5 });
    assert.deepStrictEqual(bodyAsset(12), { asset: 'coin_body', frame: 12 });
  });

  test('§18.5 / ART §5.2 edgeFx(무지개 에지 띠): coin_body_edge, frame = k + 13 × (phase mod 6)', () => {
    assert.deepStrictEqual(bodyAsset(3, { edgeFx: true }), { asset: 'coin_body_edge', frame: 3 });
    assert.deepStrictEqual(bodyAsset(3, { edgeFx: true, phase: 2 }), { asset: 'coin_body_edge', frame: 29 });
    assert.deepStrictEqual(bodyAsset(12, { edgeFx: true, phase: 5 }), { asset: 'coin_body_edge', frame: 77 });
    assert.deepStrictEqual(bodyAsset(3, { edgeFx: true, phase: 7 }), { asset: 'coin_body_edge', frame: 16 });
  });

  test('§18.5 / ART §5.1 메모 ② coin_body_edge 시트는 13열 × 6행 = 78프레임 → frame ∈ [0, 77]', () => {
    for (let k = 0; k < 13; k++) {
      for (let p = 0; p < 12; p++) {
        const f = bodyAsset(k, { edgeFx: true, phase: p }).frame;
        assert.ok(f >= 0 && f <= 77, `k=${k} p=${p}`);
      }
    }
  });
});

describe('계약 §18.5 coinDrawList — 합성 순서·좌표', () => {
  test('§18.5 앞면 정면(frame 0, 강화 H): 몸체 → 엠블럼 → 강화 링 → + 배지(좌상단)', () => {
    const ops = coinDrawList(view(), { x: 100, y: 200 });
    assert.deepStrictEqual(ops.map((o) => o.kind), ['sprite', 'sprite', 'emblemRing', 'sprite']);
    assert.deepStrictEqual(ops[0], { kind: 'sprite', asset: 'coin_body', frame: 0, x: 100, y: 200, w: 32, h: 32, recolor: null });
    assert.deepStrictEqual(pick(ops[1], ['kind', 'asset', 'x', 'y', 'w', 'h']), { kind: 'sprite', asset: 'coin_bas_jab_h', x: 108, y: 208, w: 16, h: 16 });
    assert.deepStrictEqual(pick(ops[2], ['kind', 'face']), { kind: 'emblemRing', face: 'H' });
    assert.deepStrictEqual(pick(ops[3], ['kind', 'asset', 'x', 'y']), { kind: 'sprite', asset: 'ui_coin_plus', x: 97, y: 197 });
  });

  test('§18.5 뒷면 정면(frame 6): 엠블럼은 faces.T.from 의 _t, 뒷면은 강화가 아니므로 링 없음', () => {
    const ops = coinDrawList(view(), { x: 100, y: 200, frame: 6 });
    assert.deepStrictEqual(ops[0].frame, 6);
    assert.equal(ops[1].asset, 'coin_bas_jab_t');
    assert.ok(!ops.some((o) => o.kind === 'emblemRing'));
  });

  test('§18.5 squash(frame 1): 엠블럼 (x+8, y+9) 16×14 — 세로만 줄임', () => {
    const e = coinDrawList(plain(), { x: 0, y: 0, frame: 1 })[1];
    assert.deepStrictEqual(pick(e, ['kind', 'asset', 'x', 'y', 'w', 'h']), { kind: 'sprite', asset: 'coin_bas_jab_h', x: 8, y: 9, w: 16, h: 14 });
  });

  test('§18.5 dot(frame 2·4·8·10): 엠블럼 스프라이트 대신 {kind:"dot"}', () => {
    for (const frame of [2, 4, 8, 10]) {
      const ops = coinDrawList(plain(), { x: 0, y: 0, frame });
      assert.equal(ops.length, 2, `frame ${frame}`);
      assert.equal(ops[1].kind, 'dot');
      assert.ok(!ops.some((o) => typeof o.asset === 'string' && o.asset.startsWith('coin_bas_jab_')), `frame ${frame}`);
    }
  });

  test('§18.5 에지·세움 프레임(3, 9, 12): 몸체만(엠블럼 없음)', () => {
    for (const frame of [3, 9, 12]) {
      const ops = coinDrawList(plain(), { x: 10, y: 20, frame });
      assert.deepStrictEqual(ops, [{ kind: 'sprite', asset: 'coin_body', frame, x: 10, y: 20, w: 32, h: 32, recolor: null }], `frame ${frame}`);
    }
  });

  test('§18.5 scale 2: 몸체 64×64, 엠블럼 x = x + 8×2', () => {
    const ops = coinDrawList(plain(), { x: 50, y: 60, scale: 2 });
    assert.deepStrictEqual(pick(ops[0], ['w', 'h']), { w: 64, h: 64 });
    assert.equal(ops[1].x, 66);
  });

  test('§18.5 / ART §5.4 selected: 몸체 y −2, 마지막에 {kind:"ring", color:"yellow_3"}', () => {
    const ops = coinDrawList(plain(), { x: 100, y: 200, selected: true });
    assert.equal(ops[0].y, 198);
    assert.deepStrictEqual(pick(ops[ops.length - 1], ['kind', 'color']), { kind: 'ring', color: 'yellow_3' });
  });

  test('§18.5 [해석] selected 일 때 엠블럼도 몸체와 함께 2px 올라간다(엠블럼 y = 몸체 y + 8)', () => {
    const ops = coinDrawList(plain(), { x: 100, y: 200, selected: true });
    assert.equal(ops[1].y, ops[0].y + 8);
  });

  test('§18.5 / ART §5.4 disabled(모조 부족): 몸체 recolor "mauve", 엠블럼은 유지', () => {
    const ops = coinDrawList(plain(), { x: 0, y: 0, disabled: true });
    assert.equal(ops[0].recolor, 'mauve');
    assert.equal(ops[1].asset, 'coin_bas_jab_h');
  });

  test('§18.5 / §20#63 강화 배지: 앞면 좌상단(x−3, y−3), 뒷면 우상단(x+28, y−3), 양면이면 둘 다', () => {
    const both = view({
      faces: { ...view().faces, T: { ...view().faces.T, up: true } },
      up: { H: 1, T: 1 },
    });
    const badges = coinDrawList(both, { x: 100, y: 200 }).filter((o) => o.asset === 'ui_coin_plus').map((o) => [o.x, o.y]);
    assert.deepStrictEqual(badges, [[97, 197], [128, 197]]);
    const onlyT = view({ faces: { ...plain().faces, T: { ...plain().faces.T, up: true } }, up: { H: 0, T: 1 } });
    assert.deepStrictEqual(coinDrawList(onlyT, { x: 100, y: 200 }).filter((o) => o.asset === 'ui_coin_plus').map((o) => [o.x, o.y]), [[128, 197]]);
  });

  test('§18.5 / ART §5.1 spinning(회전 중): 강화 배지 숨김', () => {
    assert.ok(!coinDrawList(view(), { x: 0, y: 0, spinning: true }).some((o) => o.asset === 'ui_coin_plus'));
  });

  test('§18.5 강화 없음: 배지·링 없음 — 몸체+엠블럼 2개', () => {
    assert.equal(coinDrawList(plain(), { x: 0, y: 0 }).length, 2);
  });

  test('§18.5 / §4.4.1 면 교환(faceFrom): faces.H.from = GLM_star_chart → 앞면 엠블럼 coin_glm_star_chart_h', () => {
    const v = plain();
    v.faces.H = { ...v.faces.H, from: 'GLM_star_chart' };
    assert.equal(coinDrawList(v, { x: 0, y: 0 })[1].asset, 'coin_glm_star_chart_h');
  });

  test('§18.5 / ART §5.2 edgeFx 코인: 몸체는 coin_body_edge, frame = k + 13×(rainbowPhase mod 6)', () => {
    const ops = coinDrawList(view({ edgeFx: true, edge: 20 }), { x: 0, y: 0, frame: 3, rainbowPhase: 2 });
    assert.deepStrictEqual(pick(ops[0], ['asset', 'frame']), { asset: 'coin_body_edge', frame: 29 });
  });

  test('§18.5 순서 전체: 몸체 → 엠블럼 → 강화 링 → 선택 링 → 배지(H, T)', () => {
    const both = view({ faces: { ...view().faces, T: { ...view().faces.T, up: true } }, up: { H: 1, T: 1 } });
    const ops = coinDrawList(both, { x: 0, y: 0, selected: true });
    assert.deepStrictEqual(ops.map((o) => (o.kind === 'sprite' ? o.asset : o.kind)), ['coin_body', 'coin_bas_jab_h', 'emblemRing', 'ring', 'ui_coin_plus', 'ui_coin_plus']);
  });

  test('§0.4·§0.5 coinDrawList: view 불변, 결정론, JSON 직렬화', () => {
    const r = assertNotMutated(view(), (v) => assertDeterministic(() => coinDrawList(v, { x: 3, y: 4, frame: 1, selected: true, disabled: true })));
    assertJsonRoundTrip(r);
  });

  test('§18.5 성질: 모든 프레임·배율에서 좌표 정수', () => {
    for (let frame = 0; frame < 13; frame++) {
      for (const scale of [1, 2]) {
        for (const o of coinDrawList(view(), { x: 101, y: 57, frame, scale })) {
          for (const k of ['x', 'y', 'w', 'h']) if (k in o) assert.ok(Number.isInteger(o[k]), `frame ${frame} ${o.kind}.${k}`);
        }
      }
    }
  });
});

describe('계약 §18.5 shadowSize — tosscinema 와 공유(ART §5.3)', () => {
  test('§18.5 shadowSize(0) → 28×6, (72) → 16×3, (24) → 24×5, (200) → 16×3', () => {
    assert.deepStrictEqual(shadowSize(0), { w: 28, h: 6 });
    assert.deepStrictEqual(shadowSize(72), { w: 16, h: 3 });
    assert.deepStrictEqual(shadowSize(24), { w: 24, h: 5 });
    assert.deepStrictEqual(shadowSize(200), { w: 16, h: 3 });
  });

  test('§18.5 tosscinema.shadowSize 와 0..100 에서 같은 값', async () => {
    const tc = await import('../../src/client/tosscinema.js');
    for (let h = 0; h <= 100; h++) assert.deepStrictEqual(shadowSize(h), tc.shadowSize(h), `h=${h}`);
  });

  test('§18.5 성질: 높이가 커질수록 그림자는 작아지거나 같다(단조)', () => {
    for (let h = 1; h <= 80; h++) {
      assert.ok(shadowSize(h).w <= shadowSize(h - 1).w && shadowSize(h).h <= shadowSize(h - 1).h, `h=${h}`);
    }
  });
});

describe('계약 §18.5 assetIdFor — 콘텐츠 art 가 없을 때의 규칙형 ID(ART §12.1)', () => {
  const cases = [
    ['coin', 'BAS_jab', 'coin_bas_jab'],
    ['coin', 'RAR_golden_edge', 'coin_rar_golden_edge'],
    ['species', 'SP_glim', 'species_glim'],
    ['enemy', 'EN_slime_slot', 'alien_slime_slot'],
    ['enemy', 'EL_moon_rabbit', 'alien_moon_rabbit'],
    ['boss', 'BOSS_the_house', 'boss_the_house'],
    ['relic', 'REL_lucky_antenna', 'relic_lucky_antenna'],
    ['item', 'ITM_trip_candy', 'consum_trip_candy'],
    ['event', 'EV_street_flipper', 'event_street_flipper'],
    ['status', 'jinx', 'icon_status_jinx'],
    ['status', 'vulnerable', 'icon_status_vulnerable'],
    ['intent', 'attack', 'icon_intent_attack'],
    ['intent', 'defend', 'icon_intent_defend'],
    ['intent', 'buff', 'icon_intent_buff'],
    ['intent', 'debuff', 'icon_intent_debuff'],
    ['intent', 'summon', 'icon_intent_summon'],
    ['intent', 'unknown', 'icon_intent_unknown'],
    ['intent', 'vibe', 'icon_intent_vibe'],
    ['intent', 'stun', 'icon_intent_stun'],
    ['node', 'combat', 'icon_node_battle'],
    ['node', 'elite', 'icon_node_elite'],
    ['node', 'event', 'icon_node_event'],
    ['node', 'shop', 'icon_node_shop'],
    ['node', 'rest', 'icon_node_rest'],
    ['node', 'boss', 'icon_node_boss'],
    ['face', 'H', 'icon_face_h'],
    ['face', 'T', 'icon_face_t'],
    ['face', 'E', 'icon_face_e'],
  ];
  for (const [kind, id, expected] of cases) {
    test(`§18.5 assetIdFor("${kind}", "${id}") → ${expected}`, () => {
      assert.equal(assetIdFor(kind, id), expected);
    });
  }

  test('§18.5 / §20#36 item 규칙은 실제 data/items.json 의 art 와 같다(consum_<slug>)', () => {
    const items = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'items.json'), 'utf8')).items;
    assert.ok(items.length > 0);
    for (const it of items) assert.equal(assetIdFor('item', it.id), it.art, it.id);
  });

  test('§18.5 species 규칙은 실제 data/species.json 의 sprite 와 같다', () => {
    const sp = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'species.json'), 'utf8')).species;
    for (const s of sp) assert.equal(assetIdFor('species', s.id), s.sprite, s.id);
  });

  test('§18.5 실제 에셋 존재: 모든 intent·node·face·status(일부) 아이콘 ID 의 PNG 가 assets/icons 에 있다', () => {
    const want = [
      ...['attack', 'defend', 'buff', 'debuff', 'summon', 'unknown', 'vibe', 'stun'].map((k) => assetIdFor('intent', k)),
      ...['combat', 'elite', 'event', 'shop', 'rest', 'boss'].map((k) => assetIdFor('node', k)),
      ...['H', 'T', 'E'].map((k) => assetIdFor('face', k)),
      ...['jinx', 'hex', 'tilt', 'glitch', 'blessed'].map((k) => assetIdFor('status', k)),
    ];
    for (const id of want) assert.ok(fs.existsSync(path.join(REPO, 'assets', 'icons', `${id}.png`)), id);
  });

  test('§18.5 결과는 ASSET_ID_RE(^[a-z]+_[a-z0-9_]+$) 를 만족', async () => {
    const { ASSET_ID_RE } = await import('../../src/shared/constants.js');
    for (const [kind, id] of cases) assert.match(assetIdFor(kind, id), ASSET_ID_RE);
  });
});
