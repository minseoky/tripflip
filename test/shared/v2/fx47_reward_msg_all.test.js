// FX47-1: 획득한 코인과 보상 메시지는 같은 상태에서 만들어진다 — 모든 코인 × 중복 보유 0~3장 × 보상 경로(전투 보상·이벤트 코인 선택).
// 중복 획득 규칙("같은 코인 3장이면 보상 후보에서 제외")은 coin_pool/reward_result_dup 테스트가 맡고, 여기서는 메시지만 본다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { coinResultText, skipRewardLine } from '../../../src/client/scenes/reward.js';
import { summarizeEvents } from '../../../src/client/runscreens/model.js';

const C = contentV2();
const POOL = Object.values(C.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: [] })).flat();
const IDS = [...new Set(POOL)];

const withCopies = (run, id, n) => {
  const r = structuredClone(run);
  r.pouch.cards = r.pouch.cards.filter((c) => c.id !== id);
  for (let i = 0; i < n; i++) r.pouch.cards.push({ inst: 5000 + i, id, up: { H: 0, T: 0 }, merged: false });
  return r;
};
const count = (run, id) => run.pouch.cards.filter((c) => c.id === id).length;
const base = () => V.debugReward(C, V.createRun(C, { seed: 4, speciesId: 'SP_glim', dose: 0 }).run, 'normal').run;

describe('보상 메시지 == 획득 코인(FX47-1)', () => {
  test('전투 보상: 모든 코인 × 보유 0~3장 — 고르면 그 코인이 +1 이고 picked 기록·문구, 건너뜀 문구는 없다', () => {
    const bad = [];
    for (const id of IDS) {
      for (let copies = 0; copies <= 3; copies++) {
        const r0 = withCopies(base(), id, copies);
        r0.reward.coins = [id, ...r0.reward.coins.filter((x) => x !== id)].slice(0, 3);
        const r = V.dispatchRun(C, r0, { type: 'takeCoin', index: 0 });
        const rw = r.run.reward;
        const tag = `${id} ×${copies}`;
        if (count(r.run, id) !== copies + 1) bad.push(`${tag}: 보유 ${count(r.run, id)}`);
        if (rw.coinResult?.result !== 'picked' || rw.coinResult.id !== id) bad.push(`${tag}: coinResult ${JSON.stringify(rw.coinResult)}`);
        if (coinResultText(rw) !== '코인을 주머니에 넣었어요') bad.push(`${tag}: 문구 ${coinResultText(rw)}`);
        if (skipRewardLine(rw) !== null) bad.push(`${tag}: 건너뛰기 줄이 나온다`);
        const pick = r.events.find((e) => e.t === 'rewardPicked');
        if (!pick || pick.id !== id) bad.push(`${tag}: rewardPicked ${JSON.stringify(pick)}`);
        if (r.events.some((e) => e.t === 'rewardSkipped')) bad.push(`${tag}: rewardSkipped 가 같이 나온다`);
        const added = r.events.filter((e) => e.t === 'coinAdded');
        if (added.length !== 1 || added[0].id !== id) bad.push(`${tag}: coinAdded ${JSON.stringify(added)}`);
      }
    }
    assert.ok(IDS.length >= 40, `코인 ${IDS.length}종`);
    assert.deepEqual(bad, []);
  });

  test('전투 보상: 건너뛰면 어떤 코인이 걸려 있어도 skipped + 별빛 조각 금액이 기록과 같고 코인은 늘지 않는다', () => {
    const bad = [];
    for (const id of IDS) {
      for (const copies of [0, 2, 3]) {
        const r0 = withCopies(base(), id, copies);
        r0.reward.coins = [id, ...r0.reward.coins.filter((x) => x !== id)].slice(0, 3);
        const r = V.dispatchRun(C, r0, { type: 'skipCoins' });
        const rw = r.run.reward;
        const gain = r.run.gold - r0.gold;
        if (rw.coinResult?.result !== 'skipped') bad.push(`${id} ×${copies}: ${JSON.stringify(rw.coinResult)}`);
        else if (rw.coinResult.gold !== gain) bad.push(`${id} ×${copies}: 기록 +${rw.coinResult.gold} ≠ 실제 +${gain}`);
        if (count(r.run, id) !== copies) bad.push(`${id} ×${copies}: 건너뛰었는데 보유 ${count(r.run, id)}`);
        if (skipRewardLine(rw) !== `코인을 건너뛰고 +${gain} 별빛 조각`) bad.push(`${id} ×${copies}: 줄 ${skipRewardLine(rw)}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('이벤트 코인 선택(가챠): 고른 코인 이름이 결과 칩에 나오고, 건너뛰면 코인 칩이 없다 — 보유 0~3장', () => {
    const bad = [];
    for (const id of IDS.filter((_, i) => i % 3 === 0)) {
      for (let copies = 0; copies <= 3; copies++) {
        let run = V.createRun(C, { seed: 8, speciesId: 'SP_glim' }).run;
        run = withCopies(run, id, copies);
        run.gold = 500;
        run.screen = 'event';
        run.event = { id: 'EV_gacha_machine', chosen: null, result: null, fx: [] };
        // 확률 분기를 피해 같은 pending 을 직접 만든다: 성공/실패 어느 쪽이든 coinChoice pending 이 열린다
        let r = V.dispatchRun(C, run, { type: 'eventChoice', index: 0 });
        const pend = r.run.pending;
        if (!pend || pend.kind !== 'coinChoice') { bad.push(`${id}: pending 없음`); continue; }
        const forced = structuredClone(r.run);
        forced.pending.coins = [id];
        const acc = [...r.events];
        const pick = V.dispatchRun(C, forced, { type: 'choose', index: 0 });
        acc.push(...pick.events);
        const chips = summarizeEvents(acc, C).map((c) => c.text).join('|');
        if (!chips.includes(C.getCoin(id).name)) bad.push(`${id} ×${copies}: 칩 "${chips}" 에 코인 이름 없음`);
        if (/건너/.test(chips)) bad.push(`${id} ×${copies}: 고른 뒤 칩에 건너뜀 "${chips}"`);
        if (count(pick.run, id) !== copies + 1) bad.push(`${id} ×${copies}: 보유 ${count(pick.run, id)}`);
        const skip = V.dispatchRun(C, forced, { type: 'choose', skip: true });
        const sc = summarizeEvents(skip.events, C).map((c) => c.text).join('|');
        if (count(skip.run, id) !== copies) bad.push(`${id} ×${copies}: 건너뛰었는데 보유 ${count(skip.run, id)}`);
        if (sc.includes(C.getCoin(id).name)) bad.push(`${id} ×${copies}: 건너뛰었는데 칩 "${sc}" 에 코인 이름`);
      }
    }
    assert.deepEqual(bad, []);
  });
});
