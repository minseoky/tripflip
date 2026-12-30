// 적용한 옛 문구가 코드·테스트·도구 어디에 문자열로 남았는지 찾는다(data/ 는 가드 테스트가 본다). 사용: node tools/slop3/grep_old.mjs
import fs from 'node:fs';
import path from 'node:path';

const spec = JSON.parse(fs.readFileSync('tools/slop3/edits.json', 'utf8'));
const roots = ['src', 'tools', 'test', 'data'];
const skip = new Set(['node_modules', '.git', 'out']);
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|json|py|md)$/.test(e.name)) files.push(p);
  }
};
roots.forEach(walk);
const SELF = ['tools/slop3/edits.json', 'test/tools/slop3_retired.test.js'];
let n = 0;
for (const [uid, e] of Object.entries(spec.edits)) {
  const probe = e.old;
  for (const f of files) {
    if (SELF.includes(f) || /^data\/(coins|relics|enemies|events|species|items|keywords|achievements|acts|help|bosses)\.json$/.test(f)) continue;
    const s = fs.readFileSync(f, 'utf8');
    if (s.includes(probe) || s.includes(JSON.stringify(probe).slice(1, -1))) { console.log(uid, f); n++; }
  }
}
console.log(`남은 곳 ${n}건`);
