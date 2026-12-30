// FX74: 재화 아이콘 = 분홍 칩 쌓임(icon_res_chip). v2 화면 코드는 옛 별 아이콘(icon_res_shard)을 참조하지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
// v1 규칙(data/keywords.json) 전용으로만 남기는 옛 아이콘 참조 허용 목록
const SHARD_ALLOWED = new Set(['data/keywords.json', 'data/assets_manifest.json', 'assets/icons/icon_res_shard.json']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(p, out); else if (/\.(js|mjs|json)$/.test(e.name)) out.push(p);
  }
  return out;
}

function png(p) {
  const b = fs.readFileSync(path.join(ROOT, p));
  let o = 8; let w = 0; let h = 0; let ct = 0; let bd = 8; let plte = null; let trns = null; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o); const type = b.toString('ascii', o + 4, o + 8);
    if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); ct = b[o + 17]; bd = b[o + 16]; }
    if (type === 'PLTE') plte = b.subarray(o + 8, o + 8 + len);
    if (type === 'tRNS') trns = b.subarray(o + 8, o + 8 + len);
    if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  assert.ok(ct === 6 || ct === 3, "RGBA 또는 팔레트"); assert.equal(bd, 8);
  const bpp = ct === 6 ? 4 : 1; const px = []; const stride = w * bpp; let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0; const up = prev[i]; const c = i >= bpp ? prev[i - bpp] : 0;
      if (f === 1) line[i] = (line[i] + a) & 255;
      else if (f === 2) line[i] = (line[i] + up) & 255;
      else if (f === 3) line[i] = (line[i] + ((a + up) >> 1)) & 255;
      else if (f === 4) { const pp = a + up - c; const pa = Math.abs(pp - a); const pb = Math.abs(pp - up); const pc = Math.abs(pp - c); line[i] = (line[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c)) & 255; }
    }
    for (let x = 0; x < w; x++) {
      if (ct === 6) px.push([line[x * 4], line[x * 4 + 1], line[x * 4 + 2], line[x * 4 + 3]]);
      else { const k = line[x]; px.push([plte[k * 3], plte[k * 3 + 1], plte[k * 3 + 2], trns && k < trns.length ? trns[k] : 255]); }
    }
    prev = line;
  }
  return { w, h, px };
}

test('v2 화면 코드·데이터는 icon_res_shard 를 참조하지 않는다(허용 목록 제외)', () => {
  const files = [...walk('src'), ...walk('data/v2'), 'data/keywords.json', 'data/assets_manifest.json'];
  const bad = files.filter((f) => !SHARD_ALLOWED.has(f) && read(f).includes('icon_res_shard'));
  assert.deepEqual(bad, []);
});

test('icon_res_chip: 크기·앵커가 옛 재화 아이콘과 같다(12×12, 프레임 1)', () => {
  const a = JSON.parse(read('assets/icons/icon_res_chip.json'));
  const b = JSON.parse(read('assets/icons/icon_res_shard.json'));
  assert.deepEqual(a.size, b.size); assert.equal(a.frames, b.frames); assert.equal(a.kind, b.kind);
  const im = png('assets/icons/icon_res_chip.png');
  assert.deepEqual([im.w, im.h], [12, 12]);
});

test('icon_res_chip: 분홍 픽셀 비율·흰 줄무늬·어두운 외곽선이 있다', () => {
  const { px } = png('assets/icons/icon_res_chip.png');
  const solid = px.filter((p) => p[3] > 0);
  const pink = solid.filter(([r, g, b]) => r > 110 && r > g * 1.5 && b > g * 1.2);
  const white = solid.filter(([r, g, b]) => r > 200 && g > 200 && b > 200);
  const dark = solid.filter(([r, g, b]) => r + g + b < 200);
  assert.ok(pink.length / solid.length >= 0.45, `분홍 비율 ${pink.length}/${solid.length}`);
  assert.ok(white.length >= 6, '가장자리 흰 줄무늬');
  assert.ok(dark.length >= 20, '어두운 외곽선');
});

test('아이콘 사용처 id 는 모두 매니페스트에 등록돼 있고 파일이 있다', () => {
  const man = JSON.parse(read('data/assets_manifest.json'));
  const ids = new Map((man.assets || man).map?.((a) => [a.id, a.file]) ?? []);
  const used = new Set();
  for (const f of walk('src')) for (const m of read(f).matchAll(/icon_res_[a-z]+/g)) used.add(m[0]);
  for (const f of ['data/v2/keywords.json']) for (const m of read(f).matchAll(/icon_res_[a-z]+/g)) used.add(m[0]);
  assert.ok(used.has('icon_res_chip'));
  for (const id of used) {
    assert.ok(ids.has(id), `${id} 매니페스트 등록`);
    assert.ok(fs.existsSync(path.join(ROOT, ids.get(id))), `${id} 파일`);
  }
});
