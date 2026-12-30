// VER2b: 이벤트 선택지 라벨의 맨 「+N」 재화 표기를 정식 「칩 +N」 으로(다른 라벨 규약과 통일). 멱등.
// usage: node tools/ver2b_chip_labels.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';

export const LABEL_FIXES = [
  ['(유물 제거 1, +120)', '(유물 제거 1, 칩 +120)'],
  ['(코인 제거 1, +30)', '(코인 제거 1, 칩 +30)'],
  ['(코인 제거 1, +35)', '(코인 제거 1, 칩 +35)'],
  ['전투 → +70)', '전투 → 칩 +70)'],
  ['(저주 유물 1, +120)', '(저주 유물 1, 칩 +120)'],
  ['저주 유물 1 + +90)', '저주 유물 1, 칩 +90)'],
  ['(저주 코인 전부 제거, +50)', '(저주 코인 전부 제거, 칩 +50)'],
  ['욕심을 고백한다 (+60, 저주 코인 1)', '욕심을 고백한다 (칩 +60, 저주 코인 1)'],
  ['저주 코인 1장을 받는다 (+60)', '저주 코인 1장을 받는다 (칩 +60)'],
];
const FILES = ['data/v2/events.json', 'data/v2/curse_spec.json', 'data/v2/coin_pool_spec.json', 'data/v2/job_spec.json', 'docs/CURSE_V2.md'];

if (process.argv[1] && process.argv[1].endsWith('ver2b_chip_labels.mjs')) {
  const check = process.argv.includes('--check');
  for (const f of FILES) {
    let s;
    try { s = readFileSync(f, 'utf8'); } catch { continue; }
    let n = 0;
    for (const [a, b] of LABEL_FIXES) { const k = s.split(a).length - 1; n += k; if (k) s = s.split(a).join(b); }
    console.log(f, n);
    if (n && !check) writeFileSync(f, s);
  }
}
