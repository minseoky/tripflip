// 계약 §18.6 viewport.js(rlyeh 그대로) — 640×360 논리 해상도(constants LOGICAL_W/H), 정수 배율·레터박스·DPR·화면↔논리 좌표 변환.
// 기대값은 모두 손으로 계산했다(주석의 식 참조). 구현 모듈: src/client/viewport.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { computeViewport, toLogical, toClient } from '../../src/client/viewport.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

const KEYS = ['canvasH', 'canvasW', 'cssH', 'cssW', 'offsetX', 'offsetY', 'scale'];

function near(actual, expected, label, eps = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= eps, `${label}: ${actual} ≠ ${expected}`);
}

// 손으로 만든 뷰포트(toLogical/toClient 를 computeViewport 와 독립적으로 시험하기 위함)
// 1366×768 dpr1: fit = min(2.134, 2.133) → 2, canvas 1280×720, offset floor(86/2)=43, floor(48/2)=24
const VP_1366 = { scale: 2, canvasW: 1280, canvasH: 720, cssW: 1280, cssH: 720, offsetX: 43, offsetY: 24 };
// 1280×720 dpr2: fit 4 → canvas 2560×1440, css 1280×720, offset 0
const VP_DPR2 = { scale: 4, canvasW: 2560, canvasH: 1440, cssW: 1280, cssH: 720, offsetX: 0, offsetY: 0 };
// 400×300 dpr1: fit = min(0.625, 0.833) = 0.625 → canvas 400×225, offsetY floor(75/2)=37
const VP_SMALL = { scale: 0.625, canvasW: 400, canvasH: 225, cssW: 400, cssH: 225, offsetX: 0, offsetY: 37 };
// 390×844 dpr3(세로 폰): fit = min(1170/640=1.828, 2532/360=7.03) → 1, canvas 640×360,
// css 213.333×120, offsetX floor((390-213.333)/2)=88, offsetY floor((844-120)/2)=362
const VP_PHONE = { scale: 1, canvasW: 640, canvasH: 360, cssW: 640 / 3, cssH: 120, offsetX: 88, offsetY: 362 };

describe('계약 §18.6 computeViewport — 정본 예시', () => {
  test('§18.6 1920×1080 dpr1 → ×3, canvas 1920×1080, offset (0,0)', () => {
    assert.deepStrictEqual(computeViewport(1920, 1080, 1), { scale: 3, canvasW: 1920, canvasH: 1080, cssW: 1920, cssH: 1080, offsetX: 0, offsetY: 0 });
  });

  test('§18.6 1366×768 dpr1 → ×2, canvas 1280×720, 레터박스 offset (43,24)', () => {
    assert.deepStrictEqual(computeViewport(1366, 768, 1), VP_1366);
  });

  test('§18.6 1280×720 dpr2 → fit 4 → ×4, canvas 2560×1440, css 1280×720', () => {
    assert.deepStrictEqual(computeViewport(1280, 720, 2), VP_DPR2);
  });

  test('§18.6 반환 객체는 정확히 7개 키(scale, canvasW, canvasH, cssW, cssH, offsetX, offsetY)', () => {
    assert.deepStrictEqual(Object.keys(computeViewport(1000, 700, 1)).sort(), KEYS);
  });

  test('§18.6 dpr 기본값은 1, forcedScale 기본값은 null', () => {
    assert.deepStrictEqual(computeViewport(1366, 768), computeViewport(1366, 768, 1, null));
    assert.deepStrictEqual(computeViewport(1366, 768), VP_1366);
  });
});

