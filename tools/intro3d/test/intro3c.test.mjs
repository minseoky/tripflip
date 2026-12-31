// INTRO3C(C7–C8 평면화·도착·이음) 단위 테스트: 글림 스프라이트 일관성(CHAR1 §5.2), 채움 순서, 전역 격자 트랙(A안), 도착 바닥 B, 해석 타임라인 키.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLIM_FRONT, GLIM_BACK, GLIM_ORDER, GLIM_PAL, GLIM_ORDER_ALPHA } from '../../../assets/intro3d/scene/glim_sprites.js';
import { glimAtlasData, glimRect, GLIM_SPRITE, TICKETS, ticketScale, counterState } from '../../../assets/intro3d/scene/arrival.js';
import { globalHeightAt, lofiAt } from '../../../assets/intro3d/scene/lofi.js';
import { resolveTimeline } from '../../../assets/intro3d/scene/cuts.js';
import { evalTrack } from '../../../assets/intro3d/scene/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/intro3d/timeline.json'), 'utf8'));
const R = resolveTimeline(TL);
const hex = (k) => GLIM_PAL[k];

// 최소 PNG 디코더(8 bit RGBA, 비인터레이스) — species_glim.png 대조용
function decodeRGBA(file) {
  const buf = fs.readFileSync(file);
  let pos = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), d = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    else if (type === 'IDAT') idat.push(d);
    pos += 12 + len;
  }
  assert.equal(ct, 6, 'RGBA PNG 기대');
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = 4, stride = w * bpp, out = Buffer.alloc(w * h * bpp);
  let ip = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[ip++];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out[y * stride + x] = (raw[ip++] + pred) & 255;
    }
  }
  return { w, h, px: (x, y) => [...out.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)] };
}

test('글림 정면 = species_glim.png 픽셀 단위 동일(CHAR1 §5.2) · 10색만', () => {
  const png = decodeRGBA(path.join(ROOT, 'assets/species/species_glim.png'));
  assert.equal(png.w, 64); assert.equal(GLIM_FRONT.length, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const [r, g, b, a] = png.px(x, y), ch = GLIM_FRONT[y][x];
    if (!a) { assert.equal(ch, '.', `투명 ${x},${y}`); continue; }
    assert.equal(hex(ch), '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''), `색 ${x},${y}`);
  }
  assert.equal(Object.keys(GLIM_PAL).length, 10);
});

test('글림 뒷모습: 팔레트 ⊆ 정면 10색, 경계 폭·높이 정면 ±2 px, 안테나 별 2 성분, 눈·옷깃·펜던트·금화 색 없음', () => {
  const bbox = (rows) => { let x0 = 64, y0 = 64, x1 = -1, y1 = -1; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } })); return [x1 - x0 + 1, y1 - y0 + 1]; };
  const [fw, fh] = bbox(GLIM_FRONT), [bw, bh] = bbox(GLIM_BACK);
  assert.ok(Math.abs(fw - bw) <= 2 && Math.abs(fh - bh) <= 2, `정면 ${fw}×${fh} 뒷모습 ${bw}×${bh}`);
  const used = new Set(GLIM_BACK.join('').replace(/\./g, ''));
  for (const c of used) assert.ok(c in GLIM_PAL, c);
  for (const c of ['w', 'k', 'c']) assert.ok(!used.has(c), `뒷모습에 ${c}(흰자·옷깃·펜던트) 없음`);
  // 위 12행의 노랑(별) 4-연결 성분 = 2
  const seen = new Set(); let comps = 0;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 64; x++) {
    if (!'yY'.includes(GLIM_BACK[y][x]) || seen.has(y * 64 + x)) continue;
    comps++; const st = [[x, y]];
    while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a > 63 || b > 11 || seen.has(b * 64 + a) || !'yY'.includes(GLIM_BACK[b][a])) continue; seen.add(b * 64 + a); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
  }
  assert.equal(comps, 2);
});

test('채움 순서(CHAR1 §2.4): 별눈 < 1 · 안테나 별 1–2 · 펜던트 3.5 · 금화 마지막(5.3) · 전 텍셀 정의', () => {
  const ord = (x, y) => GLIM_ORDER_ALPHA.indexOf(GLIM_ORDER[y][x]) / 10;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const c = GLIM_FRONT[y][x];
    assert.equal(GLIM_ORDER[y][x] === '.', c === '.', `${x},${y}`);
    if (c === '.') continue;
    const o = ord(x, y);
    assert.ok(o >= 0 && o <= 6);
    if (c === 'w' && y <= 31) assert.ok(o < 1, `흰자 ${x},${y} = ${o}`);           // 흰자는 전부 눈(0단계)
    if (c === 'c') assert.equal(o, 3.5);                                  // 펜던트
    if ('yY'.includes(c) && y <= 9) assert.ok(o >= 1 && o < 2);           // 안테나 별
    if ('yY'.includes(c) && x >= 46 && y >= 34 && y <= 39) assert.equal(o, 5.3);   // 금화
  }
  // 아틀라스: 알파 = 1 + 순서색인(정면), 1(뒷모습), 0(투명)
  const d = glimAtlasData();
  assert.equal(d.length, 128 * 64 * 4);
  assert.equal(d[(25 * 128 + 30) * 4 + 3], 1 + GLIM_ORDER_ALPHA.indexOf(GLIM_ORDER[25][30]));
  assert.equal(d[(0 * 128 + 0) * 4 + 3], 0);
});

