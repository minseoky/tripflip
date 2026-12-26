// 계약 §18.4 palettecycle.js(순수, 신규) — ART_BIBLE §6.4 팔레트 사이클링(속도·트립 게이지 단계 배율·상한·역방향·효과 줄이기)과
// §11.1 점멸 안전 한도(어떤 영역도 초당 3회 초과 점멸 금지: |ΔL*| ≥ 20 전환 ≤ 6회/초, 넓은 면 bg_deep 은 큰 전환 0).
// 그룹 색은 실제 palette/trip32_ramps.json 의 cycle, 명도는 palette/trip32.hex 를 테스트 안에서 직접 CIE L* 로 변환한다(구현과 독립).
// 구현 모듈: src/client/palettecycle.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CYCLE_SPEC, STAGE_QUARTERS, makeCycles, gaugeStage, createClock, tickClock, cycleStep, cycleLut, rainbowIndex,
} from '../../src/client/palettecycle.js';
import { DEFAULT_CONSTANTS } from '../../src/shared/constants.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAMPS = JSON.parse(fs.readFileSync(path.join(REPO, 'palette', 'trip32_ramps.json'), 'utf8'));
const HEX = fs.readFileSync(path.join(REPO, 'palette', 'trip32.hex'), 'utf8').split(/\s+/).filter(Boolean);

// sRGB → CIE L*(D65). 예: magenta_3 #ff4fd8 ≈ 63.2, violet_3 #a673ff ≈ 59.5, cyan_3 #34f0ff ≈ 87.1, lime_3 #a4f52a ≈ 88.6
function lstar(hex) {
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const n = parseInt(hex.replace('#', ''), 16);
  const Y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
}
const L = (idx) => lstar(HEX[idx]);

const CYCLES = () => makeCycles(RAMPS);
const ID32 = Array.from({ length: 32 }, (_, i) => i);
const clockOf = (bg_glow = 0, bg_deep = 0, rainbow = 0) => ({ bg_glow, bg_deep, rainbow });

describe('계약 §18.4 상수·makeCycles', () => {
  test('§18.4 / ART §6.4 CYCLE_SPEC: bg_glow 10틱/단계(6단계/초)·상한 ×2, bg_deep 30틱(2단계/초)·×2, rainbow 10틱·×1', () => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(CYCLE_SPEC)), {
      bg_glow: { ticksPerStep: 10, maxMul: 2 }, bg_deep: { ticksPerStep: 30, maxMul: 2 }, rainbow: { ticksPerStep: 10, maxMul: 1 },
    });
  });

  test('§18.4 / ART §6.4 STAGE_QUARTERS [4,5,6,8] = 게이지 단계 0~3 의 속도 배율 1/1.25/1.5/2 (1/4 단위)', () => {
    assert.deepStrictEqual([...STAGE_QUARTERS], [4, 5, 6, 8]);
  });

  test('§18.4 makeCycles(실제 trip32_ramps.json): colors = ramps.cycle[group] + 스펙', () => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(CYCLES())), {
      bg_glow: { colors: [9, 20, 13, 17], ticksPerStep: 10, maxMul: 2 },
      bg_deep: { colors: [2, 3, 4, 3], ticksPerStep: 30, maxMul: 2 },
      rainbow: { colors: [9, 24, 27, 17, 13, 20], ticksPerStep: 10, maxMul: 1 },
    });
  });

  test('§18.4 makeCycles 는 ramps 를 변경하지 않고 결과는 JSON 직렬화 가능', () => {
    assertJsonRoundTrip(assertNotMutated(RAMPS, (r) => makeCycles(r)));
  });

  test('§18.4 makeCycles: 다른 ramps 의 cycle 색을 그대로 쓴다', () => {
    const r = structuredClone(RAMPS);
    r.cycle.bg_glow = [1, 2, 3];
    assert.deepStrictEqual([...makeCycles(r).bg_glow.colors], [1, 2, 3]);
  });
});