describe('계약 §18.6 computeViewport — 정수 배율과 경계', () => {
  test('§18.6 논리 해상도 그대로(640×360) → ×1, 레터박스 없음', () => {
    assert.deepStrictEqual(computeViewport(640, 360, 1), { scale: 1, canvasW: 640, canvasH: 360, cssW: 640, cssH: 360, offsetX: 0, offsetY: 0 });
  });

  test('§18.6 경계: 1279×720 은 fit 1.998 → 내림 ×1 (offset floor(639/2)=319, 180)', () => {
    assert.deepStrictEqual(computeViewport(1279, 720, 1), { scale: 1, canvasW: 640, canvasH: 360, cssW: 640, cssH: 360, offsetX: 319, offsetY: 180 });
  });

  test('§18.6 경계: 1280×719 는 높이 제한 fit 1.997 → ×1 (offset 320, floor(359/2)=179)', () => {
    assert.deepStrictEqual(computeViewport(1280, 719, 1), { scale: 1, canvasW: 640, canvasH: 360, cssW: 640, cssH: 360, offsetX: 320, offsetY: 179 });
  });

  test('§18.6 경계: 정확히 1280×720 → ×2 (fit 이 정수면 그대로)', () => {
    const vp = computeViewport(1280, 720, 1);
    assert.equal(vp.scale, 2);
    assert.equal(vp.offsetX, 0);
    assert.equal(vp.offsetY, 0);
  });

  test('§18.6 레터박스: 초광폭 2560×1080 → 높이 제한 ×3, 좌우 여백 offsetX (2560-1920)/2=320', () => {
    assert.deepStrictEqual(computeViewport(2560, 1080, 1), { scale: 3, canvasW: 1920, canvasH: 1080, cssW: 1920, cssH: 1080, offsetX: 320, offsetY: 0 });
  });

  test('§18.6 DPR: 세로 폰 390×844 dpr3 → fit 1.828 → ×1, css = 640/3 × 120, offset (88, 362)', () => {
    const vp = computeViewport(390, 844, 3);
    assert.equal(vp.scale, 1);
    assert.equal(vp.canvasW, 640);
    assert.equal(vp.canvasH, 360);
    near(vp.cssW, 640 / 3, 'cssW');
    near(vp.cssH, 120, 'cssH');
    assert.equal(vp.offsetX, 88);
    assert.equal(vp.offsetY, 362);
  });

  test('§18.6 DPR 1.5: 1280×720 → 장치 1920×1080 → ×3, css 는 1280×720 그대로', () => {
    const vp = computeViewport(1280, 720, 1.5);
    assert.equal(vp.scale, 3);
    assert.equal(vp.canvasW, 1920);
    assert.equal(vp.canvasH, 1080);
    near(vp.cssW, 1280, 'cssW');
    near(vp.cssH, 720, 'cssH');
    assert.equal(vp.offsetX, 0);
    assert.equal(vp.offsetY, 0);
  });

  test('§18.6 DPR 1.25: 1366×768 → fit min(2.668, 2.667) → ×2, css 1024×576, offset (171, 96)', () => {
    // cssW = 1280/1.25 = 1024, offsetX = floor((1366-1024)/2) = 171; cssH = 720/1.25 = 576, offsetY = floor(192/2) = 96
    const vp = computeViewport(1366, 768, 1.25);
    assert.equal(vp.scale, 2);
    assert.equal(vp.canvasW, 1280);
    assert.equal(vp.canvasH, 720);
    near(vp.cssW, 1024, 'cssW');
    near(vp.cssH, 576, 'cssH');
    assert.equal(vp.offsetX, 171);
    assert.equal(vp.offsetY, 96);
  });

  test('§18.6 축소(fit<1): 400×300 → 배율 0.625 그대로(내림 안 함), canvas 400×225, offsetY 37', () => {
    assert.deepStrictEqual(computeViewport(400, 300, 1), VP_SMALL);
  });

  test('§18.6 축소(fit<1): canvas 크기는 round — 500×200 → fit 0.5556, canvas round(355.56)=356×200', () => {
    // fit = min(500/640=0.78125, 200/360=0.5556) = 0.5556; offsetX = floor((500-356)/2) = 72
    const vp = computeViewport(500, 200, 1);
    near(vp.scale, 200 / 360, 'scale');
    assert.equal(vp.canvasW, 356);
    assert.equal(vp.canvasH, 200);
    assert.equal(vp.offsetX, 72);
    assert.equal(vp.offsetY, 0);
  });
});

