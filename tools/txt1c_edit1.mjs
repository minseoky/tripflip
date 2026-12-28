import fs from 'fs';
const f = 'tools/txt1c_docs.mjs';
let s = fs.readFileSync(f, 'utf8');
const a = s.indexOf('**${(() => {');
const b = s.indexOf('문장 기계 변환', a);
if (a < 0 || b < 0) throw new Error('앵커 없음');
s = s.slice(0, a) + '**33**' + s.slice(b);
fs.writeFileSync(f, s);
console.log('ok');
