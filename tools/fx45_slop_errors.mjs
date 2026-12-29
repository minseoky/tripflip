// FX45: out/slop_lint.json 에서 error 만 한 줄씩 출력(먼저 node tools/slop_lint.mjs 로 json 을 만든다)
import { readFileSync } from 'node:fs';
const j = JSON.parse(readFileSync(new URL('../out/slop_lint.json', import.meta.url)));
const rows = j.violations || [];
console.log(Object.keys(j).join(','), rows.length);
for (const r of rows.filter((x) => x.severity === 'error' || x.level === 'error' || x.sev === 'error')) console.log(JSON.stringify(r).slice(0, 260));
