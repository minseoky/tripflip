// FX33 일회용(멱등): out/fx33 의 문서 조각을 docs 에 덧붙인다(마커 문장이 이미 있으면 건너뜀).
import fs from 'node:fs';
const jobs = [
  ['docs/playtest/FIXES.md', 'out/fx33/fixes_section.md', '## FX33 — 조건 면'],
  ['docs/COIN_POOL_V2.md', 'out/fx33/coinpool_section.md', '## FX33 — 면 텍스트 규칙'],
  ['docs/TERMS.md', 'out/fx33/terms_section.md', '## 6. 효과의 범위 어휘'],
  ['docs/CLIENT_API.md', 'out/fx33/api_section.md', '## FX33 — 면 문구 구간'],
];
for (const [target, src, marker] of jobs) {
  const t = fs.readFileSync(target, 'utf8');
  if (t.includes(marker)) { console.log('이미 있음', target); continue; }
  fs.writeFileSync(target, `${t.replace(/\n*$/, '\n')}${fs.readFileSync(src, 'utf8')}`);
  console.log('덧붙임', target);
}
