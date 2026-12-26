// 계약 §18.3 tosscinema.js(순수, 신규) — ART_BIBLE §10 던지기 연출 틱 표(1× = 97틱/토스)의 코드화.
// 결과 은폐(비행 길이·궤적은 결과와 무관), 감속 종료 프레임(앞 f0·뒤 f6·에지 f12), 블러 구간 위상 역산(§20#39),
// 착지 바운스, 이펙트 큐 시점, 배속(블러 20/12/8틱), 효과 줄이기(§11.2), 점멸 한도(§11.1)를 시험한다.
//
// [해석] 계약 §18.3 본문의 "L = 37 + N = 착지 틱"은 오기로 본다: 같은 절의 구간(블러 17~16+N, 감속 17+N~L−1 = 5프레임×2틱)과
//   "length = L + 50 (1× → 97)", ART §10 "착지 47", nextTossStart 의 "1× 에서 46" 이 모두 L = 27 + N 을 가리킨다.
//   → 1×: N 20, L 47, length 97 / 1.5×: N 12, L 39, length 89 / 2×: N 8, L 35, length 85.
// [해석] Frame.shadow 의 {x, y} 는 "to 위치" = 착지점 중심 (to.x, to.y), w/h 는 shadowSize(h).
// 구현 모듈: src/client/tosscinema.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOSS_TICKS, BLUR_TICKS, DECEL_FRAMES, BLUR_END_FRAME, REST_FRAME, WOBBLE_FRAME, APEX, TURN_BANNER_TICKS,
  buildTossTimeline, nextTossStart, cashoutTimeline, shadowSize,
} from '../../src/client/tosscinema.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

// 손패 중앙(handLayout(5)[2]) → 테이블 첫 칸(tableSlot(0))
const FROM = { x: 320, y: 312 };
const TO = { x: 184, y: 168 };

// §8.12 toss 이벤트(계약 예시 모양). face·called·hit·miss·streakAt·tableIndex·tripAfter·bustRisk 만 연출에 쓰인다.
function tossEv(over = {}) {
  return {
    t: 'toss', inst: 'k1', id: 'BAS_jab', handIndex: 2, tableIndex: 0, order: 1, mode: 'mojo', cost: 1, called: null, target: 'e0',
    face: 'H', pH: 50, pE: 2, r1: 40, r2: 12, hexUsed: false, edge: false, hit: null, miss: false, luckBefore: 0, luckAfter: 0,
    tripBefore: 0, tripAfter: 1, tripGain: 1, safe: 4, streakAt: 1, bonus: 0, foresight: 0, bustRisk: false,
    ...over,
  };
}
const build = (ev = {}, opts = {}) => buildTossTimeline(tossEv(ev), { from: FROM, to: TO, ...opts });
const bustCheck = (bust, over = {}) => ({ t: 'bustCheck', inst: 'k1', trip: 5, safe: 4, pBust: 20, r: bust ? 10 : 50, bust, ...over });
const cueAt = (tl, tick) => tl.cues.filter((c) => c.tick === tick);
const ids = (cues) => cues.map((c) => `${c.kind}:${c.id}`);

// ── 손으로 적은 1× 프레임 번호 표(97틱) ──
// 0~6 손패 f0 · 7~16 읽힘 2틱/프레임 f0..f4 · 17~36 블러 1틱/프레임(마지막 = BLUR_END_FRAME) · 37~46 감속 · 47 착지 · 48~55 흔들림 · 이후 정지
const REST7 = [0, 0, 0, 0, 0, 0, 0];
const READ10 = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
const FRAMES_1X = {
  H: [
    ...REST7, ...READ10,
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, // 17~36: (7 − (36−t)) mod 12 → 마지막 f7
    8, 8, 9, 9, 10, 10, 11, 11, 0, 0, // 37~46: DECEL H
    0, // 47 착지 REST H
    11, 0, 11, 0, 11, 0, 11, 0, // 48~55: 홀수 오프셋 WOBBLE 11, 짝수 REST 0
    ...Array(41).fill(0), // 56~96
  ],
  T: [
    ...REST7, ...READ10,
    6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, // (1 − (36−t)) mod 12 → 마지막 f1
    2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    6,
    5, 6, 5, 6, 5, 6, 5, 6,
    ...Array(41).fill(6),
  ],
  E: [
    ...REST7, ...READ10,
    10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, // (5 − (36−t)) mod 12 → 마지막 f5
    6, 6, 7, 7, 8, 8, 9, 9, 12, 12,
    12, // 47 세움
    ...Array(49).fill(12), // 바운스 없음
  ],
};

