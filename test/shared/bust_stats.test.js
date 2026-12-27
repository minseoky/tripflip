// [FX9] 배드 트립 통계 회귀 — tools/bot/bust_stats.js 의 작은 표본(실제 엔진·실제 데이터).
// 큰 표본 결과는 docs/BUST_AUDIT.md. 여기서는 (1) 구간별 실측이 이론과 극단적으로 어긋나지 않음 (2) 판정 내부 일관성
// (3) "정확" 표시 미리보기는 실제 판정과 100% 같음 (4) 면별 미리보기가 다르면 그 토스는 "불확실"로 표시됐음을 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent, simulate, binomTwoSided, wilson, chiSquareP } from '../../tools/bot/bust_stats.js';

const C = loadContent();
const sim = simulate(C, { runs: 36, battles: 4, seed: 3 });

test('통계 함수 기본값: 이항·Wilson·카이제곱', () => {
  assert.ok(Math.abs(binomTwoSided(20, 100, 0.2) - 1) < 1e-6);
  assert.ok(binomTwoSided(40, 100, 0.2) < 1e-4);
  const [lo, hi] = wilson(20, 100);
  assert.ok(lo < 0.2 && hi > 0.2);
  assert.ok(Math.abs(chiSquareP(9, 9) - 0.437) < 0.01);
});

test('판정: bust == (r < pBust), r ∈ [0,100), pBust ∈ {20,40,60,80,95}', () => {
  assert.ok(sim.checks.length > 300, `판정 표본 ${sim.checks.length}`);
  for (const c of sim.checks) {
    assert.equal(c.bust, c.r < c.pBust);
    assert.ok(Number.isInteger(c.r) && c.r >= 0 && c.r < 100);
    assert.ok([20, 40, 60, 80, 95].includes(c.pBust));
  }
});

test('구간별 실측 비율이 이론과 극단적으로 어긋나지 않음(p > 1e-4)', () => {
  const by = new Map();
  for (const c of sim.checks) { const o = by.get(c.pBust) ?? { n: 0, k: 0 }; o.n++; if (c.bust) o.k++; by.set(c.pBust, o); }
  for (const [p, { n, k }] of by) if (n >= 30) assert.ok(binomTwoSided(k, n, p / 100) > 1e-4, `${p}%: ${k}/${n}`);
});

test('정확 표시 미리보기 = 실제 판정, 면별 미리보기 불일치는 전부 "불확실" 표시', () => {
  const exact = sim.pairs.filter((x) => x.exact);
  assert.ok(exact.length > 1000);
  assert.equal(exact.filter((x) => x.shown !== x.actual).length, 0);
  const bad = sim.pairs.filter((x) => x.byFace && x.byFace[x.face] != null && x.byFace[x.face] !== x.actual && !x.unc);
  assert.deepEqual(bad, []);
  // 실제가 표시(최댓값)보다 높은 경우도 불확실 표시뿐
  assert.deepEqual(sim.pairs.filter((x) => x.actual > x.shown && !x.unc), []);
});