test('전역 격자 트랙 lofi.globalHeight(A안): 135→180→216→270→360, 540p 는 약수로 올림, 트랙 없으면 null', () => {
  const at = (f, h) => globalHeightAt(R, f, h);
  assert.deepEqual([1110, 1158, 1182, 1206, 1230, 1499].map((f) => at(f, 1080)), [135, 180, 216, 270, 360, 360]);
  assert.deepEqual([1110, 1182, 1230].map((f) => at(f, 540)), [135, 270, 540]);
  assert.deepEqual([1110, 1230].map((f) => at(f, 2160)), [135, 360]);
  assert.equal(globalHeightAt({ tracks: {} }, 0, 1080), null);
  // 내부 해상도: C8 = 640×360(게임 격자), C7 시작 = 240×135(확정 룩)
  assert.deepEqual([lofiAt(R, 1499, 1920, 1080).iw, lofiAt(R, 1499, 1920, 1080).ih], [640, 360]);
  assert.deepEqual([lofiAt(R, 1110, 1920, 1080).iw, lofiAt(R, 1110, 1920, 1080).ih], [240, 135]);
  // 앞 컷(C1–C4)은 정적 135 그대로
  assert.equal(lofiAt(R, 100, 1920, 1080).ih, 135);
});

test('해석 타임라인: C7·C8 경계·홀드·글림 단계·이음 노출 램프', () => {
  const ct = Object.fromEntries(R.cutTable.map((c) => [c.id, c]));
  assert.deepEqual([ct.c7.start, ct.c7.end, ct.c8.start, ct.c8.end], [1110, 1289, 1290, 1499]);
  assert.equal(R.meta.frames, 1500);
  assert.ok(R.holdFrames.includes(1498) && R.holdFrames.includes(1499));
  const P = (n, f) => evalTrack(R.tracks[n], f);
  assert.equal(P('glim.sprite', 1379), 0); assert.equal(P('glim.sprite', 1380), 1);
  assert.equal(P('glim.fillStage', 1386), 0);                 // 깜빡임
  assert.equal(P('glim.fillStage', 1412), 3.5);               // 펜던트 단독
  assert.equal(P('glim.fillStage', 1428), 6);
  assert.deepEqual([1448, 1449, 1450].map((f) => P('glim.view', f)), [0, 1, 2]);
  assert.equal(P('post.exposure', 1498), P('post.exposure', 1499));
  assert.ok(P('post.exposure', 1497) > P('post.exposure', 1485));
  assert.equal(P('post.palMix', 1290), 1);
  assert.equal(P('post.grid', 1290), 640);
  assert.equal(P('cam.ortho', 1290), 1);
  // 자막 훅 T4 = 영상 뒤(1500) — 영상 위 글자 0
  assert.ok(R.textHooks.some((t) => t.id === 'T4' && t.from === 1500));
});

test('글림 배치·도착 바닥 B: 화면 칸 정수, 번호표는 카펫 위, 창구 패치 끝값 유지', () => {
  const [x0, y0, s] = glimRect(0, 0);
  assert.equal(s, 2); assert.ok(Number.isInteger(x0) && Number.isInteger(y0));
  assert.equal(x0, 320 - 64); assert.equal(y0, 180 - (GLIM_SPRITE.footRow + 1) * 2);
  const carpetEnd = evalTrack(R.tracks['carpet.extend'], 1499), z0 = -1.98, z1 = z0 + 1.5 * carpetEnd;
  assert.ok(z1 > GLIM_SPRITE.anchor[2], '카펫이 글림 발밑까지');
  for (const [x, z] of TICKETS.list) assert.ok(Math.abs(x) + TICKETS.w / 2 <= 0.46 + 1e-9 && z > z0 && z < z1, `번호표 ${x},${z}`);
  assert.equal(ticketScale(0, 0), 0); assert.equal(ticketScale(1, TICKETS.list.length - 1), 1);
  assert.equal(counterState(0).plugAlpha, 0); assert.equal(counterState(1).plugAlpha, 1); assert.equal(counterState(0.3).glassK, 0);
});
