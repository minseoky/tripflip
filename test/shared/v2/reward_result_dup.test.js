// FX24-1·2: 보상 결과 기록(coinResult)이 정본이고, 같은 코인 중복 획득(더블 딥)은 3장 한도까지 정상이다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { coinResultText } from '../../../src/client/scenes/reward.js';

const C = contentV2();
const fresh = (kind = 'normal', seed = 5) => {
  const { run } = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 });
  return V.debugReward(C, run, kind);
};
const count = (run, id) => run.pouch.cards.filter((c) => c.id === id).length;

describe('보상 결과 기록(FX24-1)', () => {
  test('코인을 고르면 coinResult=picked(id·index) + rewardPicked 이벤트, 건너뛰기 문구가 나오지 않는다', () => {
    for (const kind of ['normal', 'elite', 'boss']) {
      const { run } = fresh(kind);
      const r = V.dispatchRun(C, run, { type: 'takeCoin', index: 1 });
      const rw = r.run.reward;
      assert.equal(rw.coinResult.result, 'picked');
      assert.equal(rw.coinResult.id, run.reward.coins[1]);
      assert.ok(r.events.some((e) => e.t === 'rewardPicked' && e.index === 1), kind);
      assert.ok(!r.events.some((e) => e.t === 'rewardSkipped'));
      assert.notEqual(coinResultText(rw), '코인을 건너뛰고 별빛 조각을 받았어요');
    }
  });

  test('건너뛰면 coinResult=skipped + 별빛 조각, 문구는 건너뜀', () => {
    const { run } = fresh();
    const gold = run.gold;
    const r = V.dispatchRun(C, run, { type: 'skipCoins' });
    assert.equal(r.run.reward.coinResult.result, 'skipped');
    assert.ok(r.run.gold > gold);
    assert.ok(r.events.some((e) => e.t === 'rewardSkipped'));
    assert.equal(coinResultText(r.run.reward), '코인을 건너뛰고 별빛 조각을 받았어요');
  });

  test('더블 클릭·빠른 탭: 두 번째 takeCoin/skipCoins 는 거부되고 결과 기록은 첫 번째로 남는다', () => {
    const { run } = fresh();
    const a = V.dispatchRun(C, run, { type: 'takeCoin', index: 0 });
    const b = V.dispatchRun(C, a.run, { type: 'takeCoin', index: 2 });
    const c = V.dispatchRun(C, a.run, { type: 'skipCoins' });
    for (const x of [b, c]) { assert.equal(x.run.reward.coinResult.result, 'picked'); assert.equal(x.run.reward.coinResult.id, run.reward.coins[0]); }
    assert.equal(count(b.run, run.reward.coins[2]), count(a.run, run.reward.coins[2]));
    assert.equal(c.run.gold, a.run.gold, '고른 뒤 건너뛰기로 골드를 또 받으면 안 된다');
  });

  test('이어하기: 저장→복원 뒤에도 picked/skipped 가 그대로(재진입에도 문구 유지)', () => {
    const { run } = fresh();
    const picked = V.dispatchRun(C, run, { type: 'takeCoin', index: 0 }).run;
    const back = V.restoreRun(C, JSON.parse(JSON.stringify(V.serializeRun(picked))));
    assert.equal((back.run ?? back).reward.coinResult.result, 'picked');
    const skipped = V.dispatchRun(C, run, { type: 'skipCoins' }).run;
    const back2 = V.restoreRun(C, JSON.parse(JSON.stringify(V.serializeRun(skipped))));
    assert.equal((back2.run ?? back2).reward.coinResult.result, 'skipped');
  });

  test('기록이 없는 옛 저장은 중립 문구(틀린 "건너뛰고" 금지)', () => {
    assert.equal(coinResultText({ taken: { coins: true }, coins: ['X'] }), '코인 보상을 마쳤어요');
  });
});

describe('중복 코인: 같은 코인 여러 장 보유가 정상(FX24-2)', () => {
  const withCopies = (id, n) => {
    const { run } = V.createRun(C, { seed: 9, speciesId: 'SP_glim', dose: 0 });
    const r = structuredClone(run);
    let k = 1000;
    r.pouch.cards = r.pouch.cards.filter((c) => c.id !== id);
    for (let i = 0; i < n; i++) r.pouch.cards.push({ inst: k++, id, up: { H: 0, T: 0 }, merged: false });
    return r;
  };
  const offered = (run, trials = 300) => {
    const seen = new Set();
    for (let s = 1; s <= trials; s++) {
      const r = structuredClone(run);
      r.seed = s;
      for (const k of Object.keys(r.rng ?? {})) if (typeof r.rng[k] === 'number') r.rng[k] = (s * 2654435761) >>> 0;
      for (const kind of ['normal', 'elite', 'boss']) for (const id of V.debugReward(C, r, kind).run.reward.coins) seen.add(typeof id === 'string' ? id : id.curse);
    }
    return seen;
  };

  test('1~2장 보유한 코인도 보상 목록에 계속 나온다(제외는 3장부터)', () => {
    const id = C.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: [] }).common[0];
    for (const n of [0, 1, 2]) assert.ok(offered(withCopies(id, n)).has(id), `${n}장 보유`);
    assert.ok(!offered(withCopies(id, 3)).has(id), '3장 보유는 제외');
  });

  test('더블 딥: 같은 코인을 연속으로 골라 2~3장을 모을 수 있다', () => {
    const id = C.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: [] }).common[0];
    let run = withCopies(id, 1);
    let got = 0;
    for (let s = 1; s <= 400 && got < 1; s++) {
      const r = structuredClone(run);
      for (const k of Object.keys(r.rng ?? {})) if (typeof r.rng[k] === 'number') r.rng[k] = (s * 2654435761) >>> 0;
      const rw = V.debugReward(C, r, 'normal').run;
      const i = rw.reward.coins.indexOf(id);
      if (i < 0) continue;
      run = V.dispatchRun(C, rw, { type: 'takeCoin', index: i }).run;
      got++;
    }
    assert.equal(count(run, id), 2, '이미 1장 있는 코인을 한 번 더 받아 2장이 된다');
  });
});
