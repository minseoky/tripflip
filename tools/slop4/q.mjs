// SLOP4: 린트 결과에서 이번 수정과 관련된 위반·baseline stale 을 본다(검증용).
import fs from 'node:fs';
const o = JSON.parse(fs.readFileSync('out/slop_lint.json', 'utf8'));
for (const v of o.violations) if (/SP_glim|장부에 적힌|뒷면형|안전형|반격형|오늘까지/.test(JSON.stringify(v))) console.log(JSON.stringify(v).slice(0, 300));
console.log('stale', JSON.stringify(o.stale || []).slice(0, 300));
const c = {};
for (const v of o.violations) c[v.rule] = (c[v.rule] || 0) + 1;
console.log(JSON.stringify(c));