describe('계약 §18.6 computeViewport — forcedScale(세이브 settings.scale ∈ {"auto",2,3,4}, §16)', () => {
  test('§18.6 forcedScale 2 ≤ fit 3 → ×2 강제, 1920×1080 에서 레터박스 (320,180)', () => {
    assert.deepStrictEqual(computeViewport(1920, 1080, 1, 2), { scale: 2, canvasW: 1280, canvasH: 720, cssW: 1280, cssH: 720, offsetX: 320, offsetY: 180 });
  });

  test('§18.6 forcedScale 3 > fit 2.13 → 무시하고 floor(fit)=2', () => {
    assert.deepStrictEqual(computeViewport(1366, 768, 1, 3), VP_1366);
  });

  test('§18.6 forcedScale 4 == fit(2560×1440) → 허용(≤ 비교)', () => {
    assert.equal(computeViewport(2560, 1440, 1, 4).scale, 4);
    assert.equal(computeViewport(1920, 1080, 1, 3).scale, 3);
  });

  test('§18.6 forcedScale 은 장치 픽셀 배율: 1280×720 dpr2 + forced 2 → canvas 1280×720, css 640×360, offset (320,180)', () => {
    const vp = computeViewport(1280, 720, 2, 2);
    assert.equal(vp.scale, 2);
    assert.equal(vp.canvasW, 1280);
    assert.equal(vp.canvasH, 720);
    near(vp.cssW, 640, 'cssW');
    near(vp.cssH, 360, 'cssH');
    assert.equal(vp.offsetX, 320);
    assert.equal(vp.offsetY, 180);
  });

  test('§18.6 forcedScale 이 fit<1 창보다 크면 무시 → 축소 배율 0.625', () => {
    assert.deepStrictEqual(computeViewport(400, 300, 1, 2), VP_SMALL);
  });

  test('§18.6 forcedScale 0·null·"auto" 는 자동 배율', () => {
    assert.deepStrictEqual(computeViewport(1920, 1080, 1, 0), computeViewport(1920, 1080, 1));
    assert.deepStrictEqual(computeViewport(1920, 1080, 1, null), computeViewport(1920, 1080, 1));
    assert.deepStrictEqual(computeViewport(1920, 1080, 1, 'auto'), computeViewport(1920, 1080, 1));
  });
});

describe('계약 §18.6 computeViewport — 성질(여러 창 크기)', () => {
  const sizes = [];
  for (let w = 640; w <= 2600; w += 97) for (let h = 360; h <= 1500; h += 71) sizes.push([w, h]);
  const dprs = [1, 1.5, 2, 3];

  test('§18.6 성질: fit ≥ 1 이면 배율은 정수이고 그보다 한 단계 큰 정수배는 장치 화면에 안 들어간다', () => {
    for (const dpr of dprs) {
      for (const [w, h] of sizes) {
        const vp = computeViewport(w, h, dpr);
        const tag = `${w}×${h}@${dpr}`;
        assert.ok(Number.isInteger(vp.scale) && vp.scale >= 1, `${tag}: scale ${vp.scale}`);
        assert.equal(vp.canvasW, 640 * vp.scale, `${tag}: canvasW`);
        assert.equal(vp.canvasH, 360 * vp.scale, `${tag}: canvasH`);
        assert.ok(640 * (vp.scale + 1) > w * dpr || 360 * (vp.scale + 1) > h * dpr, `${tag}: 더 큰 배율이 들어감`);
      }
    }
  });

  test('§18.6 성질: 캔버스는 창 안, 레터박스 여백 ≥ 0, 중앙 정렬(여백 차 0 이상 2px 미만 — floor 때문)', () => {
    for (const dpr of dprs) {
      for (const [w, h] of sizes) {
        const vp = computeViewport(w, h, dpr);
        const tag = `${w}×${h}@${dpr}`;
        assert.ok(vp.cssW <= w + 1e-9 && vp.cssH <= h + 1e-9, `${tag}: 창 밖`);
        assert.ok(Number.isInteger(vp.offsetX) && Number.isInteger(vp.offsetY), `${tag}: offset 정수`);
        assert.ok(vp.offsetX >= 0 && vp.offsetY >= 0, `${tag}: 음수 offset`);
        const right = w - vp.cssW - vp.offsetX;
        const bottom = h - vp.cssH - vp.offsetY;
        assert.ok(right - vp.offsetX >= -1e-9 && right - vp.offsetX < 2, `${tag}: 좌우 비대칭`);
        assert.ok(bottom - vp.offsetY >= -1e-9 && bottom - vp.offsetY < 2, `${tag}: 상하 비대칭`);
      }
    }
  });

  test('§18.6 성질: css 크기 = 장치 크기 / dpr', () => {
    for (const dpr of dprs) {
      for (const [w, h] of sizes.slice(0, 40)) {
        const vp = computeViewport(w, h, dpr);
        near(vp.cssW, vp.canvasW / dpr, `${w}×${h}@${dpr} cssW`);
        near(vp.cssH, vp.canvasH / dpr, `${w}×${h}@${dpr} cssH`);
      }
    }
  });

  test('§0.4/§0.5 결정론 + JSON 직렬화 가능', () => {
    assertJsonRoundTrip(assertDeterministic(() => computeViewport(1366, 768, 1.25, 2), { runs: 3 }));
  });
});

