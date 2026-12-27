// FX2 일회성 다중 치환: node tools/fx2_edit.mjs <edits.json> — [[파일, 이전, 이후], ...]; 이전 문자열이 있으면 모두 치환
import fs from 'node:fs';
const E = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const [f, a, b] of E) {
  let s = fs.readFileSync(f, 'utf8');
  const n = s.split(a).length - 1;
  if (n < 1) { console.log('MISS', f, a.slice(0, 60)); continue; }
  s = s.split(a).join(b);
  fs.writeFileSync(f, s);
  console.log('ok', n, f);
}
