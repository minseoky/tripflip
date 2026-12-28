// FX35 일회성 편집기 3: 주머니 화면 안내 문장(조사는 접미 없는 이름 기준).
import fs from 'node:fs';

const p = 'src/client/scenes/pouchview.js';
let s = fs.readFileSync(p, 'utf8');
const pairs = [
  ["line = `${josaQ(e.view.name, '을/를')} 주머니에서", "line = `「${coinNameText(e.view)}」${josa(e.view.name, '을/를').slice(String(e.view.name).length)} 주머니에서"],
  ["line = `「${e.view.name}」의 앞면과 뒷면이", "line = `「${coinNameText(e.view)}」의 앞면과 뒷면이"],
];
for (const [a, b] of pairs) { if (s.includes(a)) s = s.replace(a, () => b); else if (!s.includes(b)) console.log('MISSING', a.slice(0, 50)); }
if (!s.includes('coinNameText }')) s = s.replace("import { josaQ } from '../josa.js';", () => "import { josaQ, josa } from '../josa.js';\nimport { coinNameText } from '../coinname.js';");
fs.writeFileSync(p, s);