describe('계약 §18.4 gaugeStage — 트립 게이지 단계(RULES §8.2 bustChance)', () => {
  const cases = [
    [0, 4, 0, 'trip 0'],
    [3, 4, 0, 'trip < safe'],
    [4, 4, 1, 'trip = safe (아직 0%, 경계 단계 1)'],
    [5, 4, 2, 'p 20'],
    [6, 4, 2, 'p 40 (≤ 40 경계)'],
    [7, 4, 3, 'p 60'],
    [12, 4, 3, 'p 95(상한)'],
    [6, 6, 1, 'safe 6 에서 trip 6'],
    [5, 6, 0, 'safe 6 에서 trip 5'],
    [0, 0, 0, 'safe 0·trip 0 (trip > 0 아님)'],
    [1, 0, 2, 'safe 0·trip 1 → p 20'],
    [3, 2, 2, '틸트로 safe 2, trip 3 → p 20 (E20)'],
  ];
  for (const [trip, safe, stage, label] of cases) {
    test(`§18.4 gaugeStage(${trip}, ${safe}) → ${stage} — ${label}`, () => {
      assert.equal(gaugeStage(trip, safe), stage);
    });
  }

  test('§18.4 K 주입: BUST_STEP 10 이면 trip 7·safe 4 → p 30 → 단계 2 (기본 상수로는 3)', () => {
    assert.equal(gaugeStage(7, 4), 3);
    assert.equal(gaugeStage(7, 4, { ...DEFAULT_CONSTANTS, BUST_STEP: 10 }), 2);
  });

  test('§18.4 성질: trip 증가에 대해 단계는 감소하지 않는다(safe 0..6, trip 0..12)', () => {
    for (let safe = 0; safe <= 6; safe++) {
      for (let trip = 1; trip <= 12; trip++) assert.ok(gaugeStage(trip, safe) >= gaugeStage(trip - 1, safe), `safe ${safe} trip ${trip}`);
    }
  });
});

describe('계약 §18.4 createClock·tickClock — 위상(1/4틱 단위 정수)', () => {
  test('§18.4 createClock → {bg_glow:0, bg_deep:0, rainbow:0}', () => {
    assert.deepStrictEqual(createClock(), { bg_glow: 0, bg_deep: 0, rainbow: 0 });
  });

  test('§18.4 단계 0, 1틱 → 모든 그룹 +4', () => {
    assert.deepStrictEqual(tickClock(createClock(), CYCLES()), { bg_glow: 4, bg_deep: 4, rainbow: 4 });
  });

  test('§18.4 단계 1(×1.25) → +5, 단 rainbow(maxMul 1)는 min(5, 4) = 4', () => {
    assert.deepStrictEqual(tickClock(createClock(), CYCLES(), { stage: 1 }), { bg_glow: 5, bg_deep: 5, rainbow: 4 });
  });

  test('§18.4 단계 2(×1.5) → +6, rainbow 4', () => {
    assert.deepStrictEqual(tickClock(createClock(), CYCLES(), { stage: 2 }), { bg_glow: 6, bg_deep: 6, rainbow: 4 });
  });

  test('§18.4 / ART §6.4 단계 3(×2) → +8 = 상한 4×maxMul(2), rainbow 는 상한 ×1 이라 4', () => {
    assert.deepStrictEqual(tickClock(createClock(), CYCLES(), { stage: 3 }), { bg_glow: 8, bg_deep: 8, rainbow: 4 });
  });

  test('§18.4 ticks 인자: 단계 3, 10틱 → +80/+80/+40, 기존 위상에 더한다', () => {
    assert.deepStrictEqual(tickClock(clockOf(1, 2, 3), CYCLES(), { ticks: 10, stage: 3 }), { bg_glow: 81, bg_deep: 82, rainbow: 43 });
  });

  test('§18.4 / ART §6.4 reduceFx: 위상 그대로(사이클 정지)', () => {
    assert.deepStrictEqual(tickClock(clockOf(7, 8, 9), CYCLES(), { ticks: 100, stage: 3, reduceFx: true }), clockOf(7, 8, 9));
  });

  test('§18.4 / §0.5 tickClock 은 새 객체를 반환하고 입력 clock·cycles 를 변경하지 않는다', () => {
    const c = createClock();
    const cy = CYCLES();
    const next = assertNotMutated({ c, cy }, (x) => tickClock(x.c, x.cy, { ticks: 3, stage: 2 }));
    assert.notEqual(next, c);
    assert.deepStrictEqual(c, { bg_glow: 0, bg_deep: 0, rainbow: 0 });
  });

  test('§18.4 위상은 정수로 유지(1/4틱 단위라 부동소수 누적 없음)', () => {
    let c = createClock();
    const cy = CYCLES();
    for (let i = 0; i < 600; i++) c = tickClock(c, cy, { stage: i % 4 });
    for (const v of Object.values(c)) assert.ok(Number.isInteger(v), String(v));
  });
});