describe('계약 §18.6 toLogical — 화면 → 논리 좌표(§18.1 onInput 의 논리 좌표)', () => {
  test('§18.6 toLogical: 레터박스 원점(43,24) → (0,0), 중앙(683,384) → (320,180)', () => {
    assert.deepStrictEqual(toLogical(43, 24, VP_1366), { x: 0, y: 0 });
    assert.deepStrictEqual(toLogical(683, 384, VP_1366), { x: 320, y: 180 });
  });

  test('§18.6 toLogical: 마지막 픽셀(1322,743) → (639,359), floor 사용((1279)*0.5=639.5 → 639)', () => {
    assert.deepStrictEqual(toLogical(43 + 1279, 24 + 719, VP_1366), { x: 639, y: 359 });
  });

  test('§18.6 toLogical: 반열린 범위 — x=640 / y=360 에 해당하는 위치는 null', () => {
    assert.equal(toLogical(43 + 1280, 100, VP_1366), null);
    assert.equal(toLogical(100, 24 + 720, VP_1366), null);
  });

  test('§18.6 toLogical: 레터박스 여백(왼쪽·위)은 null — floor(-0.5) = -1 이므로 42.5 도 밖', () => {
    assert.equal(toLogical(42, 100, VP_1366), null);
    assert.equal(toLogical(42.5, 100, VP_1366), null);
    assert.equal(toLogical(100, 23, VP_1366), null);
    assert.equal(toLogical(-5, -5, VP_1366), null);
  });

  test('§18.6 toLogical DPR2: css 좌표를 2로 나눠 내림 — (1279,719) → (639,359), (3,5) → (1,2)', () => {
    assert.deepStrictEqual(toLogical(1279, 719, VP_DPR2), { x: 639, y: 359 });
    assert.deepStrictEqual(toLogical(3, 5, VP_DPR2), { x: 1, y: 2 });
  });

  test('§18.6 toLogical 터치(소수 좌표): 세로 폰 dpr3 — (200.5, 422) → (337, 180)', () => {
    // x = floor((200.5-88) * 3) = floor(337.5) = 337; y = floor((422-362) * 3) = 180
    assert.deepStrictEqual(toLogical(200.5, 422, VP_PHONE), { x: 337, y: 180 });
  });

  test('§18.6 toLogical 터치: 세로 폰의 위·아래 레터박스와 오른쪽 끝', () => {
    assert.equal(toLogical(200, 361, VP_PHONE), null);
    assert.equal(toLogical(200, 482, VP_PHONE), null); // (482-362)*3 = 360 → 밖
    assert.deepStrictEqual(toLogical(301.2, 481.5, VP_PHONE), { x: 639, y: 358 }); // 213.2*3=639.6, 119.5*3=358.5
    assert.equal(toLogical(302, 400, VP_PHONE), null); // 214*3 = 642
  });

  test('§18.6 toLogical 축소 배율(0.625): (399.9, 261.9) → (639, 359), y=262 는 밖', () => {
    assert.deepStrictEqual(toLogical(399.9, 261.9, VP_SMALL), { x: 639, y: 359 });
    assert.equal(toLogical(100, 262, VP_SMALL), null); // 225*1.6 = 360
    assert.deepStrictEqual(toLogical(1, 38, VP_SMALL), { x: 1, y: 1 });
  });

  test('§18.6 손패 터치: 1366×768 에서 손패 중심선 y=312 의 화면 y = 24 + 624 = 648 → 논리 312', () => {
    assert.deepStrictEqual(toLogical(43 + 640, 648, VP_1366), { x: 320, y: 312 });
  });

  test('§18.6 toLogical: 결과는 정수 좌표, 뷰포트 객체를 변경하지 않음', () => {
    const p = assertNotMutated(VP_PHONE, (vp) => toLogical(250.75, 400.25, vp));
    assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
  });
});

