// FX70: 시작 유물 문구가 카드·툴팁 폭에서 몇 줄이 되는지 잰다. 사용: node tools/fx70_measure.mjs [폭들 쉼표, 기본 400,330,200,150]
import { readFileSync } from 'node:fs';
import { wrapText, measureText } from '../src/client/text.js';

const widths = (process.argv[2] ?? '400,330,200,150').split(',').map(Number);
const relics = JSON.parse(readFileSync('data/v2/relics.json', 'utf8')).relics.filter((r) => r.kind === 'starter');
for (const r of relics) {
  const cols = widths.map((w) => `${w}px:${wrapText(r.text, w, 'sm').length}줄`).join('  ');
  console.log(`${r.id.padEnd(18)} ${String(r.text.length).padStart(3)}자 폭${measureText(r.text, 'sm')}px  ${cols}`);
}
