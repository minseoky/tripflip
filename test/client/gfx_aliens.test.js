// gfx/aliens.js 순수 부분: 스프라이트 분석(눈·부유형)·idle/피격/공격 모션 규칙·깜빡임 일정. 실제 에셋으로도 검증.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { analyzeSprite, STAR_EYED_IDS, idleOffsets, hitFrame, attackOffset, blinkSchedule } from '../../src/client/gfx/aliens.js';
import { nearestIndex } from '../../src/client/gfx/sprites.js';
import { decodePng } from '../helpers/png.js';

function toIdx(png) {
  const idx = new Uint8Array(png.w * png.h);
  for (let i = 0; i < idx.length; i++) idx[i] = png.rgba[i * 4 + 3] < 128 ? 255 : nearestIndex(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2]);
  return idx;
}

function synth() {
  const w = 64; const h = 64;
  const idx = new Uint8Array(w * h).fill(255);
  const fillRect = (x, y, rw, rh, v) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) idx[(y + j) * w + x + i] = v; };
  fillRect(16, 10, 32, 50, 9); // 몸통(마젠타)
  fillRect(16, 10, 32, 1, 6); // 윗 외곽선
  fillRect(22, 20, 6, 6, 31); // 눈 흰자
  fillRect(24, 22, 2, 2, 4); // 동공
  fillRect(36, 20, 6, 6, 31);
  fillRect(38, 22, 2, 2, 4);
  return { w, h, idx };
}

test('analyzeSprite: bbox·눈 2개·채움색(몸통색)·접지형', () => {
  const { w, h, idx } = synth();
  const a = analyzeSprite(idx, w, h);
  assert.deepEqual(a.bbox, { x: 16, y: 10, w: 32, h: 50 });
  assert.equal(a.eyes.length, 2);
  assert.equal(a.eyes[0].fill, 9);
  assert.equal(a.eyes[0].x, 22);
  assert.ok(a.eyes[0].pixels.length >= 36);
  assert.equal(a.floating, false);
  assert.deepEqual(a.bands, [0.2, 0.65]);
});

test('analyzeSprite: 바닥이 좁은 실루엣은 부유형, 빈 이미지는 안전', () => {
  const w = 64; const h = 64;
  const idx = new Uint8Array(w * h).fill(255);
  for (let y = 10; y < 50; y++) for (let x = 12; x < 52; x++) idx[y * w + x] = 17;
  for (let y = 50; y < 56; y++) for (let x = 31; x < 33; x++) idx[y * w + x] = 17; // 가는 꼬리
  assert.equal(analyzeSprite(idx, w, h).floating, true);
  const empty = analyzeSprite(new Uint8Array(w * h).fill(255), w, h);
  assert.deepEqual(empty.eyes, []);
});

test('analyzeSprite: 흰 면적이 크거나 동공이 없으면 눈이 아니다', () => {
  const w = 64; const h = 64;
  const idx = new Uint8Array(w * h).fill(255);
  for (let y = 8; y < 60; y++) for (let x = 8; x < 56; x++) idx[y * w + x] = 9;
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) idx[y * w + x] = 31; // 20×20=400 > 120
  for (let y = 20; y < 23; y++) for (let x = 40; x < 43; x++) idx[y * w + x] = 31; // 동공 없는 3×3 흰 점
  assert.equal(analyzeSprite(idx, w, h).eyes.length, 0);
});

test('실제 외계인·종족·보스 스프라이트: 분석이 항상 끝나고 눈은 대부분 검출된다', () => {
  let total = 0; let withEyes = 0;
  for (const dir of ['aliens', 'species', 'bosses']) {
    for (const f of readdirSync(new URL(`../../assets/${dir}/`, import.meta.url))) {
      if (!f.endsWith('.png')) continue;
      const png = decodePng(new URL(`../../assets/${dir}/${f}`, import.meta.url).pathname);
      if (png.w !== 64 || png.h !== 64) continue;
      const a = analyzeSprite(toIdx(png), png.w, png.h);
      total++;
      assert.ok(a.bbox.w > 8 && a.bbox.h > 8, f);
      assert.ok(a.eyes.length <= 4, f);
      for (const e of a.eyes) { assert.ok(e.fill >= 0 && e.fill < 32 && e.fill !== 31, f); assert.ok(e.pixels.length >= 1, f); }
      if (a.eyes.length) withEyes++;
    }
  }
  assert.ok(total >= 60, `스프라이트 ${total}개`);
  assert.ok(withEyes / total >= 0.6, `눈 검출 ${withEyes}/${total}`);
});

