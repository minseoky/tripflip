// gfx/sprites.js 순수 부분: 프레임 슬라이싱·인덱스 매핑·램프 LUT·배경 사이클·숫자 폰트 배치.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frameRect, nearestIndex, rampLut, rampShiftLut, bgCycleLut, bgLoopFrame, wobbleDx, numberRuns, hasUnsupportedGlyph, lumaOf, rimMask, DARK_LUMA, ringLut, IDENTITY_LUT } from '../../src/client/gfx/sprites.js';
import { PAL } from '../../src/client/text.js';

const ramps = JSON.parse(readFileSync(new URL('../../palette/trip32_ramps.json', import.meta.url), 'utf8'));

test('frameRect: 가로 우선 격자, 범위 밖은 프레임 0', () => {
  const info = { w: 32, h: 32, cols: 13, frames: 78 };
  assert.deepEqual(frameRect(info, 0), { sx: 0, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(frameRect(info, 5), { sx: 160, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(frameRect(info, 13), { sx: 0, sy: 32, sw: 32, sh: 32 }); // 에지 몸체 2행째
  assert.deepEqual(frameRect(info, 99), { sx: 0, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(frameRect({ w: 10, h: 8, cols: 1, frames: 1 }, 3), { sx: 0, sy: 0, sw: 10, sh: 8 }); // 플레이스홀더
});

test('nearestIndex: trip32 32색은 자기 인덱스, 근사색은 최근접', () => {
  PAL.forEach((hex, i) => {
    const r = parseInt(hex.slice(1, 3), 16); const g = parseInt(hex.slice(3, 5), 16); const b = parseInt(hex.slice(5, 7), 16);
    assert.equal(nearestIndex(r, g, b), i);
  });
  assert.equal(nearestIndex(255, 255, 255), 31);
  assert.equal(nearestIndex(0, 0, 0), 0);
});

test('rampLut: 램프 위치 비례 치환, 램프 밖 색 유지, 항등 램프 불변', () => {
  const mauve = rampLut(ramps, 'mauve'); // [6,29,30,31]
  assert.equal(mauve.length, 32);
  assert.equal(mauve[31], 31);
  const cyan = ramps.ramps.cyan; // [6,11,12,13,14]
  assert.equal(mauve[cyan[0]], 6);
  assert.equal(mauve[cyan[4]], 31);
  assert.equal(mauve[cyan[2]], 30);
  const toCyan = rampLut(ramps, 'cyan');
  const orange = ramps.ramps.orange;
  assert.equal(toCyan[orange[4]], cyan[4]); // 가장 밝은 단계 → 가장 밝은 단계
  assert.equal(toCyan[cyan[2]], cyan[2]);
  for (let i = 0; i < 32; i++) assert.ok(toCyan[i] >= 0 && toCyan[i] < 32);
  assert.throws(() => rampLut(ramps, 'nope'));
});

test('rampShiftLut: 한 칸 어둡게, 램프 끝에서 멈춤', () => {
  const dark = rampShiftLut(ramps, -1);
  const m = ramps.ramps.magenta; // [5,7,8,9,10]
  assert.equal(dark[m[3]], m[2]);
  assert.equal(dark[m[0]], m[0]);
  assert.equal(dark[31], 30); // 흰색은 mauve 램프 꼭대기 → 한 칸 아래
  const bright = rampShiftLut(ramps, 9);
  assert.equal(bright[m[0]], m[4]);
});

test('bgCycleLut: step = floor(ticks×fps/60), indices[k] 는 indices[(k − dir·s) mod n]', () => {
  const cycles = [{ layer: 'far', indices: [1, 2, 3, 6], fps: 2, dir: 1 }, { layer: 'far', indices: [9, 20, 13, 17], fps: 6, dir: 1 }, { layer: 'mid', indices: [4, 5], fps: 6, dir: 1 }];
  // 틱 0 → 항등
  assert.deepEqual(bgCycleLut(cycles, 0), [...IDENTITY_LUT]);
  // 30틱(= 120 쿼터): deep s=1, glow s=3
  const lut = bgCycleLut(cycles, 30 * 4);
  assert.equal(lut[1], 6);   // k=0 → (0−1) mod 4 = 3 → 6
  assert.equal(lut[2], 1);
  assert.equal(lut[9], 20);  // glow s=3 → indices[(0−3) mod 4 = 1] = 20
  assert.equal(lut[4], 4);   // 다른 레이어는 영향 없음
  // reduceFx → 항등
  assert.deepEqual(bgCycleLut(cycles, 999, { reduceFx: true }), [...IDENTITY_LUT]);
  // 한 바퀴 후 항등
  assert.deepEqual(bgCycleLut(cycles.slice(0, 1), 4 * 30 * 4), [...IDENTITY_LUT]);
  // dir -1 은 반대 방향
  const rev = bgCycleLut([{ layer: 'far', indices: [1, 2, 3, 6], fps: 2, dir: -1 }], 30 * 4);
  assert.equal(rev[1], 2);
});

test('bgLoopFrame: floor(ticks×fps/60) mod frames, 정지 폴백은 프레임 0', () => {
  const m = { frames: 64, fps: 8 };
  assert.equal(bgLoopFrame(m, 0), 0);
  assert.equal(bgLoopFrame(m, 4 * 7), 0);               // 7틱: 8fps 한 스텝(7.5틱) 전
  assert.equal(bgLoopFrame(m, 4 * 8), 1);
  assert.equal(bgLoopFrame(m, 4 * 60), 8);              // 1초 = 8프레임
  assert.equal(bgLoopFrame(m, 4 * 60 * 8), 0);          // 8초에 한 바퀴(64프레임)
  assert.equal(bgLoopFrame(m, 4 * 60 * 8 + 4 * 8), 1);
  assert.equal(bgLoopFrame(m, 4 * 60, { reduceFx: true }), 0);
  assert.equal(bgLoopFrame(null, 999), 0);
  assert.equal(bgLoopFrame({ frames: 1, fps: 8 }, 999), 0);
  assert.equal(bgLoopFrame(m, -4 * 60), 56);            // 음수 시계도 범위 안
});

test('wobbleDx: 진폭 이내 정수, 주기 반복', () => {
  const w = { amp: 2, period_s: 4, ydiv: 15 };
  for (let y = 0; y < 100; y += 7) for (let t = 0; t < 400; t += 13) {
    const d = wobbleDx(w, y, t);
    assert.ok(Number.isInteger(d) && Math.abs(d) <= 2);
  }
  assert.equal(wobbleDx(w, 10, 0), wobbleDx(w, 10, 240));
});

test('numberRuns: 글자 폭 6·공백 3·허용 문자만, x 는 ×', () => {
  const r = numberRuns('12');
  assert.deepEqual(r.runs.map((v) => [v.frame, v.x]), [[1, 0], [2, 6]]);
  assert.equal(r.width, 11);
  assert.deepEqual(numberRuns('+3x').runs.map((v) => v.frame), [10, 3, 12]);
  assert.deepEqual(numberRuns('a1 2').runs.map((v) => v.x), [0, 9]);
  assert.equal(numberRuns('').width, 0);
  assert.equal(numberRuns('1', { scale: 2 }).runs[0].x, 0);
});

test('ringLut: 6단계/초, 한 바퀴 후 항등, reduceFx 항등', () => {
  const rings = [[9, 24, 27, 17, 13, 20], [10, 21, 14, 18]];
  assert.deepEqual(ringLut(rings, 0), [...IDENTITY_LUT]);
  const l = ringLut(rings, 10); // 1 step
  assert.equal(l[9], 20);
  assert.equal(l[10], 18);
  assert.deepEqual(ringLut(rings, 120), [...IDENTITY_LUT]); // 12 step = lcm(6,4)
  assert.deepEqual(ringLut(rings, 55, { reduceFx: true }), [...IDENTITY_LUT]);
});

test('hasUnsupportedGlyph: 소수점·문자가 섞이면 true(텍스트 폴백), 숫자·+-×%·x·공백은 false', () => {
  assert.equal(hasUnsupportedGlyph('1.5'), true);
  assert.equal(hasUnsupportedGlyph('x1.5'), true);
  assert.equal(hasUnsupportedGlyph('+12 x3 -4% ×2'), false);
  assert.equal(hasUnsupportedGlyph(30), false);
  assert.equal(hasUnsupportedGlyph('A'), true);
});

test('lumaOf: 어두운 스프라이트(눌 계열)는 DARK_LUMA 미만, 밝은 색은 이상', () => {
  assert.ok(lumaOf(new Uint8Array([6, 4, 3, 255, 5])) < DARK_LUMA);
  assert.ok(lumaOf(new Uint8Array([31, 28, 13, 255])) > DARK_LUMA);
  assert.equal(lumaOf(new Uint8Array([255, 255])), 1);
});

test('rimMask: 불투명 픽셀에 닿은 투명 픽셀 = 1, 그 바깥 한 겹 = 2, 안쪽·먼 곳은 0', () => {
  // 5×5, 가운데 한 칸만 불투명
  const idx = new Uint8Array(25).fill(255);
  idx[12] = 3;
  const m = rimMask(idx, 5, 5);
  const at = (x, y) => m[y * 5 + x];
  assert.equal(at(2, 2), 0, '본체 자리');
  for (const [x, y] of [[1, 2], [3, 2], [2, 1], [2, 3]]) assert.equal(at(x, y), 1);
  for (const [x, y] of [[0, 2], [4, 2], [2, 0], [2, 4], [1, 1], [3, 3]]) assert.equal(at(x, y), 2);
  assert.equal(at(0, 0), 0);
  assert.equal(at(4, 4), 0);
});
