// 「칠라스 아트 풍」 lofi 채널: 기본값·램프·고정 단계(정수 배율)·결정성.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lofiAt, lofiLevel } from '../../../assets/intro3d/scene/lofi.js';
import { evalTrack } from '../../../assets/intro3d/scene/timeline.js';

const tl = JSON.parse(fs.readFileSync(new URL('../../../assets/intro3d/timeline.json', import.meta.url), 'utf8'));
// INTRO3: 정본 기본값은 lofi.global.height 135(3단계). 프레임별 lofi 단계 검사는 INTRO2 재현(render.sh --gh 0)과 같은 사본으로 한다
const tl0 = { ...tl, lofi: { ...tl.lofi, global: { ...tl.lofi.global, height: 0 } } };

test('S1·S2·S3 녹기 전 = 기본값, 녹기 시작 프레임부터 30프레임에 0, S4 = 0', () => {
  const meltStart = tl.tracks['hand.melt'].keys.find((k, i, a) => k[1] === 0 && a[i + 1] && a[i + 1][1] > 0)[0];
  assert.equal(meltStart, 226);
  for (const f of [0, 60, 119, 120, 209, 210, meltStart]) assert.equal(lofiLevel(tl, f), tl.lofi.default, `f${f}`);
  assert.ok(lofiLevel(tl, meltStart + 1) < tl.lofi.default);
  assert.equal(lofiLevel(tl, meltStart + 30), 0);
  for (let f = meltStart + 30; f < 450; f++) assert.equal(lofiLevel(tl, f), 0);
  // 단조 감소(왕복 없음)
  for (let f = meltStart; f < meltStart + 30; f++) assert.ok(lofiLevel(tl, f + 1) <= lofiLevel(tl, f));
  assert.ok(evalTrack(tl.tracks['hand.melt'], meltStart) === 0 && evalTrack(tl.tracks['hand.melt'], meltStart + 1) > 0);
});

test('기본값 0.55 → 내부 640×360(1080p ×3, 4K ×6), 5bit, 스냅 1 px — 정수 배율만', () => {
  const a = lofiAt(tl0, 60, 1920, 1080), b = lofiAt(tl0, 60, 3840, 2160);
  assert.deepEqual([a.iw, a.ih, a.k], [640, 360, 3]);
  assert.deepEqual([b.iw, b.ih, b.k], [640, 360, 6]);
  assert.equal(a.levels, 31);
  assert.deepEqual(a.snap, [640, 360]);
  for (let f = 0; f < 450; f++) { const l = lofiAt(tl0, f, 1920, 1080); assert.ok(Number.isInteger(l.k) && 1080 % l.ih === 0, `f${f}`); }
});

test('단계는 정해진 값 몇 개뿐(보간 없음): 램프 동안 내부 높이 ∈ {360, 540, 1080}', () => {
  const hs = new Set();
  for (let f = 220; f < 262; f++) hs.add(lofiAt(tl0, f, 1920, 1080).ih);
  assert.deepEqual([...hs].sort((x, y) => x - y), [360, 540, 1080]);
});

test('비교 시트 값(0 / 0.3 / 0.55 / 0.8) 단계: 1080 / 540 / 360 / 270', () => {
  const at = (v) => lofiAt({ ...tl0, lofi: { ...tl0.lofi, default: v } }, 60, 1920, 1080);
  assert.deepEqual([0, 0.3, 0.55, 0.8].map((v) => at(v).ih), [1080, 540, 360, 270]);
  assert.ok(at(0.8).grain > at(0.55).grain && at(0.3).grain < at(0.55).grain);
});

test('lofi 단계 프레임 = timeline intendedSteps 의 lofi_* (이름 있는 의도된 단계)', () => {
  const named = tl0.intendedSteps.filter((s) => s.name.startsWith('lofi_')).map((s) => [s.frame, s.internalHeight]);
  const got = [];
  let prev = null;
  for (let f = 0; f < 450; f++) { const l = lofiAt(tl0, f, 1920, 1080), key = `${l.ih}/${l.levels}`; if (prev && key !== prev) got.push([f, l.ih]); prev = key; }
  assert.deepEqual(got, named);
});

// INTRO2B 전역 저해상도(lofi.global)
const withGlobal = (height, extra = {}) => ({ ...tl, lofi: { ...tl.lofi, global: { ...tl.lofi.global, height, ...extra } } });

test('INTRO3 기본 = lofi.global 135(3단계 확정), height 0(--gh 0) 은 global 키가 없을 때와 같다(INTRO2 재현)', () => {
  assert.equal(tl.lofi.global.height, 135);
  const bare = { ...tl, lofi: { ...tl.lofi } }; delete bare.lofi.global;
  for (let f = 0; f < 450; f++) assert.deepEqual(lofiAt(tl0, f, 1920, 1080), lofiAt(bare, f, 1920, 1080), `f${f}`);
  for (let f = 0; f < 450; f++) assert.deepEqual([lofiAt(tl, f, 1920, 1080).iw, lofiAt(tl, f, 1920, 1080).ih], [240, 135], `f${f}`);
});

test('lofi.global 360/216/135 → 전 프레임 내부 640×360·384×216·240×135, 정수 배율 3·5·8, 무 AA, 스냅 = 내부 px', () => {
  for (const [h, w, k] of [[360, 640, 3], [216, 384, 5], [135, 240, 8]]) {
    const g = withGlobal(h);
    for (let f = 0; f < 450; f++) {
      const l = lofiAt(g, f, 1920, 1080);
      assert.deepEqual([l.iw, l.ih, l.k, l.aa, l.global], [w, h, k, false, true], `h${h} f${f}`);
      assert.deepEqual(l.snap, [640, 360]);   // 스냅 격자는 snapMinGrid 640 보다 거칠어지지 않음(z-fighting 방지)
    }
  }
});

test('lofi.global: 프레임별 단계가 더 거칠면 그쪽(270 < 360), 연속 성분은 그대로 램프', () => {
  const g = withGlobal(360);
  const v08 = { ...g, lofi: { ...g.lofi, default: 0.8 } };
  assert.equal(lofiAt(v08, 60, 1920, 1080).ih, 270);
  const off = lofiAt(tl, 300, 1920, 1080), on = lofiAt(g, 300, 1920, 1080);
  assert.deepEqual([on.grain, on.fogK, on.texK, on.quant], [off.grain, off.fogK, off.texK, off.quant]);
});

test('lofi.global: 같은 입력 → 같은 값(결정성), 약수가 아닌 높이는 거부', () => {
  const g = withGlobal(216);
  for (const f of [0, 165, 240, 300, 449]) assert.deepEqual(lofiAt(g, f, 1920, 1080), lofiAt(JSON.parse(JSON.stringify(g)), f, 1920, 1080));
  assert.throws(() => lofiAt(withGlobal(160), 0, 1920, 1080), /약수/);
});