describe('계약 §18.4 cycleStep — floor(phase / (4×ticksPerStep)) mod n', () => {
  test('§18.4 bg_glow(10틱, 4색): phase 0 → 0, 39 → 0, 40 → 1, 159 → 3, 160 → 0, 200 → 1', () => {
    const g = CYCLES().bg_glow;
    assert.deepStrictEqual([0, 39, 40, 159, 160, 200].map((p) => cycleStep(g, p)), [0, 0, 1, 3, 0, 1]);
  });

  test('§18.4 bg_deep(30틱, 4항목): phase 119 → 0, 120 → 1, 360 → 3, 480 → 0', () => {
    const g = CYCLES().bg_deep;
    assert.deepStrictEqual([119, 120, 360, 480].map((p) => cycleStep(g, p)), [0, 1, 3, 0]);
  });

  test('§18.4 rainbow(10틱, 6색): phase 40·k → k mod 6 (k = 0..7)', () => {
    const g = CYCLES().rainbow;
    assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => cycleStep(g, 40 * k)), [0, 1, 2, 3, 4, 5, 0, 1]);
  });
});

// 1초(60틱) 동안 단계가 몇 번 바뀌는지(시작 위상 0)
function stepsPerSecond(group, stage) {
  const cy = CYCLES();
  let c = createClock();
  let changes = 0;
  let prev = cycleStep(cy[group], c[group]);
  for (let t = 0; t < 60; t++) {
    c = tickClock(c, cy, { stage });
    const s = cycleStep(cy[group], c[group]);
    if (s !== prev) changes++;
    prev = s;
  }
  return changes;
}

describe('계약 §18.4 / ART §6.4 실제 속도(단계/초)', () => {
  test('§6.4 단계 0: bg_glow 6, bg_deep 2, rainbow 6 단계/초', () => {
    assert.deepStrictEqual(['bg_glow', 'bg_deep', 'rainbow'].map((g) => stepsPerSecond(g, 0)), [6, 2, 6]);
  });

  test('§6.4 단계 3(배드 트립 임박 ×2): bg_glow 12(선에만), bg_deep 4(넓은 면 상한), rainbow 6(상한 ×1)', () => {
    assert.deepStrictEqual(['bg_glow', 'bg_deep', 'rainbow'].map((g) => stepsPerSecond(g, 3)), [12, 4, 6]);
  });

  test('§6.4 성질: 어떤 단계에서도 bg_glow ≤ 12, bg_deep ≤ 4, rainbow ≤ 6 단계/초', () => {
    for (const stage of [0, 1, 2, 3]) {
      assert.ok(stepsPerSecond('bg_glow', stage) <= 12, `bg_glow s${stage}`);
      assert.ok(stepsPerSecond('bg_deep', stage) <= 4, `bg_deep s${stage}`);
      assert.ok(stepsPerSecond('rainbow', stage) <= 6, `rainbow s${stage}`);
    }
  });
});

