// SW1: v2 런 요약의 결과 화면 모델 — 점수 분해에 잭팟·최고 열기 행이 있고(합계 = 분해 합), 폐기어(트립·가장자리·콜)가 없다. v1 요약은 그대로.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRows, resultStatCells, isV2Summary } from '../../src/client/meta/model.js';
import { computeScore } from '../../src/shared/v2/run.js';
import { fakeSummary } from '../../src/client/meta/fake.js';
import { loadRealContent } from '../helpers/content_loader.js';

const v2Summary = () => {
  const stats = { kills: 3, elites: 1, bosses: 0, tosses: 20, heads: 9, tails: 8, jackpots: 3, busts: 2, maxStreak: 4, maxHeat: 7 };
  const score = computeScore({ kills: 3, elites: 1, bosses: 0, floors: 6, hp: 40, gold: 120, jackpots: 3, maxHeat: 7, victory: false, timeSec: 600, dose: 0 });
  return { victory: false, floors: 6, hp: 40, gold: 120, timeSec: 600, stats, score };
};

test('v2 요약: 점수 분해 행 = 엔진 parts 와 일치(잭팟·최고 열기 포함), 합이 base', () => {
  const sum = v2Summary();
  assert.equal(isV2Summary(sum), true);
  const rows = scoreRows(sum);
  const keys = rows.map((r) => r.key);
  assert.ok(keys.includes('jackpots') && keys.includes('heat'));
  assert.ok(!keys.includes('edges'));
  for (const r of rows) assert.equal(r.value, sum.score.parts[r.key] || 0, r.key);
  assert.equal(rows.reduce((a, r) => a + r.value, 0), sum.score.base);
  assert.equal(rows.find((r) => r.key === 'jackpots').note, '×3');
  assert.equal(rows.find((r) => r.key === 'heat').note, '×7');
});

test('v2 요약: 결과 스탯 칸은 터짐·잭팟 용어, 폐기어 없음', () => {
  const cells = resultStatCells(v2Summary());
  const text = cells.map((c) => c.label).join(' ');
  assert.equal(cells.length, 8); // RS1: 앞·뒷면 개수·최대 배율 추가
  assert.match(text, /터짐/);
  assert.match(text, /잭팟/);
  assert.doesNotMatch(text, /배드 트립|가장자리|콜/);
  assert.equal(cells.find((c) => c.label === '잭팟').value, '3');
  assert.equal(cells.find((c) => c.label === '앞면률').value, `${Math.round((9 * 100) / 20)}%`);
});

test('v1 요약은 예전 행 그대로(가장자리·배드 트립)', async () => {
  const sum = fakeSummary(await loadRealContent(), {});
  assert.equal(isV2Summary(sum), false);
  assert.ok(scoreRows(sum).some((r) => r.key === 'edges'));
  assert.ok(resultStatCells(sum).some((c) => c.label === '배드 트립'));
});
