// FX25: 연출 강약(tier) 규칙·반복 압축 곡선·타임라인 압축·입력 불가 시간.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPHASIS, cfgOf, tossTier, cashoutTier, phaseTier, enemyActTier, streakTier, streakShowsText, entryTier, safeBanner, isBigCashout,
  repeatFactor, skipsMotion, createTempo,
} from '../../src/client/battle/v2/emphasis.js';
import { compressTimeline, FlightV2 } from '../../src/client/battle/v2/flight.js';
import { buildTossTimeline, nextTossStart } from '../../src/client/tosscinema.js';

const toss = (o) => tossTier({ hpPct: 100, heat: 3, ...o });

describe('토스 tier', () => {
  test('터질 확률 25% 미만 통과 = tier 0~1, 안전 배너 없음(UIQ3: 15 → 25)', () => {
    assert.equal(toss({ pBust: 0 }), 0);
    assert.equal(toss({ pBust: 4 }), 0);
    assert.equal(toss({ pBust: 5 }), 1);
    assert.equal(toss({ pBust: 24 }), 1);
    assert.equal(safeBanner(24, 1), null);
    assert.equal(safeBanner(0, 0), null);
  });
  test('25~35% 통과 = tier 2(작은 배너), 35% 이상 = 3, 60% 이상 = 4', () => {
    assert.equal(toss({ pBust: 25 }), 2);
    assert.equal(toss({ pBust: 34 }), 2);
    assert.equal(toss({ pBust: 35 }), 3);
    assert.equal(toss({ pBust: 59 }), 3);
    assert.equal(toss({ pBust: 60 }), 4);
    assert.deepEqual(safeBanner(25, 2), { scale: 1, ticks: 34, hold: 4 });
    assert.equal(safeBanner(34, 2).scale, 1);
    assert.equal(safeBanner(35, 3).scale, 2);
    assert.equal(safeBanner(40, 3).scale, 2);
    assert.equal(safeBanner(70, 4).scale, 3);
  });
  test('터짐은 항상 tier ≥ 3(확률이 낮아도), 열기·체력 위기면 4', () => {
    for (const pBust of [0, 2, 12, 30, 80]) assert.ok(toss({ pBust, bust: true }) >= 3, `p=${pBust}`);
    assert.equal(toss({ pBust: 5, bust: true }), 3);
    assert.equal(toss({ pBust: 5, bust: true, hpPct: 20 }), 4);
    assert.equal(toss({ pBust: 5, bust: true, heat: 8 }), 4);
  });
  test('잭팟은 항상 tier ≥ 3, 위험을 안고 나오면 4', () => {
    assert.equal(toss({ pBust: 0, jackpot: true }), 3);
    assert.equal(toss({ pBust: 20, jackpot: true }), 3);
    assert.equal(toss({ pBust: 40, jackpot: true }), 4);
  });
  test('tuning.json emphasis 로 상수를 덮어쓴다', () => {
    const c = cfgOf({ tuning: { emphasis: { safeMaxPct: 10 } } });
    assert.equal(c.safeMaxPct, 10);
    assert.equal(c.nearMaxPct, EMPHASIS.nearMaxPct);
    assert.equal(tossTier({ pBust: 12 }, c), 2);
    assert.equal(cfgOf(null).safeMaxPct, 25);
  });
});

describe('정산·처치·단계·적 행동 tier', () => {
  test('정산: 평범 1 · 일반 처치 2 · 엘리트/다중 처치·고열기·잭팟 3 · 보스 처치 4', () => {
    assert.equal(cashoutTier({ mult: 150, heat: 3, kills: [] }), 1);
    assert.equal(cashoutTier({ mult: 150, heat: 3, kills: [{ kind: 'normal' }] }), 2);
    assert.equal(cashoutTier({ mult: 150, heat: 3, kills: [{ kind: 'elite' }] }), 3);
    assert.equal(cashoutTier({ mult: 150, heat: 3, kills: [{ kind: 'normal' }, { kind: 'normal' }] }), 3);
    assert.equal(cashoutTier({ mult: 220, heat: 7, kills: [] }), 3);
    assert.equal(cashoutTier({ mult: 120, heat: 3, kills: [], jackpot: true }), 3);
    assert.equal(cashoutTier({ mult: 150, heat: 3, kills: [{ kind: 'boss' }] }), 4);
  });
  test('대박 조건(정본): 배수 ≥ 220 · 엘리트/보스 · 2마리 · 잭팟, 일반 1마리·열기 6 정산은 아니다', () => {
    assert.equal(isBigCashout({ mult: 219, kills: [{ kind: 'normal' }] }), false);
    assert.equal(isBigCashout({ mult: 220 }), true);
    assert.equal(isBigCashout({ mult: 100, kills: [{ kind: 'elite' }] }), true);
    assert.equal(isBigCashout({ mult: 100, kills: [{ kind: 'normal' }, { kind: 'normal' }] }), true);
    assert.equal(isBigCashout({ mult: 100, jackpot: true }), true);
  });
  test('보스 단계 전환 3~4, 적 행동: 일반 1 < 엘리트 2 < 보스 3, 큰 피해·위기 +1', () => {
    assert.equal(phaseTier({ phase: 1 }), 3);
    assert.equal(phaseTier({ phase: 2 }), 4);
    assert.equal(phaseTier({ phase: 1, last: true }), 4);
    assert.equal(enemyActTier({}), 1);
    assert.equal(enemyActTier({ elite: true }), 2);
    assert.equal(enemyActTier({ boss: true }), 3);
    assert.equal(enemyActTier({ hpLoss: 20 }), 2);
    assert.equal(enemyActTier({ boss: true, hpPct: 20 }), 4);
    assert.equal(enemyActTier({ hpPct: 10 }), 1);
  });
  test('연속 ×n 문구는 3부터, 입장: 일반 < 엘리트 < 보스', () => {
    assert.equal(streakShowsText(2), false);
    assert.equal(streakShowsText(3), true);
    assert.equal(streakTier(2), 1);
    assert.ok(entryTier('normal') < entryTier('elite') && entryTier('elite') < entryTier('boss'));
  });
});