describe('계약 §18.4 cycleLut — 32항목 LUT', () => {
  test('§18.4 시작 위상(전부 0) → 항등 [0..31]', () => {
    const lut = cycleLut(CYCLES(), createClock());
    assert.equal(lut.length, 32);
    assert.deepStrictEqual(Array.from(lut), ID32);
  });

  test('§18.4 bg_glow 1단계(phase 40): 9→20, 20→13, 13→17, 17→9, 나머지 항등', () => {
    const exp = [...ID32];
    exp[9] = 20; exp[20] = 13; exp[13] = 17; exp[17] = 9;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(40, 0, 0))), exp);
  });

  test('§18.4 bg_deep 은 "첫 등장 위치" 기준(2@0, 3@1, 4@2 — 3@3 은 중복이라 건너뜀): s=1 → 2→3, 3→4, 4→3', () => {
    const exp = [...ID32];
    exp[2] = 3; exp[3] = 4; exp[4] = 3;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(0, 120, 0))), exp);
  });

  test('§18.4 bg_deep s=2 → 2→4, 3→3, 4→2 / s=3 → 2→3, 3→2, 4→3', () => {
    const e2 = [...ID32];
    e2[2] = 4; e2[3] = 3; e2[4] = 2;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(0, 240, 0))), e2);
    const e3 = [...ID32];
    e3[2] = 3; e3[3] = 2; e3[4] = 3;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(0, 360, 0))), e3);
  });

  test('§18.4 기본 groups = [bg_glow, bg_deep] — 두 그룹을 함께 적용, rainbow 위상은 무시', () => {
    const exp = [...ID32];
    exp[9] = 13; exp[20] = 17; exp[13] = 9; exp[17] = 20; // bg_glow s=2
    exp[2] = 3; exp[3] = 4; exp[4] = 3; // bg_deep s=1
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(80, 120, 40))), exp);
  });

  test('§18.4 / ART §6.4 배드 트립 reverse: (p − s) mod n — bg_glow s=1 → 9→17, 20→9, 13→20, 17→13', () => {
    const exp = [...ID32];
    exp[9] = 17; exp[20] = 9; exp[13] = 20; exp[17] = 13;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(40, 0, 0), { reverse: true })), exp);
  });

  test('§18.4 reverse bg_deep s=1 → 2→colors[3]=3, 3→colors[0]=2, 4→colors[1]=3', () => {
    const exp = [...ID32];
    exp[2] = 3; exp[3] = 2; exp[4] = 3;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(0, 120, 0), { reverse: true })), exp);
  });

  test('§18.4 groups 옵션: [rainbow] 만 s=1 → 9→24, 24→27, 27→17, 17→13, 13→20, 20→9', () => {
    const exp = [...ID32];
    exp[9] = 24; exp[24] = 27; exp[27] = 17; exp[17] = 13; exp[13] = 20; exp[20] = 9;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(40, 120, 40), { groups: ['rainbow'] })), exp);
  });

  test('§18.4 groups 순서대로 적용: 겹치는 색은 뒤 그룹이 덮는다([bg_glow, rainbow])', () => {
    // bg_glow s=1 이 먼저 9→20 … 을 쓰고, rainbow s=1 이 9·20·13·17 을 다시 쓴다
    const exp = [...ID32];
    exp[9] = 24; exp[24] = 27; exp[27] = 17; exp[17] = 13; exp[13] = 20; exp[20] = 9;
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(40, 0, 40), { groups: ['bg_glow', 'rainbow'] })), exp);
  });

  test('§18.4 / ART §6.4·§11.2 reduceFx → 위상과 무관하게 항등', () => {
    assert.deepStrictEqual(Array.from(cycleLut(CYCLES(), clockOf(40, 240, 40), { reduceFx: true })), ID32);
  });

  test('§18.4 성질: LUT 값은 0..31 정수, 그룹 밖 인덱스는 항상 항등, 그룹 색은 그룹 색으로만 바뀜', () => {
    const cy = CYCLES();
    const inGroup = new Set([...cy.bg_glow.colors, ...cy.bg_deep.colors]);
    for (let a = 0; a < 200; a += 13) {
      for (let b = 0; b < 600; b += 37) {
        for (const reverse of [false, true]) {
          const lut = Array.from(cycleLut(cy, clockOf(a, b, 0), { reverse }));
          for (let i = 0; i < 32; i++) {
            assert.ok(Number.isInteger(lut[i]) && lut[i] >= 0 && lut[i] < 32);
            if (!inGroup.has(i)) assert.equal(lut[i], i, `밖 ${i}`);
            else assert.ok(inGroup.has(lut[i]), `안 ${i} → ${lut[i]}`);
          }
        }
      }
    }
  });

  test('§0.4·§0.5 cycleLut 결정론, 입력 불변', () => {
    const cy = CYCLES();
    const ck = clockOf(40, 120, 0);
    assertNotMutated({ cy, ck }, (x) => assertDeterministic(() => Array.from(cycleLut(x.cy, x.ck, { reverse: true }))));
  });
});

describe('계약 §18.4 rainbowIndex — 코인 에지 띠·로고 줄무늬', () => {
  test('§18.4 위상 0: offset 0 → 9(magenta_3), 1 → 24(orange_3), 5 → 20(violet_3), 6 → 9(감김)', () => {
    const cy = CYCLES();
    assert.deepStrictEqual([0, 1, 5, 6].map((o) => rainbowIndex(cy, createClock(), o)), [9, 24, 20, 9]);
  });

  test('§18.4 offset 기본 0, 위상 40(1단계) → 24, 1단계 + offset 5 → (1+5) mod 6 = 0 → 9', () => {
    const cy = CYCLES();
    assert.equal(rainbowIndex(cy, clockOf(0, 0, 40)), 24);
    assert.equal(rainbowIndex(cy, clockOf(0, 0, 40), 5), 9);
  });

  test('§18.4 rainbowIndex 는 bg_glow·bg_deep 위상과 무관', () => {
    const cy = CYCLES();
    assert.equal(rainbowIndex(cy, clockOf(999, 999, 80), 2), rainbowIndex(cy, clockOf(0, 0, 80), 2));
  });
});