describe('계약 §18.3 상수', () => {
  test('§18.3 TOSS_TICKS 97, APEX 72, TURN_BANNER_TICKS 20', () => {
    assert.equal(TOSS_TICKS, 97);
    assert.equal(APEX, 72);
    assert.equal(TURN_BANNER_TICKS, 20);
  });

  test('§18.3 / ART §10 배속 BLUR_TICKS {1:20, 1.5:12, 2:8}', () => {
    assert.deepStrictEqual({ ...BLUR_TICKS }, { 1: 20, 1.5: 12, 2: 8 });
  });

  test('§18.3 / ART §10 DECEL_FRAMES: 앞 8,9,10,11,0 / 뒤 2,3,4,5,6 / 에지 6,7,8,9,12', () => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(DECEL_FRAMES)), { H: [8, 9, 10, 11, 0], T: [2, 3, 4, 5, 6], E: [6, 7, 8, 9, 12] });
  });

  test('§18.3 BLUR_END_FRAME {H:7, T:1, E:5} = 감속 첫 프레임의 바로 앞(위상 연속)', () => {
    assert.deepStrictEqual({ ...BLUR_END_FRAME }, { H: 7, T: 1, E: 5 });
    for (const f of ['H', 'T', 'E']) assert.equal((BLUR_END_FRAME[f] + 1) % 12, DECEL_FRAMES[f][0], f);
  });

  test('§18.3 REST_FRAME {H:0, T:6, E:12}, WOBBLE_FRAME {H:11, T:5} — 감속 마지막 프레임 = 착지 정지 프레임', () => {
    assert.deepStrictEqual({ ...REST_FRAME }, { H: 0, T: 6, E: 12 });
    assert.deepStrictEqual({ ...WOBBLE_FRAME }, { H: 11, T: 5 });
    for (const f of ['H', 'T', 'E']) assert.equal(DECEL_FRAMES[f][4], REST_FRAME[f], f);
  });
});

describe('계약 §18.3 shadowSize — ART §5.3 그림자(높이 0~72 → 폭 28→16, 높이 6→3)', () => {
  const cases = [
    [0, { w: 28, h: 6 }],
    [7, { w: 27, h: 6 }], // 28 − 1.167 = 26.83 → 27, 6 − 0.29 = 5.71 → 6
    [18, { w: 25, h: 5 }], // 28 − 3 = 25, 6 − 0.75 = 5.25 → 5
    [24, { w: 24, h: 5 }], // 28 − 4, 6 − 1
    [48, { w: 20, h: 4 }],
    [54, { w: 19, h: 4 }], // 28 − 9, 6 − 2.25 = 3.75 → 4
    [66, { w: 17, h: 3 }], // 28 − 11, 6 − 2.75 = 3.25 → 3
    [72, { w: 16, h: 3 }],
    [100, { w: 16, h: 3 }], // min(h,72)
  ];
  for (const [h, expected] of cases) {
    test(`§18.3 shadowSize(${h}) → ${JSON.stringify(expected)}`, () => {
      assert.deepStrictEqual(shadowSize(h), expected);
    });
  }
});

describe('계약 §18.3 buildTossTimeline — 길이·구간(1×)', () => {
  test('§18.3 1×: length 97 = TOSS_TICKS, land 47, frames 97개이고 frames[t].tick = t', () => {
    const tl = build();
    assert.equal(tl.length, 97);
    assert.equal(tl.length, TOSS_TICKS);
    assert.equal(tl.land, 47);
    assert.equal(tl.frames.length, 97);
    tl.frames.forEach((f, t) => assert.equal(f.tick, t));
  });

  test('§18.3 / ART §10 배속: 1.5× → N 12, land 39, length 89; 2× → N 8, land 35, length 85 (결과·팝업 구간 50틱 유지)', () => {
    const a = build({}, { speed: 1.5 });
    assert.deepStrictEqual([a.land, a.length, a.frames.length], [39, 89, 89]);
    const b = build({}, { speed: 2 });
    assert.deepStrictEqual([b.land, b.length, b.frames.length], [35, 85, 85]);
  });

  test('§18.3 speed 기본값 1, reduceFx 기본 false, flick 기본 0', () => {
    assert.deepStrictEqual(build(), build({}, { speed: 1, reduceFx: false, flick: 0, bust: null }));
  });
});

