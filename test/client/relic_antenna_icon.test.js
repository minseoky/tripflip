// CHAR2: 유물 「행운 안테나」 아이콘 = 글림 안테나와 같은 모양(가는 줄기 둘 + 끝의 금별 둘, 왼쪽이 크다). 네잎클로버(라임)는 없다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestIndex } from '../../src/client/gfx/sprites.js';
import { decodePng } from '../helpers/png.js';

function load(rel) {
  const png = decodePng(new URL(`../../assets/${rel}`, import.meta.url).pathname);
  const idx = new Uint8Array(png.w * png.h);
  for (let i = 0; i < idx.length; i++) idx[i] = png.rgba[i * 4 + 3] < 128 ? 255 : nearestIndex(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2]);
  return { w: png.w, h: png.h, idx };
}
const isGold = (v) => v >= 26 && v <= 28;
const isLime = (v) => v >= 15 && v <= 18;

function blobs(idx, w, h, pred) {
  const seen = new Uint8Array(w * h);
  const out = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !pred(idx[s])) continue;
    const st = [s]; seen[s] = 1; const pix = [];
    while (st.length) {
      const p = st.pop(); pix.push(p);
      const x = p % w; const y = (p - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (!seen[q] && pred(idx[q])) { seen[q] = 1; st.push(q); }
      }
    }
    const xs = pix.map((p) => p % w); const ys = pix.map((p) => Math.floor(p / w));
    out.push({ n: pix.length, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  return out;
}

test('행운 안테나 아이콘: 24×24, 금별 둘(왼쪽이 큼)이 위쪽 양옆, 라임 없음', () => {
  const { w, h, idx } = load('relics/relic_lucky_antenna.png');
  assert.equal(w, 24); assert.equal(h, 24);
  assert.equal(idx.filter(isLime).length, 0, '네잎클로버(라임) 제거');
  const stars = blobs(idx, w, h, isGold).filter((b) => b.n >= 4).sort((a, b) => a.x0 - b.x0);
  assert.equal(stars.length, 2, '금별 둘');
  const [l, r] = stars;
  assert.ok(l.y1 <= 9 && r.y1 <= 9, '별은 윗부분');
  assert.ok(l.x1 < 12 && r.x0 > 11, '왼쪽·오른쪽으로 갈라짐');
  assert.ok(l.n > r.n, '왼별이 오른별보다 크다(글림 스프라이트와 같은 비대칭)');
});

test('행운 안테나 아이콘: 줄기 둘이 별에서 머리띠까지 이어진다(각 별 아래로 보라 줄기)', () => {
  const { w, h, idx } = load('relics/relic_lucky_antenna.png');
  const stars = blobs(idx, w, h, isGold).filter((b) => b.n >= 4).sort((a, b) => a.x0 - b.x0);
  assert.equal(stars.length, 2);
  for (const s of stars) {
    const cx = Math.round((s.x0 + s.x1) / 2);
    let ys = 0;
    for (let y = s.y1 + 1; y < h; y++) {
      let hit = false;
      // 줄기는 머리띠 쪽으로 비스듬히 내려오므로 ±3px 안에서 찾는다
      for (let x = cx - 3; x <= cx + 3; x++) { const v = idx[y * w + x]; if (v === 19 || v === 20 || v === 21) hit = true; }
      if (hit) ys++; else if (ys) break;
    }
    assert.ok(ys >= 4, `별(x${s.x0}-${s.x1}) 아래 줄기 ${ys}px`);
  }
});

test('행운 안테나 아이콘: 색은 글림 팔레트 안(보라 램프 + 금 램프 + 외곽선)', () => {
  const { idx } = load('relics/relic_lucky_antenna.png');
  const used = new Set(idx);
  used.delete(255);
  const allowed = new Set([4, 6, 19, 20, 21, 26, 27, 28, 29, 30, 31]);
  for (const v of used) assert.ok(allowed.has(v), `허용 밖 색 T${v}`);
  assert.ok([...used].filter((v) => v !== 6).length <= 9);
});
