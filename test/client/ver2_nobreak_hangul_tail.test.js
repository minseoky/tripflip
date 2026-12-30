// VER2: 키워드 낱말(복제·열기 …) 바로 뒤에 붙는 조사·어미("복제해요", "열기가")는 키워드와 같은 낱말이라 줄 사이에서 쪼개지지 않는다.
// 버그: setNoBreakWords 등록 뒤 키워드 일치 분기가 뒤따르는 한글을 한 글자씩 따로 내보내 "복제해/요." 가 됐다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wrapText, setNoBreakWords, getNoBreakWords } from '../../src/client/text.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const KW = read('../../data/v2/keywords.json').keywords.filter((k) => k.scan !== false || k.category === 'status');
const WORDS = KW.flatMap((k) => [k.name, ...(k.aliases || [])]);
let prevWords;
before(() => { prevWords = getNoBreakWords(); setNoBreakWords(WORDS); });
after(() => setNoBreakWords(prevWords));

const relics = read('../../data/v2/relics.json').relics.map((r) => r.text);
const items = read('../../data/v2/items.json').items.map((i) => i.text);
const SAMPLES = ['판 위의 마지막 코인을 복제해요.', '열기가 4를 넘어 오르지 않아요.', ...relics, ...items].filter((s) => typeof s === 'string');

test('키워드 뒤 한글 꼬리(≤8자 낱말)는 줄 사이에서 쪼개지지 않는다', () => {
  const bad = [];
  for (const text of SAMPLES) {
    const runs = [...text.matchAll(/(?<![가-힣])[가-힣]{2,8}(?![가-힣])/g)].map((m) => m[0]).filter((r) => WORDS.some((w) => r.startsWith(w) && r.length > w.length));
    for (const run of runs) {
      for (let w = 60; w <= 150; w += 3) {
        const lines = wrapText(text, w, 'sm');
        if (lines.join('').includes(run) && !lines.some((l) => l.includes(run))) bad.push(`${run} w${w} ${JSON.stringify(lines)}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}건`);
});