describe('계약 §18.3 Frame — 프레임 번호(감속 종료 프레임)', () => {
  for (const face of ['H', 'T', 'E']) {
    test(`§18.3 / ART §10 1× ${face}: 97틱 프레임 번호 표 전체(손계산)`, () => {
      assert.deepStrictEqual(build({ face }).frames.map((f) => f.frame), FRAMES_1X[face]);
    });
  }

  test('§18.3 / ART §5.3 감속은 정확히 결과 프레임에서 끝난다: 착지 직전 틱(L−1) 앞 f0·뒤 f6·에지 f12 (모든 배속)', () => {
    for (const speed of [1, 1.5, 2]) {
      for (const [face, f] of [['H', 0], ['T', 6], ['E', 12]]) {
        const tl = build({ face }, { speed });
        assert.equal(tl.frames[tl.land - 1].frame, f, `${face} ${speed}×`);
        assert.equal(tl.frames[tl.land].frame, f, `${face} ${speed}× 착지`);
        assert.equal(tl.frames[tl.length - 1].frame, f, `${face} ${speed}× 마지막`);
      }
    }
  });

  test('§18.3 2× H: 블러 17~24(8틱) 프레임 0..7, 감속 25~34 = 8,8,9,9,10,10,11,11,0,0', () => {
    const fr = build({ face: 'H' }, { speed: 2 }).frames.map((f) => f.frame);
    assert.deepStrictEqual(fr.slice(17, 25), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepStrictEqual(fr.slice(25, 35), [8, 8, 9, 9, 10, 10, 11, 11, 0, 0]);
  });

  test('§18.3 1.5× T: 블러 17~28(12틱) = (1 − (28−t)) mod 12 → 2,3,…,11,0,1, 감속 29~38', () => {
    const fr = build({ face: 'T' }, { speed: 1.5 }).frames.map((f) => f.frame);
    assert.deepStrictEqual(fr.slice(17, 29), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]);
    assert.deepStrictEqual(fr.slice(29, 39), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  });

  test('§18.3 / ART §11.2 reduceFx: 블러도 2틱/프레임 k = floor((36−t)/2) — H 1× 17~36 = 10,10,11,11,0,0,…,7,7, 길이 동일', () => {
    const tl = build({ face: 'H' }, { reduceFx: true });
    assert.equal(tl.length, 97);
    assert.equal(tl.land, 47);
    assert.deepStrictEqual(tl.frames.slice(17, 37).map((f) => f.frame), [10, 10, 11, 11, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    assert.deepStrictEqual(tl.frames.slice(37, 47).map((f) => f.frame), [8, 8, 9, 9, 10, 10, 11, 11, 0, 0]);
  });

  test('§18.3 / §20#39 블러 구간 마지막 프레임 = BLUR_END_FRAME (모든 면·배속·reduceFx)', () => {
    for (const speed of [1, 1.5, 2]) {
      for (const reduceFx of [false, true]) {
        for (const face of ['H', 'T', 'E']) {
          const N = BLUR_TICKS[speed];
          assert.equal(build({ face }, { speed, reduceFx }).frames[16 + N].frame, BLUR_END_FRAME[face], `${face} ${speed}× rfx=${reduceFx}`);
        }
      }
    }
  });

  test('§18.3 블러 구간 1틱/프레임: 인접 틱 프레임 차 = +1 (mod 12), 위상은 결과마다 다르지만 회전 방향은 같다', () => {
    for (const face of ['H', 'T', 'E']) {
      const fr = build({ face }).frames.map((f) => f.frame);
      for (let t = 18; t <= 36; t++) assert.equal((fr[t - 1] + 1) % 12, fr[t], `${face} t=${t}`);
    }
  });

  test('§18.3 프레임 번호는 정수 0..12, 회전 중(7~L−1)에는 세움 f12 가 감속 마지막 2틱의 에지 결과에서만 나온다', () => {
    for (const face of ['H', 'T', 'E']) {
      const tl = build({ face });
      for (const f of tl.frames) assert.ok(Number.isInteger(f.frame) && f.frame >= 0 && f.frame <= 12);
      const twelves = tl.frames.slice(7, tl.land).filter((f) => f.frame === 12).map((f) => f.tick);
      assert.deepStrictEqual(twelves, face === 'E' ? [45, 46] : []);
    }
  });
});

describe('계약 §18.3 Frame — 위치·배율·그림자', () => {
  test('§18.3 / ART §10 예비 동작 0~6: 0틱 y = from.y+2, 1~6틱 y = from.y + round(2(6−t)/6), 6틱에 ×1→×2 팝, 그림자 없음', () => {
    const fr = build().frames.slice(0, 7);
    // round(2·6/6)=2(0틱은 +2), t=1 round(1.667)=2, t=2 round(1.333)=1, t=3 1, t=4 round(0.667)=1, t=5 round(0.333)=0, t=6 0
    assert.deepStrictEqual(fr.map((f) => [f.x, f.y, f.scale, f.shadow]), [
      [320, 314, 1, null], [320, 314, 1, null], [320, 313, 1, null], [320, 313, 1, null], [320, 313, 1, null], [320, 312, 1, null], [320, 312, 2, null],
    ]);
  });

  test('§18.3 비행 1×: 포물선 u = (t−7)/40 — 손계산 지점 7·17·27(정점)·37·46', () => {
    const fr = build().frames;
    const pick = (t) => ({ x: fr[t].x, y: fr[t].y, scale: fr[t].scale, shadow: fr[t].shadow });
    // t=7  u=0     → (320, 312), h 0  → 그림자 28×6
    assert.deepStrictEqual(pick(7), { x: 320, y: 312, scale: 2, shadow: { x: 184, y: 168, w: 28, h: 6 } });
    // t=17 u=0.25  → x 320−34 = 286, y 312 − 36 − 72·0.75 = 222, h 54 → 19×4
    assert.deepStrictEqual(pick(17), { x: 286, y: 222, scale: 2, shadow: { x: 184, y: 168, w: 19, h: 4 } });
    // t=27 u=0.5   → x 252, y 312 − 72 − 72 = 168, h 72 → 16×3 (ART §10 "정점 at 틱 27")
    assert.deepStrictEqual(pick(27), { x: 252, y: 168, scale: 2, shadow: { x: 184, y: 168, w: 16, h: 3 } });
    // t=37 u=0.75  → x 320−102 = 218, y 312 − 108 − 54 = 150, h 54
    assert.deepStrictEqual(pick(37), { x: 218, y: 150, scale: 2, shadow: { x: 184, y: 168, w: 19, h: 4 } });
    // t=46 u=0.975 → x round(187.4) = 187, y round(312 − 140.4 − 7.02) = round(164.58) = 165, h round(7.02) = 7 → 27×6
    assert.deepStrictEqual(pick(46), { x: 187, y: 165, scale: 2, shadow: { x: 184, y: 168, w: 27, h: 6 } });
  });

  test('§18.3 비행 2×: 분모 L−7 = 28 — 정점 t=21 (252,168), t=34 u=27/28 → (189,163), h 10 → 그림자 26×6', () => {
    const fr = build({}, { speed: 2 }).frames;
    assert.deepStrictEqual([fr[21].x, fr[21].y], [252, 168]);
    // x = round(320 − 136·0.9643) = round(188.86) = 189, y = round(312 − 138.86 − 9.92) = round(163.22) = 163, h = round(9.92) = 10
    assert.deepStrictEqual([fr[34].x, fr[34].y, fr[34].shadow], [189, 163, { x: 184, y: 168, w: 26, h: 6 }]);
  });

  test('§18.3 착지 L: 위치 = to, ×1, 그림자 shadowSize(0) 를 to 에', () => {
    for (const face of ['H', 'T', 'E']) {
      const f = build({ face }).frames[47];
      assert.deepStrictEqual({ x: f.x, y: f.y, scale: f.scale, shadow: f.shadow }, { x: 184, y: 168, scale: 1, shadow: { x: 184, y: 168, w: 28, h: 6 } }, face);
    }
  });

  test('§18.3 / ART §10 바운스(H/T) L+1~L+15: b = 2,4,6,8,6,4,2,0, 2,3,2,1,0, 1,0 → y = to.y − b, 이후 to 정지', () => {
    for (const face of ['H', 'T']) {
      const fr = build({ face }).frames;
      assert.deepStrictEqual(fr.slice(48, 63).map((f) => f.y), [166, 164, 162, 160, 162, 164, 166, 168, 166, 165, 166, 167, 168, 167, 168], face);
      for (const f of fr.slice(48)) {
        assert.equal(f.x, 184);
        assert.equal(f.scale, 1);
      }
      for (const f of fr.slice(63)) assert.equal(f.y, 168);
    }
  });

  test('§18.3 바운스 그림자 = shadowSize(b): b 8 → 27×6, b 0 → 28×6', () => {
    const fr = build({ face: 'H' }).frames;
    assert.deepStrictEqual(fr[51].shadow, { x: 184, y: 168, w: 27, h: 6 }); // b = 8
    assert.deepStrictEqual(fr[55].shadow, { x: 184, y: 168, w: 28, h: 6 }); // b = 0
    assert.deepStrictEqual(fr[96].shadow, { x: 184, y: 168, w: 28, h: 6 });
  });

  test('§18.3 / ART §10 에지 분기: 바운스 없음 — L 이후 전부 to, ×1, f12, 그림자 28×6', () => {
    for (const f of build({ face: 'E' }).frames.slice(47)) {
      assert.deepStrictEqual({ x: f.x, y: f.y, scale: f.scale, frame: f.frame, shadow: f.shadow }, { x: 184, y: 168, scale: 1, frame: 12, shadow: { x: 184, y: 168, w: 28, h: 6 } });
    }
  });

  test('§18.3 flick(위로 튕긴 속도) 16: 정점 높이 72+16 — t=27 y = 312 − 72 − 88 = 152, 그림자 h 88 → min 72 → 16×3', () => {
    const f = build({}, { flick: 16 }).frames[27];
    assert.deepStrictEqual([f.x, f.y, f.shadow], [252, 152, { x: 184, y: 168, w: 16, h: 3 }]);
  });

  test('§18.3 flick 은 0~16 으로 clamp: 40 → 16 과 같고, −5 → 0 과 같다', () => {
    assert.deepStrictEqual(build({}, { flick: 40 }), build({}, { flick: 16 }));
    assert.deepStrictEqual(build({}, { flick: -5 }), build({}, { flick: 0 }));
  });

  test('§18.3 모든 프레임 좌표는 정수, scale ∈ {1,2}, 그림자는 0~6틱 null·이후 정수 사각형', () => {
    for (const speed of [1, 1.5, 2]) {
      for (const face of ['H', 'T', 'E']) {
        for (const f of build({ face }, { speed, flick: 7 }).frames) {
          assert.ok(Number.isInteger(f.x) && Number.isInteger(f.y), `${face} ${speed} t=${f.tick}`);
          assert.ok(f.scale === 1 || f.scale === 2);
          if (f.tick <= 6) assert.equal(f.shadow, null);
          else for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isInteger(f.shadow[k]), `t=${f.tick} shadow.${k}`);
        }
      }
    }
  });

  test('§18.3 비행 중(7~L−1) scale 2, 착지부터 1', () => {
    const fr = build().frames;
    for (let t = 7; t < 47; t++) assert.equal(fr[t].scale, 2, `t=${t}`);
    for (let t = 47; t < 97; t++) assert.equal(fr[t].scale, 1, `t=${t}`);
  });
});

describe('계약 §18.3 / ART §5.3 결과 은폐 — 비행 길이·궤적은 결과와 무관', () => {
  test('§18.3 H/T/E 의 length·land 가 같다(모든 배속)', () => {
    for (const speed of [1, 1.5, 2]) {
      const ls = ['H', 'T', 'E'].map((face) => build({ face }, { speed }));
      assert.equal(new Set(ls.map((t) => t.length)).size, 1, `${speed}×`);
      assert.equal(new Set(ls.map((t) => t.land)).size, 1, `${speed}×`);
    }
  });

  test('§18.3 착지 틱(L)까지 위치·배율·그림자가 결과와 무관하게 같다', () => {
    for (const speed of [1, 2]) {
      const [h, t, e] = ['H', 'T', 'E'].map((face) => build({ face }, { speed }));
      for (let i = 0; i <= h.land; i++) {
        const pos = (fr) => [fr.x, fr.y, fr.scale, fr.shadow];
        assert.deepStrictEqual(pos(t.frames[i]), pos(h.frames[i]), `${speed}× t=${i} T`);
        assert.deepStrictEqual(pos(e.frames[i]), pos(h.frames[i]), `${speed}× t=${i} E`);
      }
    }
  });

  test('§18.3 제스처·읽힘 구간(0~16)은 프레임 번호까지 같다 — 결과가 드러나는 것은 블러 이후', () => {
    const [h, t, e] = ['H', 'T', 'E'].map((face) => build({ face }));
    for (let i = 0; i <= 16; i++) {
      assert.equal(t.frames[i].frame, h.frames[i].frame, `t=${i}`);
      assert.equal(e.frames[i].frame, h.frames[i].frame, `t=${i}`);
    }
  });

  test('§18.3 콜·스트릭·트립 같은 다른 필드는 프레임에 영향이 없다(큐만 달라짐)', () => {
    const a = build({ face: 'T' });
    const b = build({ face: 'T', called: 'H', hit: false, miss: true, streakAt: 3, tableIndex: 4, tripAfter: 3 });
    assert.deepStrictEqual(b.frames, a.frames);
  });

  test('§18.3 착지 이전(< L) 큐는 결과에 따라 달라지지 않는다(bustRisk 동일 시) — 소리로 결과가 새지 않음', () => {
    const pre = (face) => build({ face }).cues.filter((c) => c.tick < 47);
    assert.deepStrictEqual(pre('T'), pre('H'));
    assert.deepStrictEqual(pre('E'), pre('H'));
  });
});

describe('계약 §18.3 Cue — 이펙트·사운드 큐 시점', () => {
  test('§18.3 1× 앞면(콜 없음·스트릭 1·버스트 없음) 큐 전체 — 틱 오름차순, 같은 틱은 표 순서', () => {
    assert.deepStrictEqual(build({ face: 'H', tripAfter: 1 }).cues, [
      { tick: 0, kind: 'sfx', id: 'sfx_coin_pick' },
      { tick: 0, kind: 'ui', id: 'cursorThrow' },
      { tick: 7, kind: 'sfx', id: 'sfx_coin_whoosh' },
      { tick: 7, kind: 'fx', id: 'fx_coin_trail', until: 47 },
      { tick: 17, kind: 'sfx', id: 'sfx_coin_spin', duration: 20 },
      { tick: 47, kind: 'sfx', id: 'sfx_coin_land', semitones: 2 },
      { tick: 47, kind: 'fx', id: 'fx_spark', dx: -12 },
      { tick: 47, kind: 'fx', id: 'fx_spark', dx: 12 },
      { tick: 47, kind: 'screen', id: 'tableFlash', ticks: 1 },
      { tick: 47, kind: 'ui', id: 'tripGauge', value: 1 },
      { tick: 55, kind: 'ui', id: 'instant' },
      { tick: 56, kind: 'sfx', id: 'sfx_coin_bounce' },
      { tick: 63, kind: 'ui', id: 'rimHighlight', ticks: 4 },
      { tick: 63, kind: 'fx', id: 'fx_ring', color: 'orange', r0: 8, r1: 24, static: false },
      { tick: 63, kind: 'sfx', id: 'sfx_result_heads' },
      { tick: 66, kind: 'text', id: 'popup', rise: 14, ticks: 31 },
      { tick: 66, kind: 'sfx', id: 'sfx_number_pop' },
    ]);
  });

  test('§18.3 뒷면: 착지음 semitones 0, 링 cyan, sfx_result_tails', () => {
    const tl = build({ face: 'T' });
    assert.deepStrictEqual(cueAt(tl, 47)[0], { tick: 47, kind: 'sfx', id: 'sfx_coin_land', semitones: 0 });
    assert.deepStrictEqual(cueAt(tl, 63), [
      { tick: 63, kind: 'ui', id: 'rimHighlight', ticks: 4 },
      { tick: 63, kind: 'fx', id: 'fx_ring', color: 'cyan', r0: 8, r1: 24, static: false },
      { tick: 63, kind: 'sfx', id: 'sfx_result_tails' },
    ]);
  });

  test('§18.3 / ART §10 에지 1×: 착지 L 은 트립 게이지만, L+2(49) 만화경·글리치 8틱·무지개 비네트 10틱·EDGE!·sfx_edge, 바운스·결과 링 없음', () => {
    const tl = build({ face: 'E', tripAfter: 2 });
    assert.deepStrictEqual(cueAt(tl, 47), [{ tick: 47, kind: 'ui', id: 'tripGauge', value: 2 }]);
    assert.deepStrictEqual(cueAt(tl, 49), [
      { tick: 49, kind: 'fx', id: 'fx_burst_kaleido' },
      { tick: 49, kind: 'screen', id: 'glitch', ticks: 8 },
      { tick: 49, kind: 'screen', id: 'vignette', color: 'rainbow', ticks: 10 },
      { tick: 49, kind: 'text', id: 'edge', text: 'EDGE!' },
      { tick: 49, kind: 'sfx', id: 'sfx_edge' },
    ]);
    const all = ids(tl.cues);
    for (const absent of ['sfx:sfx_coin_land', 'sfx:sfx_coin_bounce', 'fx:fx_ring', 'ui:rimHighlight', 'sfx:sfx_result_heads', 'sfx:sfx_result_tails', 'fx:fx_spark']) {
      assert.ok(!all.includes(absent), absent);
    }
    assert.deepStrictEqual(ids(cueAt(tl, 55)), ['ui:instant']);
    assert.deepStrictEqual(ids(cueAt(tl, 66)), ['text:popup', 'sfx:sfx_number_pop']);
  });

  test('§18.3 / ART §11.2 에지 + reduceFx: 글리치·비네트 생략, 나머지 L+2 큐 유지', () => {
    assert.deepStrictEqual(ids(cueAt(build({ face: 'E' }, { reduceFx: true }), 49)), ['fx:fx_burst_kaleido', 'text:edge', 'sfx:sfx_edge']);
  });

  test('§18.3 / ART §11.2 reduceFx: 결과 링은 static:true(정지 1프레임)', () => {
    const ring = build({ face: 'H' }, { reduceFx: true }).cues.find((c) => c.id === 'fx_ring');
    assert.deepStrictEqual(ring, { tick: 63, kind: 'fx', id: 'fx_ring', color: 'orange', r0: 8, r1: 24, static: true });
  });

  test('§18.3 / RULES §9 공명: streakAt 3, tableIndex 4 → L+6(53) resonance {fromIndex 3, toIndex 4, n 3} + sfx_resonance {step 3}', () => {
    assert.deepStrictEqual(cueAt(build({ streakAt: 3, tableIndex: 4 }), 53), [
      { tick: 53, kind: 'fx', id: 'resonance', fromIndex: 3, toIndex: 4, n: 3 },
      { tick: 53, kind: 'sfx', id: 'sfx_resonance', step: 3 },
    ]);
  });

  test('§18.3 공명 경계: streakAt 2 는 발생, 1 은 없음', () => {
    assert.deepStrictEqual(ids(cueAt(build({ streakAt: 2, tableIndex: 1 }), 53)), ['fx:resonance', 'sfx:sfx_resonance']);
    assert.ok(!build({ streakAt: 1 }).cues.some((c) => c.id === 'resonance' || c.id === 'sfx_resonance'));
  });

  test('§18.3 / RULES §12 콜 적중(hit true): L+19 popup·number_pop 뒤 goldRim + sfx_call_hit', () => {
    assert.deepStrictEqual(ids(cueAt(build({ called: 'H', face: 'H', hit: true }), 66)), ['text:popup', 'sfx:sfx_number_pop', 'ui:goldRim', 'sfx:sfx_call_hit']);
  });

  test('§18.3 콜 빗나감(miss true): greyX + sfx_call_miss', () => {
    assert.deepStrictEqual(ids(cueAt(build({ called: 'H', face: 'T', hit: false, miss: true }), 66)), ['text:popup', 'sfx:sfx_number_pop', 'ui:greyX', 'sfx:sfx_call_miss']);
  });

  test('§18.3 에지는 콜 적중(RULES: E 는 와일드) — hit true 면 goldRim', () => {
    assert.ok(ids(cueAt(build({ called: 'T', face: 'E', hit: true }), 66)).includes('ui:goldRim'));
  });

  test('§18.3 / ART §10 배드 트립 위험 토스(bustRisk) + 버스트: 감속 시작 37 bgSpeed·tableBand, 착지 47 bust_roll·bustRoll, L+18(65) 충격파', () => {
    const tl = build({ bustRisk: true, tripBefore: 4, tripAfter: 5 }, { bust: bustCheck(true) });
    assert.deepStrictEqual(cueAt(tl, 37), [
      { tick: 37, kind: 'screen', id: 'bgSpeed', mul: 2, until: 47 },
      { tick: 37, kind: 'ui', id: 'tableBand', color: 'orange_3', until: 47 },
    ]);
    assert.deepStrictEqual(cueAt(tl, 47).slice(5), [
      { tick: 47, kind: 'sfx', id: 'sfx_bust_roll' },
      { tick: 47, kind: 'ui', id: 'bustRoll', pBust: 20, ticks: 18 },
    ]);
    assert.deepStrictEqual(ids(cueAt(tl, 47).slice(0, 5)), ['sfx:sfx_coin_land', 'fx:fx_spark', 'fx:fx_spark', 'screen:tableFlash', 'ui:tripGauge']);
    assert.deepStrictEqual(cueAt(tl, 65), [
      { tick: 65, kind: 'fx', id: 'fx_shockwave' },
      { tick: 65, kind: 'screen', id: 'vignette', color: 'magenta_1', ticks: 12 },
      { tick: 65, kind: 'ui', id: 'tableMelt', ticks: 18 },
      { tick: 65, kind: 'sfx', id: 'sfx_bust' },
    ]);
  });

  test('§18.3 bustRisk 이지만 안전(bust:false): L+18 은 text safe + sfx_safe (문구는 단언하지 않음)', () => {
    const c = cueAt(build({ bustRisk: true, tripAfter: 5 }, { bust: bustCheck(false, { pBust: 40, trip: 6 }) }), 65);
    assert.deepStrictEqual(ids(c), ['text:safe', 'sfx:sfx_safe']);
    assert.equal(typeof c[0].text, 'string');
    assert.ok(cueAt(build({ bustRisk: true, tripAfter: 6 }, { bust: bustCheck(false, { pBust: 40 }) }), 47).some((x) => x.id === 'bustRoll' && x.pBust === 40));
  });

  test('§18.3 버스트 + reduceFx: 비네트 생략, 충격파·tableMelt·sfx_bust 유지', () => {
    assert.deepStrictEqual(ids(cueAt(build({ bustRisk: true, tripAfter: 5 }, { bust: bustCheck(true), reduceFx: true }), 65)), ['fx:fx_shockwave', 'ui:tableMelt', 'sfx:sfx_bust']);
  });

  test('§18.3 bustRisk 없음·bust null → bgSpeed·tableBand·bustRoll·shockwave·safe 큐 없음', () => {
    const all = ids(build().cues);
    for (const x of ['screen:bgSpeed', 'ui:tableBand', 'sfx:sfx_bust_roll', 'ui:bustRoll', 'fx:fx_shockwave', 'text:safe', 'sfx:sfx_bust', 'sfx:sfx_safe']) assert.ok(!all.includes(x), x);
  });

  test('§18.3 2× 큐 시점: spin duration 8, 감속 시작 25, 착지 35, instant 43, 결과 링 51, 팝업 54', () => {
    const tl = build({ bustRisk: true, tripAfter: 5 }, { speed: 2, bust: bustCheck(true) });
    assert.deepStrictEqual(cueAt(tl, 17), [{ tick: 17, kind: 'sfx', id: 'sfx_coin_spin', duration: 8 }]);
    assert.deepStrictEqual(ids(cueAt(tl, 25)), ['screen:bgSpeed', 'ui:tableBand']);
    assert.equal(cueAt(tl, 25)[0].until, 35);
    assert.deepStrictEqual(tl.cues.find((c) => c.id === 'fx_coin_trail'), { tick: 7, kind: 'fx', id: 'fx_coin_trail', until: 35 });
    assert.equal(tl.cues.find((c) => c.id === 'sfx_coin_land').tick, 35);
    assert.equal(tl.cues.find((c) => c.id === 'instant').tick, 43);
    assert.equal(tl.cues.find((c) => c.id === 'fx_ring').tick, 51);
    assert.equal(tl.cues.find((c) => c.id === 'fx_shockwave').tick, 53);
    assert.equal(tl.cues.find((c) => c.id === 'popup').tick, 54);
  });

  test('§18.3 성질: 큐 틱은 오름차순(비감소)이고 0 ≤ tick < length, ui instant 는 정확히 1개(L+8)', () => {
    for (const speed of [1, 1.5, 2]) {
      for (const face of ['H', 'T', 'E']) {
        for (const bust of [null, bustCheck(true), bustCheck(false)]) {
          const tl = build({ face, bustRisk: bust !== null, streakAt: 3, tableIndex: 2, called: 'H', hit: face !== 'T', miss: face === 'T' }, { speed, bust });
          for (let i = 1; i < tl.cues.length; i++) assert.ok(tl.cues[i - 1].tick <= tl.cues[i].tick, `${face} ${speed}× #${i}`);
          for (const c of tl.cues) assert.ok(c.tick >= 0 && c.tick < tl.length, `${c.id} tick ${c.tick}`);
          const inst = tl.cues.filter((c) => c.id === 'instant');
          assert.deepStrictEqual(inst.map((c) => c.tick), [tl.land + 8]);
          for (const c of tl.cues) assert.ok(['sfx', 'fx', 'ui', 'text', 'screen'].includes(c.kind), c.kind);
        }
      }
    }
  });

  test('§18.3 sfx 큐 id 는 constants.SFX_NAMES 에 있는 이름이다', async () => {
    const { SFX_NAMES } = await import('../../src/shared/constants.js');
    const tl = [build({ face: 'H', streakAt: 2, tableIndex: 1, called: 'H', hit: true }, { bust: bustCheck(true) }),
      build({ face: 'T', called: 'H', hit: false, miss: true, bustRisk: true }, { bust: bustCheck(false) }), build({ face: 'E' })];
    for (const c of tl.flatMap((t) => t.cues).filter((x) => x.kind === 'sfx')) assert.ok(SFX_NAMES.includes(c.id), c.id);
  });
});

describe('계약 §18.3 / ART_BIBLE §11.1 점멸·플래시 한도', () => {
  const all = [];
  for (const speed of [1, 1.5, 2]) {
    for (const reduceFx of [false, true]) {
      for (const face of ['H', 'T', 'E']) {
        for (const bust of [null, bustCheck(true), bustCheck(false)]) all.push({ speed, reduceFx, face, bust });
      }
    }
  }
  const tlOf = (o) => build({ face: o.face, bustRisk: o.bust !== null, tripAfter: 5 }, { speed: o.speed, reduceFx: o.reduceFx, bust: o.bust });

  test('§11.1-4 글리치: 토스당 최대 1회, 지속 ≤ 8틱', () => {
    for (const o of all) {
      const g = tlOf(o).cues.filter((c) => c.kind === 'screen' && c.id === 'glitch');
      assert.ok(g.length <= 1, JSON.stringify(o));
      for (const c of g) assert.ok(c.ticks <= 8);
    }
  });

  test('§11.1-2·3 전체 화면 효과: 비네트 ≤ 12틱, 테이블 플래시 1틱, 화면 큐에 흰색 전면 플래시 없음', () => {
    for (const o of all) {
      for (const c of tlOf(o).cues.filter((x) => x.kind === 'screen')) {
        assert.ok(['tableFlash', 'glitch', 'vignette', 'bgSpeed'].includes(c.id), c.id);
        if (c.id === 'vignette') assert.ok(c.ticks <= 12 && c.color !== 'white', JSON.stringify(c));
        if (c.id === 'tableFlash') assert.equal(c.ticks, 1);
      }
    }
  });

  test('§11.2 reduceFx: 글리치·비네트 큐 0개(모든 조합)', () => {
    for (const o of all.filter((x) => x.reduceFx)) {
      assert.ok(!tlOf(o).cues.some((c) => c.id === 'glitch' || c.id === 'vignette'), JSON.stringify(o));
    }
  });

  test('§11.1-3 넓은 면 변화(비네트)는 토스당 최대 1회(1초 1회 이하 — 토스 길이 ≥ 85틱)', () => {
    for (const o of all) assert.ok(tlOf(o).cues.filter((c) => c.id === 'vignette').length <= 1, JSON.stringify(o));
  });
});

describe('계약 §18.3 파이프라인·정산 타임라인', () => {
  test('§18.3 / ART §10 nextTossStart: prevStart + land − 1 — 1× 0 → 46, 2× 100 → 134, 1.5× 10 → 48', () => {
    assert.equal(nextTossStart(0, build()), 46);
    assert.equal(nextTossStart(100, build({}, { speed: 2 })), 134);
    assert.equal(nextTossStart(10, build({}, { speed: 1.5 })), 48);
  });

  test('§18.3 cashoutTimeline: mult 12(<13) → multTicks 0, 코인 i 는 12i, length 36', () => {
    assert.deepStrictEqual(cashoutTimeline({ coins: 3, mult: 12 }), { length: 36, multTicks: 0, steps: [{ tick: 0, index: 0 }, { tick: 12, index: 1 }, { tick: 24, index: 2 }] });
  });

  test('§18.3 cashoutTimeline: mult 13 경계 → multTicks 6, steps 6·18, length 30', () => {
    assert.deepStrictEqual(cashoutTimeline({ coins: 2, mult: 13 }), { length: 30, multTicks: 6, steps: [{ tick: 6, index: 0 }, { tick: 18, index: 1 }] });
  });

  test('§18.3 cashoutTimeline: 빈 정산(coins 0) → steps [], length = multTicks', () => {
    assert.deepStrictEqual(cashoutTimeline({ coins: 0, mult: 10 }), { length: 0, multTicks: 0, steps: [] });
    assert.deepStrictEqual(cashoutTimeline({ coins: 0, mult: 22 }), { length: 6, multTicks: 6, steps: [] });
  });

  test('§18.3 cashoutTimeline: TABLE_MAX 10 코인 → 마지막 tick 6 + 108 = 114, length 126', () => {
    const t = cashoutTimeline({ coins: 10, mult: 20 });
    assert.equal(t.steps.length, 10);
    assert.deepStrictEqual(t.steps[9], { tick: 114, index: 9 });
    assert.equal(t.length, 126);
  });
});

describe('계약 §18.3 순수성·직렬화', () => {
  test('§18.3 같은 입력 → 같은 Timeline(결정론, 난수 없음)', () => {
    assertDeterministic(() => build({ face: 'E', streakAt: 2, tableIndex: 1 }, { speed: 1.5, flick: 9 }), { runs: 3 });
  });

  test('§0.5 ev·opts 를 변경하지 않는다', () => {
    const input = { ev: tossEv({ face: 'T', bustRisk: true }), opts: { from: { ...FROM }, to: { ...TO }, speed: 2, reduceFx: true, flick: 3, bust: bustCheck(true) } };
    assertNotMutated(input, (x) => buildTossTimeline(x.ev, x.opts));
  });

  test('§0.5 Timeline 은 JSON 직렬화 가능', () => {
    assertJsonRoundTrip(build({ face: 'H', called: 'H', hit: true, bustRisk: true }, { bust: bustCheck(false) }));
  });

  test('§18.3 이벤트 토스 연출(§12 event.toss): {face, called:null} 최소 필드로도 같은 길이·프레임', () => {
    const tl = buildTossTimeline({ face: 'T', called: null }, { from: FROM, to: TO });
    assert.equal(tl.length, 97);
    assert.equal(tl.land, 47);
    assert.deepStrictEqual(tl.frames.map((f) => f.frame), FRAMES_1X.T);
    assert.ok(!tl.cues.some((c) => c.id === 'resonance' || c.id === 'goldRim' || c.id === 'greyX' || c.id === 'bustRoll'));
  });
});