test('idleOffsets: 보빙 ±1(부유 ±2)·75틱 주기·스쿼시는 보빙과 같은 방향', () => {
  for (let t = 0; t < 300; t++) {
    const o = idleOffsets(t);
    assert.ok(Math.abs(o.bob) <= 1 && Math.abs(o.topExtra) <= 1 && Math.abs(o.topX) <= 1);
    const f = idleOffsets(t, { floating: true });
    assert.ok(Math.abs(f.bob) <= 2);
    assert.equal(f.topExtra, 0);
    assert.equal(JSON.stringify(idleOffsets(t)), JSON.stringify(idleOffsets(t + 450))); // lcm(75,90)=450
    if (o.bob === 1) assert.equal(o.topExtra, 1);
    if (o.bob === -1) assert.equal(o.topExtra, -1);
  }
  assert.equal(idleOffsets(0).bob, 0);
});

test('hitFrame: 0~1 플래시, 2~7 ±2 흔들림+색수차, 8~13 복귀, 14 종료', () => {
  assert.equal(hitFrame(0).flash, true);
  assert.equal(hitFrame(1).flash, true);
  assert.deepEqual([2, 3, 4, 5, 6, 7].map((t) => hitFrame(t, 1).dx), [2, 2, -2, -2, 2, 2]);
  assert.equal(hitFrame(5, 1).chroma, 1);
  assert.equal(hitFrame(8).chroma, 0);
  assert.equal(hitFrame(13).dx, 0);
  assert.equal(hitFrame(14), null);
  assert.equal(hitFrame(3, -1).dx, -2);
});

test('attackOffset: 6틱 나가기(감속)·4틱 정지·8틱 복귀, 18틱에 종료', () => {
  const o = Array.from({ length: 18 }, (_, t) => attackOffset(t));
  assert.equal(o[5], 8);
  assert.deepEqual(o.slice(6, 10), [8, 8, 8, 8]);
  for (let t = 1; t < 6; t++) assert.ok(o[t] > o[t - 1]);
  for (let t = 11; t < 18; t++) assert.ok(o[t] < o[t - 1]);
  assert.ok(o[17] <= 0.2);
  assert.equal(attackOffset(18), null);
  // easeOut: 앞 구간이 더 빠르다
  assert.ok(o[0] - 0 > o[5] - o[4]);
});

test('blinkSchedule: 간격 180~300틱, 20% 는 12틱 뒤 한 번 더, 시드 결정론', () => {
  const a = blinkSchedule(7);
  const b = blinkSchedule(7);
  let again = 0; let n = 0;
  for (let i = 0; i < 400; i++) {
    const v = a();
    assert.equal(v, b());
    if (v === 12) again++; else { assert.ok(v >= 180 && v <= 300); n++; }
  }
  assert.ok(again > 0 && again < n * 0.4, `again ${again}/${n}`);
});

test('bodies: 부유형 체형 표(orb·jelly·cosmic)·종족/보스 예외·모르면 null', async () => {
  const { isFloatingId } = await import('../../src/client/gfx/bodies.js');
  assert.equal(isFloatingId('alien_chroma_wisp'), true); // cosmic
  assert.equal(isFloatingId('alien_bell_golem'), false); // crystal
  assert.equal(isFloatingId('species_echo'), true);
  assert.equal(isFloatingId('species_glim'), false);
  assert.equal(isFloatingId('boss_moon_moth_sat1'), true);
  assert.equal(isFloatingId('alien_nonexistent'), null);
});

