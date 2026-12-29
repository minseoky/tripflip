// CUR1: 재화 "하우스 칩" 과 이름이 겹치는 유물 REL_house_chip 의 표시 이름만 "하우스 명찰" 로 바꾼다(id·art 는 그대로). 멱등.
import fs from 'node:fs';
const A = '"id": "REL_house_chip",\n      "name": "하우스 칩"';
const B = '"id": "REL_house_chip",\n      "name": "하우스 명찰"';
const rel = fs.readFileSync('data/v2/relics.json', 'utf8');
if (rel.includes(A)) { fs.writeFileSync('data/v2/relics.json', rel.replace(A, B)); console.log('relics ok'); }
for (const [f, a, b] of [
  ['docs/GDD.md', '| `REL_house_chip` | 하우스 칩 |', '| `REL_house_chip` | 하우스 명찰 |'],
  ['docs/CURSE_V2.md', '(하우스 칩 등)', '(하우스 명찰 등)'],
]) {
  const s = fs.readFileSync(f, 'utf8');
  if (s.includes(a)) { fs.writeFileSync(f, s.split(a).join(b)); console.log(f, 'ok'); }
}
const c = fs.readFileSync('docs/CURSE_V2.md', 'utf8');
if (c.includes('하우스 칩') ) console.log('CURSE_V2 still has 하우스 칩 at', c.split('\n').findIndex((l) => l.includes('하우스 칩')) + 1);
