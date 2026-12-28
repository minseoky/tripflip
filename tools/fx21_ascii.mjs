// FX21: 열기 배지 격자를 ASCII 로 찍어 모양을 확인한다. usage: node tools/fx21_ascii.mjs sm 5 [7 ...]
import { badgeGrid } from '../src/client/gfx/heaticon.js';
const [size, ...ns] = process.argv.slice(2);
const ch = { '-1': '.', 0: '#', 31: 'W' };
for (const n of ns) {
  console.log(`${size} n=${n}`);
  for (const row of badgeGrid(size, n === 'x' ? null : Number(n))) console.log(row.map((v) => ch[v] ?? (v === 29 || v === 26 || v === 23 || v === 7 ? 'o' : 'i')).join(''));
}
