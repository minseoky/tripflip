// TXT1b4: 덤프한 말뭉치를 사람이 읽기 좋은 목록으로. 인자: scope(v2|v1|all) [kindPrefix]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/corpus.mjs';

const [scopeArg = 'v2', kindArg = ''] = process.argv.slice(2);
const rows = fs.readFileSync(path.join(ROOT, 'out/txt1b4/corpus_src.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const sel = rows.filter((r) => (scopeArg === 'all' || (scopeArg === 'v2' ? r.scope === 'v2' : r.scope !== 'v2')) && (!kindArg || r.kind.startsWith(kindArg)));
const out = sel.map((r) => `${r.src}:${r.line ?? r.key} [${r.kind.replace('ui:', '')}] ${r.text.replace(/\n/g, '⏎')}`);
const name = `list_${scopeArg}_${kindArg.replace(/[^a-z]/g, '') || 'all'}.txt`;
fs.writeFileSync(path.join(ROOT, 'out/txt1b4', name), out.join('\n') + '\n');
console.log(`${sel.length} rows → out/txt1b4/${name}`);
