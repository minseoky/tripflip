// K8: 말뭉치에서 단어가 든 문장 출력. 사용: node tools/k8_grep.mjs 단어 [개수]
import { readFileSync } from 'node:fs';
import { collectGameTexts } from '../src/shared/keywords_corpus.js';

const texts = collectGameTexts((f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')));
const n = Number(process.argv[3] || 4);
for (const w of process.argv[2].split(',')) {
  const hit = texts.filter((t) => t.text.includes(w));
  console.log(`## ${w} (${hit.length})`);
  for (const h of hit.slice(0, n)) console.log(`  [${h.src}/${h.id}] ${h.text.slice(0, 150)}`);
}
