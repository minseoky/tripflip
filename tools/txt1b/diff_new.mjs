// TXT1b: 현재 말뭉치(v2 범위) 중 TXT1a 스냅샷(out/txt1a/all.jsonl)·판정(data/text_diet.json)에 없는 문구를 찾는다.
import fs from 'node:fs';
import path from 'node:path';
import { extractCorpus, ROOT } from '../lib/corpus.mjs';

const snap = fs.readFileSync(path.join(ROOT, 'out/txt1a/all.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const snapTexts = new Set(snap.map((r) => r.text));
const snapKeys = new Set(snap.map((r) => `${r.file}#${r.key}`));
const diet = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/text_diet.json'), 'utf8'));
const dietBefore = new Set();
const dietAfter = new Set();
for (const [k, v] of Object.entries(diet)) {
  if (k.startsWith('_')) continue;
  if (v && typeof v.before === 'string') dietBefore.add(v.before);
  if (v && typeof v.after === 'string') dietAfter.add(v.after);
}
const corpus = extractCorpus();
const rows = corpus.rows.filter((r) => r.scope === 'v2');
const out = [];
for (const r of rows) {
  const inSnap = snapTexts.has(r.text);
  const inDiet = dietBefore.has(r.text) || dietAfter.has(r.text);
  if (inSnap || inDiet) continue;
  out.push({ src: r.src, key: r.key, id: r.id, name: r.name, kind: r.kind, screen: r.screen, line: r.line ?? null, text: r.text });
}
const by = {};
for (const r of out) by[r.src] = (by[r.src] || 0) + 1;
console.log(`v2 행 ${rows.length} · 스냅샷 ${snap.length} · 신규/변경 ${out.length}`);
for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k);
fs.mkdirSync(path.join(ROOT, 'out/txt1b'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out/txt1b/new_rows.json'), JSON.stringify(out, null, 1));
// 스냅샷에는 있는데 지금 없는(변경·삭제) 문구
const curTexts = new Set(rows.map((r) => r.text));
const gone = snap.filter((r) => !r.file.startsWith('data/') || r.file.startsWith('data/v2') || r.file === 'data/flavor.json' || r.file === 'data/lore.json').filter((r) => !curTexts.has(r.text));
console.log(`스냅샷에 있었지만 지금 없는 문구 ${gone.length}`);
fs.writeFileSync(path.join(ROOT, 'out/txt1b/gone_rows.json'), JSON.stringify(gone, null, 1));
