// 사용: node tools/txt1c_warns.mjs [규칙,규칙…] — 현재 warn(baseline 제외 아님)을 규칙별로 나열한다. 먼저 slop_lint 를 한 번 돌려 out/slop_lint.json 을 갱신할 것.
import fs from 'fs';
const j = JSON.parse(fs.readFileSync('out/slop_lint.json', 'utf8'));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const vs = j.violations.filter((v) => v.severity === 'warn' && !v.corpus && (!only || only.includes(v.rule)));
for (const v of vs) console.log(v.rule, v.src + ':' + (v.line ?? v.key), JSON.stringify(v.evidence).slice(0, 70), '|', (v.sentence || v.text).replace(/\s+/g, ' ').slice(0, 80));
