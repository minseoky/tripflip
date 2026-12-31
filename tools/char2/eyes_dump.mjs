// CHAR2: 에셋 하나의 눈 검출 결과를 JSON 으로. usage: node tools/char2/eyes_dump.mjs <assets 아래 상대경로> <starPupil 0|1>
import { analyzeSprite } from '../../src/client/gfx/aliens.js';
import { nearestIndex } from '../../src/client/gfx/sprites.js';
import { decodePng } from '../../test/helpers/png.js';

const [rel, star] = process.argv.slice(2);
const png = decodePng(new URL(`../../assets/${rel}`, import.meta.url).pathname);
const idx = new Uint8Array(png.w * png.h);
for (let i = 0; i < idx.length; i++) idx[i] = png.rgba[i * 4 + 3] < 128 ? 255 : nearestIndex(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2]);
console.log(JSON.stringify(analyzeSprite(idx, png.w, png.h, { starPupil: star === '1' }).eyes));
