// CHAR2: analyzeSprite 눈 검출 결과를 전 64×64 에셋에서 덤프한다(글림 별눈 수정 전/후 회귀 기준선).
// usage: node tools/char2/eyes_baseline.mjs > test/client/fixtures/aliens_eyes_baseline.json
import { readdirSync } from 'node:fs';
import { analyzeSprite } from '../../src/client/gfx/aliens.js';
import { nearestIndex } from '../../src/client/gfx/sprites.js';
import { decodePng } from '../../test/helpers/png.js';

const out = {};
for (const dir of ['aliens', 'species', 'bosses', 'portraits']) {
  for (const f of readdirSync(new URL(`../../assets/${dir}/`, import.meta.url)).sort()) {
    if (!f.endsWith('.png')) continue;
    const png = decodePng(new URL(`../../assets/${dir}/${f}`, import.meta.url).pathname);
    if (png.w !== 64 || png.h !== 64) continue;
    const idx = new Uint8Array(png.w * png.h);
    for (let i = 0; i < idx.length; i++) idx[i] = png.rgba[i * 4 + 3] < 128 ? 255 : nearestIndex(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2]);
    const a = analyzeSprite(idx, png.w, png.h);
    out[`${dir}/${f}`] = a.eyes.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h, fill: e.fill, pixels: e.pixels }));
  }
}
console.log(JSON.stringify(out));
