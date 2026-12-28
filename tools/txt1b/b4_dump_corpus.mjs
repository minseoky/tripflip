// TXT1b4: src/client·src/shared 한글 문구 말뭉치 덤프(린트 추출기 그대로) → out/txt1b4/corpus_src.jsonl + 요약
import fs from 'node:fs';
import path from 'node:path';
import { extractCorpus, ROOT } from '../lib/corpus.mjs';

const { rows } = extractCorpus();
const src = rows.filter((r) => r.src.startsWith('src/'));
const outDir = path.join(ROOT, 'out/txt1b4');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'corpus_src.jsonl'), src.map((r) => JSON.stringify(r)).join('\n') + '\n');
const byFile = {};
for (const r of src) { const k = `${r.src} [${r.scope}/${r.kind}]`; byFile[k] = (byFile[k] || 0) + 1; }
const lines = Object.entries(byFile).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${String(v).padStart(4)} ${k}`);
fs.writeFileSync(path.join(outDir, 'corpus_src_files.txt'), lines.join('\n') + '\n');
console.log(`src rows ${src.length} (v2 ${src.filter((r) => r.scope === 'v2').length} · v1-frozen ${src.filter((r) => r.scope !== 'v2').length})`);
console.log(lines.join('\n'));
