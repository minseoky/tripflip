// [FX9] 배드 트립 문구(산식·면별·배너·통계)와 냉정 원인 표시(cause.js) 단위 테스트.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bustFormula, bustTipLines, bustHitLine, bustRunLine, liveBustStats } from '../../src/client/battle/bust_text.js';
import { attributeCauses } from '../../src/client/battle/cause.js';

const K = { BUST_STEP: 20, BUST_CAP: 95 };

test('bustFormula: 산식·상한·판정 없음', () => {
  assert.equal(bustFormula(6, 4, K), '트립 6 − 안전선 4 = 2단계 × 20% = 40%');
  assert.equal(bustFormula(12, 4, K), '트립 12 − 안전선 4 = 8단계 × 20% = 95%(상한)');
  assert.match(bustFormula(4, 4, K), /판정 없음/);
});

test('bustTipLines: 정확한 값 / 면별 다름 / 미선택 범위 / 안전', () => {
  const exact = bustTipLines({ pct: 40, min: 40, exact: true, detail: { H: { pBust: 40, trip: 6, safe: 4 }, T: { pBust: 40, trip: 6, safe: 4 } } }, K);
  assert.equal(exact[0], '다음 토스 40%: 트립 6 − 안전선 4 = 2단계 × 20% = 40%');
  assert.ok(exact.some((l) => l.includes('즉시 효과')));
  const ranged = bustTipLines({ pct: 40, min: 0, exact: false, detail: { H: { pBust: 40, trip: 6, safe: 4 }, T: { pBust: 0, trip: 4, safe: 4 } } }, K);
  assert.equal(ranged[0], '다음 토스 최대 40% — 나온 면에 따라 달라요.');
  assert.equal(ranged[1], '앞면 40% · 뒷면 0%');
  assert.match(ranged[2], /^앞면: 트립 6/);
  assert.match(bustTipLines({ pct: 60, min: 20, exact: false, detail: null }, K)[0], /20~60%/);
  assert.deepEqual(bustTipLines({ pct: 0, min: 0, exact: true }, K), ['다음 토스는 안전해요.']);
});

test('bustHitLine·bustRunLine·liveBustStats', () => {
  assert.equal(bustHitLine(20), '20% 확률에 걸렸어요');
  assert.equal(bustHitLine(0), null);
  const run = { stats: { busts: 2, bustChecks: 9, bustOdds: 260 }, battle: { stats: { busts: 1, bustChecks: 2, bustOdds: 60 } } };
  assert.deepEqual(liveBustStats(run), { busts: 3, bustChecks: 11, bustOdds: 320 });
  assert.equal(bustRunLine(liveBustStats(run)), '이번 런 배드 트립 3회 / 기대 3.2회 (판정 11번)');
  assert.match(bustRunLine({ busts: 0 }), /0회/); // 옛 세이브(필드 없음)
});

test('cause: 냉정 소급 trip 이벤트 → "냉정 덕분에 트립 +0"', () => {
  const events = [
    { t: 'toss', inst: 'k1', id: 'UNC_chill_pill', mode: 'mojo', tripGain: 1, hit: null, miss: false },
    { t: 'trip', value: 5, delta: 1 },
    { t: 'status', target: 'player', status: 'chill', delta: 2, value: 2 },
    { t: 'trip', value: 4, delta: -1, cause: 'chill' },
  ];
  const m = attributeCauses(events, null);
  assert.equal(m.get(events[1]).label, '코인 던지기');
  assert.equal(m.get(events[3]).label, '냉정 덕분에 트립 +0');
});
