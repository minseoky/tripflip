// 일회용: verdicts.json 의 옛 문구를 edits.json 에 old 로 고정한다(out/ 이 없어도 가드·재적용이 돈다).
import fs from 'node:fs';

const spec = JSON.parse(fs.readFileSync('tools/slop3/edits.json', 'utf8'));
const v = JSON.parse(fs.readFileSync('out/slop2/verdicts.json', 'utf8'));
const m = new Map(v.items.map((r) => [r.uid, r.text]));
for (const [uid, e] of Object.entries(spec.edits)) e.old = m.get(uid);
fs.writeFileSync('tools/slop3/edits.json', JSON.stringify(spec, null, 1) + '\n');

const p = 'tools/slop3/apply.mjs';
let s = fs.readFileSync(p, 'utf8');
s = s.replace(
  "const verdicts = JSON.parse(fs.readFileSync('out/slop2/verdicts.json', 'utf8'));\nconst oldByUid = new Map(verdicts.items.map((r) => [r.uid, r.text]));\n",
  'const oldByUid = new Map(Object.entries(spec.edits).map(([uid, e]) => [uid, e.old]));\n',
);
fs.writeFileSync(p, s);
console.log('frozen', Object.keys(spec.edits).length);
