// gfx/coins.js 순수 부분: 툴팁 모델(앞/뒤/에지 확률·효과 텍스트·강화 표시).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { loadRealRaw } from '../helpers/content_loader.js';
import { createContent } from '../../src/shared/content.js';

const content = createContent(loadRealRaw(), { validate: false });

test('coinTipModel: 제목·부제·확률·면 효과 행을 순서대로', () => {
  const v = content.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } });
  const m = coinTipModel(v);
  assert.deepEqual(m.rows.map((r) => r.kind), ['title', 'sub', 'odds', 'face', 'face', 'face', 'tags']);
  assert.equal(m.rows[0].name, '네온 잽');
  assert.equal(m.rows[2].live, false);
  // 앞 50%·에지 2% → H 49, T 49, E 2 (faceOdds 만분율 반올림)
  assert.deepEqual(m.rows[2].pct, { H: 49, T: 49, E: 2 });
  assert.equal(m.rows[3].lines[0], '피해 6');
  assert.equal(m.rows[4].lines[0], '피해 3');
  assert.equal(m.rows[5].face, 'E');
  assert.ok(m.rows[5].lines.join('').includes('기본'));
  assert.ok(m.h > 80 && m.w === 168);
});

test('coinTipModel: 현재 확률(행운 반영) 표시·강화 면 표시', () => {
  const v = content.coinView({ id: 'BAS_jab', up: { H: 1, T: 0 } });
  const m = coinTipModel(v, { odds: { pH: 75, pE: 4 } });
  assert.equal(m.rows[2].live, true);
  assert.deepEqual(m.rows[2].pct, { H: 72, T: 24, E: 4 });
  assert.equal(m.rows[3].up, true);
  assert.equal(m.rows[3].lines[0], '피해 9');
  assert.equal(m.rows[4].up, false);
});

test('coinTipModel: compact 는 확률·태그 행을 생략, 합성 코인 표기', () => {
  const v = content.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 }, merged: true });
  const m = coinTipModel(v, { compact: true });
  assert.ok(!m.rows.some((r) => r.kind === 'odds' || r.kind === 'tags'));
  assert.ok(m.rows[1].text.includes('합성'));
});