// ── ART_BIBLE §11.1 점멸 안전 한도 ──
// 한 화소(그룹 색 하나)가 시간에 따라 보이는 팔레트 인덱스 수열을 만들고, 연속 틱 사이 |ΔL*| ≥ 20 전환을 센다.
// "초당 3회를 초과해 점멸하지 않는다(점멸 = L* 변화 ≥ 20 의 왕복)" → 어느 60틱 창에서도 큰 전환 ≤ 6.
function series(group, { stage, reverse = false, reduceFx = false, ticks = 240 }) {
  const cy = CYCLES();
  let c = createClock();
  const pixels = group === 'rainbow' ? [0, 1, 2, 3, 4, 5] : [...new Set(cy[group].colors)];
  const out = pixels.map(() => []);
  for (let t = 0; t <= ticks; t++) {
    if (group === 'rainbow') pixels.forEach((o, k) => out[k].push(rainbowIndex(cy, c, o)));
    else {
      const lut = cycleLut(cy, c, { groups: [group], reverse, reduceFx });
      pixels.forEach((p, k) => out[k].push(lut[p]));
    }
    c = tickClock(c, cy, { stage, reduceFx });
  }
  return out;
}
function maxBigTransitionsPerSecond(seq) {
  const big = [];
  for (let t = 1; t < seq.length; t++) big.push(Math.abs(L(seq[t]) - L(seq[t - 1])) >= 20 ? 1 : 0);
  let best = 0;
  for (let s = 0; s + 60 <= big.length; s++) best = Math.max(best, big.slice(s, s + 60).reduce((a, b) => a + b, 0));
  return best;
}

describe('계약 §18.4 / ART_BIBLE §11.1 점멸·플래시 한도', () => {
  test('§11.1 팔레트 L* 검산: trip32.hex 32색, magenta_3 ≈ 63, cyan_3 ≈ 87 (ART §2.1 명도 표와 같은 계열)', () => {
    assert.equal(HEX.length, 32);
    assert.ok(Math.abs(L(9) - 63.2) < 0.5 && Math.abs(L(13) - 87.1) < 0.5, `${L(9)} ${L(13)}`);
  });

  for (const stage of [0, 1, 2, 3]) {
    for (const group of ['bg_glow', 'bg_deep', 'rainbow']) {
      test(`§11.1-1 ${group} 단계 ${stage}: 어느 1초 창에서도 화소당 |ΔL*|≥20 전환 ≤ 6 (= 점멸 ≤ 3회/초)`, () => {
        for (const reverse of [false, true]) {
          for (const seq of series(group, { stage, reverse })) {
            const n = maxBigTransitionsPerSecond(seq);
            assert.ok(n <= 6, `${group} s${stage} rev=${reverse}: ${n}회/초 (${seq.slice(0, 20).join(',')}…)`);
          }
        }
      });
    }
  }

  test('§11.1-1·3 넓은 면 bg_deep: 인접 단계 색 사이 |ΔL*| < 20 — 어느 단계에서도 점멸 전환이 아예 없다', () => {
    for (const stage of [0, 3]) {
      for (const seq of series('bg_deep', { stage })) assert.equal(maxBigTransitionsPerSecond(seq), 0, seq.join(','));
    }
  });

  test('§11.1-1 bg_glow 는 ΔL 24 이상 전환이 있어 최대 속도(×2)에서 정확히 한도(6전환/초)에 닿는다 — 그 이상 빠르면 위반', () => {
    const worst = Math.max(...series('bg_glow', { stage: 3 }).map(maxBigTransitionsPerSecond));
    assert.equal(worst, 6);
  });

  test('§11.2 reduceFx: 모든 그룹 정지 — 전환 0회(LUT 항등이 유지됨)', () => {
    for (const group of ['bg_glow', 'bg_deep']) {
      for (const seq of series(group, { stage: 3, reduceFx: true })) assert.equal(new Set(seq).size, 1, group);
    }
    const cy = CYCLES();
    let c = createClock();
    for (let t = 0; t < 120; t++) c = tickClock(c, cy, { stage: 3, reduceFx: true });
    assert.equal(rainbowIndex(cy, c), rainbowIndex(cy, createClock()));
  });
});
