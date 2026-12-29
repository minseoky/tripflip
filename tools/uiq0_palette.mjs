// UIQ0 캡처 픽셀 통계(의존성 0): PNG 를 직접 디코드해 trip32 최근접 색으로 분류하고 색 계열 비율을 센다.
// usage: node tools/uiq0_palette.mjs out/uiq0/*.png [--json]   (열: 파일 | 보라+마젠타 | 바탕(인디고) | 난색 | 시안 | 라임 | 중성)
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const PAL = ['#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa'].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
// 계열: bg(0~2 어두운 바탕) · purple(3,4,6,19,20,21) · magenta(5,7,8,9,10) · warm(22~28) · cyan(11~14) · lime(15~18) · neutral(29~31)
const FAMILY = ['bg', 'bg', 'bg', 'purple', 'purple', 'magenta', 'purple', 'magenta', 'magenta', 'magenta', 'magenta', 'cyan', 'cyan', 'cyan', 'cyan', 'lime', 'lime', 'lime', 'lime', 'purple', 'purple', 'purple', 'warm', 'warm', 'warm', 'warm', 'warm', 'warm', 'warm', 'neutral', 'neutral', 'neutral'];
const FAMS = ['bg', 'purple', 'magenta', 'warm', 'cyan', 'lime', 'neutral'];

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not png');
  let pos = 8; let w = 0; let h = 0; let bitDepth = 8; let colorType = 6; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); const type = buf.toString('ascii', pos + 4, pos + 8); const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; if (data[12] !== 0) throw new Error('interlaced'); }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('bit depth ' + bitDepth);
  const bpp = { 2: 3, 6: 4, 0: 1, 4: 2 }[colorType];
  if (!bpp) throw new Error('color type ' + colorType);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp; const out = Buffer.alloc(w * h * bpp);
  let ip = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[ip++]; const row = out.subarray(y * stride, (y + 1) * stride); const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0; const b = prev ? prev[x] : 0; const c = prev && x >= bpp ? prev[x - bpp] : 0; const v = raw[ip++];
      let r;
      if (f === 0) r = v; else if (f === 1) r = v + a; else if (f === 2) r = v + b; else if (f === 3) r = v + ((a + b) >> 1);
      else { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      row[x] = r & 255;
    }
  }
  return { w, h, bpp, data: out };
}

const cache = new Map();
function nearest(r, g, b) {
  const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  let i = cache.get(k);
  if (i !== undefined) return i;
  let best = 0; let bd = 1e9;
  for (let j = 0; j < PAL.length; j++) { const p = PAL[j]; const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; best = j; } }
  cache.set(k, best);
  return best;
}

export function stats(file, { box = null } = {}) {
  const im = decodePng(fs.readFileSync(file));
  const cnt = new Array(32).fill(0); let n = 0;
  const [x0, y0, x1, y1] = box ? [Math.floor(box[0] * im.w / 640), Math.floor(box[1] * im.h / 360), Math.floor(box[2] * im.w / 640), Math.floor(box[3] * im.h / 360)] : [0, 0, im.w, im.h];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * im.w + x) * im.bpp; cnt[nearest(im.data[o], im.data[o + 1], im.data[o + 2])]++; n++; }
  const fam = Object.fromEntries(FAMS.map((f) => [f, 0]));
  cnt.forEach((c, i) => { fam[FAMILY[i]] += c; });
  const pct = Object.fromEntries(FAMS.map((f) => [f, Math.round((fam[f] / n) * 1000) / 10]));
  pct.purpleMagenta = Math.round(((fam.purple + fam.magenta) / n) * 1000) / 10;
  pct.purpleMagentaNonBg = n - fam.bg > 0 ? Math.round(((fam.purple + fam.magenta) / (n - fam.bg)) * 1000) / 10 : 0;
  return { file: path.basename(file), w: im.w, h: im.h, n, pct, top: cnt.map((c, i) => [i, Math.round((c / n) * 1000) / 10]).sort((a, b) => b[1] - a[1]).slice(0, 6) };
}

if (process.argv[1] && process.argv[1].endsWith('uiq0_palette.mjs')) {
  const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const json = process.argv.includes('--json');
  const boxArg = process.argv.find((a) => a.startsWith('--box='));
  const box = boxArg ? boxArg.slice(6).split(',').map(Number) : null;
  const rows = files.map((f) => stats(f, { box }));
  if (json) { console.log(JSON.stringify(rows, null, 1)); }
  else {
    console.log('| 파일 | 보라+마젠타 | (바탕 제외) | 바탕 | 보라 | 마젠타 | 난색 | 시안 | 라임 | 중성 |');
    console.log('|---|---|---|---|---|---|---|---|---|---|');
    for (const r of rows) console.log(`| ${r.file} | ${r.pct.purpleMagenta}% | ${r.pct.purpleMagentaNonBg}% | ${r.pct.bg}% | ${r.pct.purple}% | ${r.pct.magenta}% | ${r.pct.warm}% | ${r.pct.cyan}% | ${r.pct.lime}% | ${r.pct.neutral}% |`);
  }
}
