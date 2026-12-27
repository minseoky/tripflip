// 용어 스캔: node tools/termscan.mjs 단어1 단어2 ... — src/data 문자열에서 해당 단어가 든 줄(주석 제외)을 출력
import fs from 'node:fs';
import path from 'node:path';
const words = process.argv.slice(2);
function walk(d, out) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, out);
    else if (/\.(js|json|html)$/.test(f.name)) out.push(p);
  }
  return out;
}
const files = [...walk('src', []), ...walk('data', [])].filter((f) => !f.includes('rd/') && !f.includes('bgm'));
for (const w of words) {
  console.log('=== ' + w);
  let n = 0;
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (!l.includes(w)) return;
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
      if (n++ < 25) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 150)}`);
    });
  }
  console.log(`(total ${n})`);
}
