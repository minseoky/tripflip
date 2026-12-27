// K8: 게임 텍스트 전수 수집 → 한글 단어 빈도(사전 후보 탐색). 사용: node tools/k8_terms.mjs [최소빈도]
import { readFileSync } from 'node:fs';
import { collectGameTexts } from '../src/shared/keywords_corpus.js';

const min = Number(process.argv[2] || 3);
const texts = collectGameTexts((f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')));
const freq = new Map();
for (const t of texts) for (const w of t.text.match(/[가-힣]{2,}/g) || []) freq.set(w, (freq.get(w) || 0) + 1);
const rows = [...freq].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]);
console.log(`texts=${texts.length} words=${freq.size}`);
console.log(rows.map(([w, n]) => `${w}:${n}`).join(' '));
