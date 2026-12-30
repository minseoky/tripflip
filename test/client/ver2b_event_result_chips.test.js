// VER2b: 이벤트 결과 칩 폭은 글자 수×11 추정이 아니라 실제 문구 폭(measure)으로 — 「저주 코인 「외상 장부」」 칩이 글자보다 90px 넓게 비던 것
// (out/ver2b/1280x720/fx56/curse_market_pc_4result.png).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultChipLayout } from '../../src/client/scenes/event_layout.js';

const measure = (t) => [...t].reduce((s, ch) => s + (ch === ' ' ? 4 : /[「」]/.test(ch) ? 6 : /[가-힣]/.test(ch) ? 11 : 6), 0);

test('칩 폭 = 문구 폭 + 여백 14 (+ 코인 그림 18)', () => {
  const fx = [{ text: '저주 코인 「외상 장부」', coin: { id: 'x' } }, { text: '시장 열림' }];
  const out = resultChipLayout(fx, measure, { y0: 100 });
  assert.equal(out[0].w, measure(fx[0].text) + 14 + 18);
  assert.equal(out[1].w, measure(fx[1].text) + 14);
  assert.equal(out[1].x, out[0].x + out[0].w + 6);
});

test('오른쪽 끝(460)을 넘으면 다음 줄, 최대 9개', () => {
  const fx = Array.from({ length: 12 }, (_, i) => ({ text: `효과 문구 ${i}번째 항목` }));
  const out = resultChipLayout(fx, measure, { y0: 100 });
  assert.equal(out.length, 9);
  for (const c of out) assert.ok(c.x + c.w <= 460, JSON.stringify(c));
  assert.ok(out.some((c) => c.y === 118));
});

test('event.js 가 resultChipLayout 과 measureText 를 쓴다(글자 수 추정 없음)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('src/client/scenes/event.js', 'utf8');
  assert.ok(src.includes('resultChipLayout('));
  assert.ok(!/e\.text\.length \* 11/.test(src));
});