describe('계약 §18.6 toClient — 논리 → 화면(역변환)', () => {
  test('§18.6 toClient: (0,0) → offset, (320,180) → (683,384), (639,359) → (1321,742)', () => {
    assert.deepStrictEqual(toClient(0, 0, VP_1366), { clientX: 43, clientY: 24 });
    assert.deepStrictEqual(toClient(320, 180, VP_1366), { clientX: 683, clientY: 384 });
    assert.deepStrictEqual(toClient(639, 359, VP_1366), { clientX: 43 + 1278, clientY: 24 + 718 });
  });

  test('§18.6 toClient DPR2: (100,50) → (200,100) (css 기준)', () => {
    assert.deepStrictEqual(toClient(100, 50, VP_DPR2), { clientX: 200, clientY: 100 });
  });

  test('§18.6 toClient 축소·소수 배율: 400×300 에서 (320,180) → (200, 37+112.5=149.5)', () => {
    const c = toClient(320, 180, VP_SMALL);
    near(c.clientX, 200, 'clientX');
    near(c.clientY, 149.5, 'clientY');
  });

  test('§18.6 toClient 세로 폰 dpr3: (320,180) → (88+106.667, 362+60)', () => {
    const c = toClient(320, 180, VP_PHONE);
    near(c.clientX, 88 + 320 / 3, 'clientX', 1e-6);
    near(c.clientY, 422, 'clientY', 1e-6);
  });

  test('§18.6 왕복: 정수 배율 뷰포트에서 모든 논리 격자점이 toLogical(toClient(p)) = p', () => {
    for (const vp of [VP_1366, VP_DPR2, computeViewport(1920, 1080, 1), computeViewport(2560, 1080, 1)]) {
      for (let x = 0; x < 640; x += 13) {
        for (let y = 0; y < 360; y += 11) {
          const c = toClient(x, y, vp);
          assert.deepStrictEqual(toLogical(c.clientX, c.clientY, vp), { x, y }, `(${x},${y}) scale ${vp.scale}`);
        }
      }
    }
  });

  test('§18.6 왕복: 논리 픽셀 중심은 소수 배율에서도 같은 픽셀로 돌아온다', () => {
    for (const vp of [VP_SMALL, VP_PHONE, computeViewport(500, 200, 1)]) {
      for (let x = 0; x < 640; x += 17) {
        for (let y = 0; y < 360; y += 19) {
          const a = toClient(x, y, vp);
          const b = toClient(x + 1, y + 1, vp);
          assert.deepStrictEqual(toLogical((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, vp), { x, y }, `(${x},${y}) scale ${vp.scale}`);
        }
      }
    }
  });
});
