// FX45: 줄바꿈이 괄호 표기 (소진)·「코인 이름」·키워드 낱말을 줄 사이에서 쪼개지 않는다(전 코인 면 문구 × 여러 폭 × 두 글자 크기).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wrapText, setNoBreakWords, getNoBreakWords } from '../../src/client/text.js';
import { breakFaceText } from '../../src/client/gfx/facetone.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const coinsRaw = read('../../data/v2/coins.json');
const coins = Array.isArray(coinsRaw) ? coinsRaw : coinsRaw.coins;
const KW = read('../../data/v2/keywords.json').keywords.filter((k) => k.scan !== false || k.category === 'status');
const WORDS = KW.flatMap((k) => [k.name, ...(k.aliases || [])]);
let prevWords;
before(() => { prevWords = getNoBreakWords(); setNoBreakWords(WORDS); }); // 전역 줄바꿈 설정은 다른 테스트에 새지 않게 되돌린다
after(() => setNoBreakWords(prevWords));

const faceTexts = () => {
  const out = new Set(['피해 5+적 취약×5(소진)', '모든 적 피해 2+방어(소진)', '「나쁜 기운」 손에 추가']);
  for (const c of coins) for (const f of ['H', 'T', 'E']) for (const v of [c.faces && c.faces[f], c.up && c.up[f]]) if (v && v.text) out.add(v.text);
  for (const c of coins) for (const k of Object.keys(c)) if (c[k] && typeof c[k] === 'object') for (const f of Object.values(c[k])) if (f && typeof f.text === 'string') out.add(f.text);
  return [...out];
};

function splitInside(lines, token) {
  // token 이 이어 붙인 전체 글에는 있는데 한 줄 안에는 없으면 줄 사이에서 쪼개진 것
  const whole = lines.join('');
  let at = whole.indexOf(token);
  while (at >= 0) {
    const inLine = lines.some((l) => l.includes(token));
    if (!inLine) return true;
    at = whole.indexOf(token, at + 1);
  }
  return false;
}

test('wrapText: 괄호 묶음·키워드 낱말은 줄 사이에서 쪼개지지 않는다', () => {
  const texts = faceTexts();
  assert.ok(texts.length > 100, `면 문구 수집 ${texts.length}`);
  const words = WORDS.filter((w) => w.length >= 2);
  const bad = [];
  for (const raw of texts) {
    const text = breakFaceText(raw);
    for (const font of ['sm', 'md']) {
      for (let w = 50; w <= 150; w += 7) {
        const lines = wrapText(text, w, font);
        for (const l of lines) if (/[(「[]$/.test(l.trimEnd()) && l.trim().length > 1) bad.push(`여는 괄호로 끝남 w${w} ${font} ${JSON.stringify(lines)}`);
        for (const g of text.match(/[(「][^\s()「」]{1,12}[)」]/g) || []) if (splitInside(lines, g)) bad.push(`괄호 묶음 ${g} 쪼개짐 w${w} ${font} ${JSON.stringify(lines)}`);
        for (const kwd of words) if (text.includes(kwd) && lines.join('').includes(kwd) && splitInside(lines, kwd) && new RegExp(`(^|[^가-힣A-Za-z0-9])${kwd}`).test(text)) bad.push(`키워드 ${kwd} 쪼개짐 w${w} ${font} ${JSON.stringify(lines)}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}건`);
});

test('wrapText: 한 줄에 다 들어가는 글·긴 글자 단위 폴백은 그대로', () => {
  assert.deepEqual(wrapText('피해 2', 200, 'sm'), ['피해 2']);
  const long = wrapText('가나다라마바사아자차카타파하', 30, 'sm');
  assert.ok(long.length > 1 && long.join('') === '가나다라마바사아자차카타파하');
});
