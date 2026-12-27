// C1 검수: 손 요약(handLines)이 "other" 이거나 폭이 큰 면 목록.
import { contentV2 } from '../test/helpers/c1_v2.js';
import { handLines, summaryString } from '../src/client/gfx/coinfaces.js';

const c = contentV2();
const bad = [];
for (const x of c.listCoins()) {
  const v = c.coinView({ id: x.id, up: { H: 0, T: 0 } });
  for (const s of handLines(v)) {
    const str = summaryString(s);
    const w = [...str].reduce((a, ch) => a + (/[가-힯]/.test(ch) ? 10 : ch === '🔥' ? 8 : 5), 0);
    if (w > 36 || s.kind === 'other') bad.push(`${x.id} ${s.face} w${w} "${str}" <- ${v.faces[s.face].text}`);
  }
}
console.log(bad.join('\n'));
