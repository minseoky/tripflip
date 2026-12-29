// CUR1: out/slop_lint.json 의 error 항목을 규칙·문구와 함께 출력한다.
import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync('out/slop_lint.json', 'utf8'));
const rows = (j.findings || j.rows || j.items || []).filter((r) => r.severity === 'error' && !r.baseline && !r.allowed);
console.log(Object.keys(j).join(','), rows.length);
for (const r of rows.slice(0, 30)) console.log(r.rule, r.id || r.path || r.src, '|', String(r.text || r.string || '').slice(0, 80), '|', JSON.stringify(r.match || r.detail || ''));
