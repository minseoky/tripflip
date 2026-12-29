// SV1(P2-SV-3): 선택 대기(pending) 상태가 스냅샷에 실려, 새로고침해도 같은 선택창·같은 후보로 복원된다
// → "엿보고 되돌리기"(선택 창이 열린 뒤 새로고침으로 토스 전·결제 전으로 돌아가기) 차단.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2, battleRun } from '../../helpers/c1_v2.js';
import { makeDisp } from '../../../src/client/battle/v2/model.js';

const C = contentV2();
const roundTrip = (run) => V.restoreRun(C, V.serializeRun(run));

function mapRun(seed, species = 'SP_glim') {
  const { run } = V.createRun(C, { seed, speciesId: species, dose: 0 });
  run.gold = 400;
  return run;
}
function openEvent(run, id) {
  return { ...run, screen: 'event', event: { id, chosen: null, result: null, success: null, toss: null }, seenEvents: [...run.seenEvents, id] };
}

// 모든 이벤트 × 선택지 중 run.pending 을 여는 경우를 모은다(여러 시드).
function pendingScenarios(seeds) {
  const out = [];
  for (const ev of C.listEvents({})) {
    for (const seed of seeds) {
      for (let index = 0; index < 4; index++) {
        const base = openEvent(mapRun(seed), ev.id);
        const r = V.dispatchRun(C, base, { type: 'eventChoice', index });
        if (r.events[0]?.t === 'rejected') continue;
        if (r.run.pending) out.push({ ev: ev.id, seed, index, before: base, after: r.run });
      }
    }
  }
  return out;
}

describe('SV1 런 화면 pending', () => {
  const scen = pendingScenarios([1, 2, 3]);

  test('이벤트가 여는 pending 종류가 여러 개 있다(전수 테스트 전제)', () => {
    const kinds = new Set(scen.map((s) => s.after.pending.kind));
    assert.ok(scen.length > 0);
    for (const k of ['coinChoice', 'upgradeFace', 'removeCoin']) assert.ok(kinds.has(k), `kind ${k} 없음: ${[...kinds]}`);
  });

  test('모든 pending: 저장→복원이 같은 상태·같은 후보(deepEqual) + 합법 행동 동일', () => {
    for (const s of scen) {
      const back = roundTrip(s.after);
      assert.deepEqual(back, s.after, `${s.ev}#${s.index}`);
      assert.deepEqual(V.legalRunActions(C, back), V.legalRunActions(C, s.after));
    }
  });

  test('모든 pending: 복원한 런에서 각 선택을 해도 원본과 결과가 같다(재추첨 0)', () => {
    for (const s of scen) {
      const back = roundTrip(s.after);
      for (const a of V.legalRunActions(C, s.after)) {
        const x = V.dispatchRun(C, s.after, a);
        const y = V.dispatchRun(C, back, a);
        assert.deepEqual(y.run, x.run, `${s.ev}#${s.index} ${JSON.stringify(a)}`);
        assert.deepEqual(y.events, x.events);
      }
    }
  });

  test('보상 itemReplace pending 도 복원된다', () => {
    const run = mapRun(9);
    run.items = run.items.map(() => 'ITM_trip_candy');
    const withRw = V.debugReward(C, { ...run, screen: 'map' }, 'normal', { item: 'ITM_luck_drop' });
    const r = V.dispatchRun(C, withRw, { type: 'takeItem' });
    if (!r.run.pending) return; // 빈 칸이 있으면 pending 없음(다른 시나리오가 덮는다)
    assert.equal(r.run.pending.kind, 'itemReplace');
    assert.deepEqual(roundTrip(r.run), r.run);
  });

  test('옛 세이브(pending null)는 그대로 통과', () => {
    const run = mapRun(4);
    assert.equal(roundTrip(run).pending, null);
  });

  test('손상된 pending(알 수 없는 종류·배열 아님)은 거부', () => {
    const s = scen[0];
    const bad = JSON.parse(V.serializeRun(s.after));
    bad.pending = { kind: 'nope' };
    assert.throws(() => V.restoreRun(C, bad), /pending/);
    bad.pending = 'x';
    assert.throws(() => V.restoreRun(C, bad), /pending/);
  });

  test('전투 중 run.pending 은 여전히 거부', () => {
    const { run } = battleRun({ seed: 3 });
    const bad = JSON.parse(V.serializeRun(run));
    bad.pending = { kind: 'coinChoice', coins: [], rest: [] };
    assert.throws(() => V.restoreRun(C, bad));
  });

  test('결정론 드라이런 200 시드: 가챠 결제 뒤 복원해도 후보·재화가 같다', () => {
    let n = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const base = openEvent(mapRun(seed), 'EV_gacha_machine');
      const r = V.dispatchRun(C, base, { type: 'eventChoice', index: 0 });
      if (!r.run.pending) continue;
      n++;
      const back = roundTrip(r.run);
      assert.equal(back.gold, r.run.gold);
      assert.deepEqual(back.pending.coins, r.run.pending.coins);
    }
    assert.ok(n > 100, `pending 진입 ${n}`);
  });
});

describe('SV1 전투 choose pending', () => {
  function chooseScenarios() {
    const out = [];
    for (const id of ['UNC_mirror', 'UNC_blink', 'NUL_shadow_mirror', 'RAR_dealer_glove']) {
      for (let seed = 1; seed <= 40; seed++) {
        const { run } = battleRun({ seed });
        const b = run.battle;
        if (!b.hand.length) continue;
        // 손 앞쪽 코인들을 먼저 던져 판에 코인을 깔고, 마지막으로 choose 코인을 던진다(자기 자신만 고를 수 있으면 자동 해소)
        const card = b.hand[b.hand.length - 1];
        let run2 = { ...run, battle: { ...b, hand: [...b.hand.slice(0, -1), { ...card, id }] } };
        let r = null;
        const insts = run2.battle.hand.map((c) => c.inst);
        for (const inst of insts) {
          const x = V.dispatchRun(C, run2, { type: 'battle', action: { type: 'toss', inst } });
          if (x.events[0]?.t === 'rejected') break;
          r = x;
          run2 = x.run;
          if (x.run.battle?.pending || x.run.screen !== 'battle') break;
        }
        if (!r) continue;
        if (r.run.battle?.pending) out.push({ id, seed, after: r.run });
      }
    }
    return out;
  }

  test('choose 코인을 던져 pending 이 생기면 저장→복원이 동일하고 선택 결과도 같다', () => {
    const scen = chooseScenarios();
    assert.ok(scen.length > 0, 'choose pending 을 만들 수 없다');
    for (const s of scen) {
      const back = roundTrip(s.after);
      assert.deepEqual(back, s.after, `${s.id}/${s.seed}`);
      assert.deepEqual(makeDisp(C, back.battle).pending, makeDisp(C, s.after.battle).pending); // 이어하기 화면도 같은 선택창
      for (const a of V.legalRunActions(C, s.after)) {
        if (a.type !== 'battle') continue;
        const x = V.dispatchRun(C, s.after, a);
        const y = V.dispatchRun(C, back, a);
        assert.deepEqual(y.run, x.run);
      }
    }
  });
});
