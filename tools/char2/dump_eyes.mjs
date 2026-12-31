// CHAR2: 글림 눈 영역 인덱스 맵 덤프(. = 투명, 숫자 = trip32 인덱스). usage: node tools/char2/dump_eyes.mjs <rel> <x0> <y0> <x1> <y1>
import { nearestIndex } from '../../src/client/gfx/sprites.js';
import { decodePng } from '../../test/helpers/png.js';

const [rel, x0, y0, x1, y1] = process.argv.slice(2);
const png = decodePng(new URL(`../../assets/${rel}`, import.meta.url).pathname);
for (let y = +y0; y <= +y1; y++) {
  let row = String(y).padStart(2) + ' ';
  for (let x = +x0; x <= +x1; x++) {
    const i = y * png.w + x;
    row += (png.rgba[i * 4 + 3] < 128 ? '.' : String(nearestIndex(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2]))).padStart(3);
  }
  console.log(row);
}
