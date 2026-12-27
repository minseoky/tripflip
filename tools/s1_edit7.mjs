import fs from 'node:fs';
let s;
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
let f = 'src/client/scenes/event.js';
s = fs.readFileSync(f, 'utf8');
rep("      } else if (!(hov && keywordsFor([hov.label]).length)) {", "      } else {");
rep(`      // 선택지 글귀에 나온 용어 설명(호버/포커스한 선택지)
      if (hov) drawKeywordPanel(g, keywordsFor([hov.label]), null, null, { at: hov.chance ? { x: RIGHT.x + 6, y: RIGHT.y + 170, w: RIGHT.w - 12, maxH: 24 } : { x: RIGHT.x + 6, y: RIGHT.y + 6, w: RIGHT.w - 12, maxH: RIGHT.h - 12 } });
`, `      // S1(KID #66): 오른쪽 "용어 설명" 패널은 없앴다 — 낱말 설명은 가리킬 때 뜨는 툴팁(evTips)으로만
`);
fs.writeFileSync(f, s);