// ───────── CHAR2: 글림 별 동공(흰자 + yellow 별)을 눈으로 검출 ─────────
function loadIdx(rel) {
  const png = decodePng(new URL(`../../assets/${rel}`, import.meta.url).pathname);
  return { w: png.w, h: png.h, idx: toIdx(png) };
}
const WHITE_IDX = 31;
const isStar = (v) => v >= 26 && v <= 28;

test('CHAR2 글림 전신: 눈이 정확히 둘, 각 눈은 별 동공을 포함하고 깜빡임 픽셀에 별이 들어간다', () => {
  const { w, h, idx } = loadIdx('species/species_glim.png');
  const a = analyzeSprite(idx, w, h, { starPupil: true });
  assert.equal(a.eyes.length, 2);
  const [l, r] = [...a.eyes].sort((p, q) => p.x - q.x);
  assert.ok(l.x >= 24 && l.x + l.w - 1 <= 34 && r.x >= 38 && r.x + r.w - 1 <= 47, `눈 상자 ${JSON.stringify([l, r].map((e) => [e.x, e.y, e.w, e.h]))}`);
  for (const e of a.eyes) {
    const inBox = [];
    for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) if (isStar(idx[y * w + x])) inBox.push(y * w + x);
    assert.ok(inBox.length >= 8, '눈 상자 안에 별 픽셀');
    for (const p of inBox) assert.ok(e.pixels.includes(p), '별 픽셀은 깜빡일 때 함께 덮인다');
    assert.ok(e.pixels.some((p) => idx[p] === WHITE_IDX), '흰자도 덮인다');
    assert.ok(e.pixels.every((p) => idx[p] !== 6), '외곽선(T06)은 보존');
    assert.equal(e.fill, 20, '채움색 = 머리 violet_3');
    assert.ok(e.h >= 6);
  }
});

test('CHAR2 글림 깜빡임은 눈 밖(안테나 별·옷깃·금화·펜던트)을 건드리지 않는다', () => {
  const { w, h, idx } = loadIdx('species/species_glim.png');
  const a = analyzeSprite(idx, w, h, { starPupil: true });
  for (const p of a.eyes.flatMap((e) => e.pixels)) {
    const x = p % w; const y = Math.floor(p / w);
    assert.ok(y >= 17 && y <= 31, `눈 행 밖 픽셀 (${x},${y})`);
    assert.ok(x >= 24 && x <= 47, `눈 열 밖 픽셀 (${x},${y})`);
    assert.notEqual(idx[p], 13, '펜던트(cyan) 불변');
  }
});

test('CHAR2 글림 초상: 눈 둘, 별 동공 포함', () => {
  const { w, h, idx } = loadIdx('portraits/portrait_glim.png');
  const a = analyzeSprite(idx, w, h, { starPupil: true });
  assert.equal(a.eyes.length, 2);
  for (const e of a.eyes) {
    let stars = 0;
    for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) if (isStar(idx[y * w + x])) { stars++; assert.ok(e.pixels.includes(y * w + x)); }
    assert.ok(stars >= 6, '초상 눈 상자 안 별 픽셀');
  }
});

test('CHAR2 별눈 id 는 글림 둘뿐', () => {
  assert.deepEqual([...STAR_EYED_IDS].sort(), ['portrait_glim', 'species_glim']);
});

test('CHAR2 회귀: 글림 외 모든 64×64 스프라이트의 눈 검출(위치·채움색·깜빡임 픽셀)은 수정 전과 동일', () => {
  const base = JSON.parse(readFileSync(new URL('./fixtures/aliens_eyes_baseline.json', import.meta.url), 'utf8'));
  let checked = 0;
  for (const [rel, eyes] of Object.entries(base)) {
    if (/glim/.test(rel)) continue;
    const { w, h, idx } = loadIdx(rel);
    const got = analyzeSprite(idx, w, h).eyes.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h, fill: e.fill, pixels: e.pixels }));
    assert.deepEqual(got, eyes, rel);
    checked++;
  }
  assert.ok(checked >= 60, `기준선 ${checked}개`);
});