describe('반복 압축', () => {
  test('곡선 100% → 70% → 45%', () => {
    assert.deepEqual([0, 1, 2, 3, 9].map((n) => repeatFactor(n)), [1, 0.7, 0.45, 0.45, 0.45]);
  });
  test('tier ≥ 3 이 끼면 리셋(그 사건 자체는 100%)', () => {
    const t = createTempo(EMPHASIS);
    assert.deepEqual([t.note('toss', 0), t.note('toss', 1), t.note('toss', 1), t.note('toss', 0)], [1, 0.7, 0.45, 0.45]);
    assert.equal(t.note('toss', 3), 1);
    assert.equal(t.note('toss', 1), 1);
    assert.equal(t.note('toss', 1), 0.7);
  });
  test('종류별로 따로 센다', () => {
    const t = createTempo(EMPHASIS);
    t.note('toss', 1); t.note('toss', 1);
    assert.equal(t.note('cashout', 1), 1);
    assert.equal(t.count('toss'), 2);
  });
  test('적 행동 곡선은 토스보다 완만하다', () => {
    const t = createTempo(EMPHASIS, EMPHASIS.enemyRepeat);
    assert.deepEqual([t.note('act', 1), t.note('act', 1), t.note('act', 1)], [1, 0.7, 0.5]);
  });
  test('즉시 모드는 tier ≤ 2 모션만 생략', () => {
    assert.equal(skipsMotion(2, 3), true);
    assert.equal(skipsMotion(3, 3), false);
    assert.equal(skipsMotion(1, 1), false);
  });
});

describe('타임라인 압축 · 입력 불가 시간', () => {
  const ev = { face: 'H', inst: 'a', tableIndex: 0, bustRisk: false, tripAfter: 1 };
  const from = { x: 100, y: 300 };
  const to = { x: 200, y: 180 };
  const base = () => buildTossTimeline(ev, { from, to, speed: 1 });
  test('압축은 입력을 바꾸지 않고, 착지 프레임과 큐 순서를 보존한다', () => {
    const tl = base();
    const len = tl.length;
    const c = compressTimeline(tl, 0.45);
    assert.equal(tl.length, len);
    assert.equal(c.land, Math.round(tl.land * 0.45));
    assert.equal(c.frames.length, c.length);
    assert.deepEqual({ x: c.frames[c.land].x, y: c.frames[c.land].y, frame: c.frames[c.land].frame }, { x: tl.frames[tl.land].x, y: tl.frames[tl.land].y, frame: tl.frames[tl.land].frame });
    for (let i = 1; i < c.cues.length; i++) assert.ok(c.cues[i].tick >= c.cues[i - 1].tick);
    const landCue = c.cues.find((q) => q.id === 'sfx_coin_land');
    assert.equal(landCue.tick, c.land);
    assert.equal(compressTimeline(tl, 1), tl);
  });
  const mk = (o) => new FlightV2({ ev: { ...ev, heatAfter: 1 }, coin: {}, view: {}, from, to, bust: null, ...o });
  const lock = (k, tier) => {
    const fl = mk({ k });
    return tier <= 1 ? Math.max(6, Math.round((fl.land - 1) * (EMPHASIS.releasePct / 100))) : nextTossStart(0, fl.tl);
  };
  test('일반 토스(tier ≤ 1)의 입력 불가 시간: 1회차 ≤ 0.45s, 2회차 ≤ 0.4s, 3회차 이상 ≤ 0.27s — 평균 ≤ 0.45s', () => {
    const t = createTempo(EMPHASIS);
    const locks = [];
    for (let i = 0; i < 8; i++) locks.push(lock(t.note('toss', 1), 1));
    assert.ok(locks[0] / 60 <= 0.45, `1회차 ${locks[0]}`);
    assert.ok(locks[1] / 60 <= 0.4, `2회차 ${locks[1]}`);
    assert.ok(locks[2] / 60 <= 0.27, `3회차 ${locks[2]}`);
    const mean = locks.reduce((a, b) => a + b, 0) / locks.length / 60;
    assert.ok(mean <= 0.45, `평균 ${mean.toFixed(2)}s`);
  });
  test('서스펜스가 걸린 토스는 압축하지 않는다', () => {
    const fl = mk({ k: 0.45, bust: { pBust: 30, bust: false } });
    assert.equal(fl.k, 1);
    assert.ok(fl.suspense);
    const quick = mk({ k: 0.2, noSuspense: true, bust: { pBust: 30, bust: false } });
    assert.equal(quick.suspense, false);
    assert.ok(quick.land < 12);
  });
});
