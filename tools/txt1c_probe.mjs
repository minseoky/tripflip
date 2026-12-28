import fs from 'fs';
const j = JSON.parse(fs.readFileSync('out/slop_lint.json', 'utf8'));
const sev = process.argv[2] || 'error';
const rule = process.argv[3] || null;
const vs = j.violations.filter((v) => v.severity === sev && !v.corpus && (!rule || v.rule === rule));
for (const v of vs) console.log(v.rule, v.src + ':' + (v.line ?? v.key), v.id ? '#' + v.id : '', JSON.stringify(v.evidence), '|', (v.sentence || v.text).replace(/\s+/g, ' ').slice(0, 90));
console.log(vs.length);
