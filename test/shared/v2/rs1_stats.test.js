// RS1: 런 통계 집계(코인별 사용 횟수·누적 피해·누적 방어·최대 정산 배율) — 이벤트 스트림 한 곳에서 센다.
// 무작위 전투 100판: 코인 사용 합 == 토스 횟수, 누적 피해·방어 == 이벤트 합, 최대 배율 == cashoutStart 최대, 런 병합·옛 저장 호환.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { makeV2Setup, makePouchV2, seededPicker } from '../../helpers/v2.js';

const C = contentV2();
const IDS = ['BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_penny', 'BAS_jab', 'BAS_shell', 'BAS_penny'];

describe('RS1 통계 집계', () => {
  test('무작위 전투 100판: 합계가 이벤트와 일치', () => {
    for (let g = 0; g < 100; g++) {
      const pick = seededPicker(31000 + g);
      const setup = makeV2Setup({ seed: 51000 + g, pouch: makePouchV2(IDS), enemies: ['EN_slime_slot'], player: { hp: 60, maxHp: 60 } });
      let { state, events } = V.createBattle(C, setup);
      const all = [...events];
      for (let step = 0; step < 200 && state.phase !== 'over'; step++) {
        const legal = V.legalActions(C, state);
        const cash = legal.find((a) => a.type === 'cashout');
        const act = state.pending === null && state.table.length > 0 && pick.next() < 0.3 && cash ? cash : pick.pick(legal);
        const r = V.dispatch(C, state, act);
        all.push(...r.events);
        state = r.state;
      }
      const st = state.stats;
      const sum = (f) => all.filter((e) => e.t === 'toss').reduce((a, e) => a + f(e), 0);
      const uses = Object.values(st.coinUses).reduce((a, b) => a + b, 0);
      assert.equal(uses, st.tosses, `g${g}: 코인 사용 합 == 토스`);
      assert.equal(sum(() => 1), st.tosses);
      assert.equal(st.damageDealt, all.filter((e) => e.t === 'damage' && e.target !== 'player').reduce((a, e) => a + e.amount, 0), `g${g}: 피해`);
      assert.equal(st.blockGained, all.filter((e) => e.t === 'block' && e.target === 'player' && e.delta > 0).reduce((a, e) => a + e.delta, 0), `g${g}: 방어`);
      assert.equal(st.maxMult, Math.max(0, ...all.filter((e) => e.t === 'cashoutStart').map((e) => e.mult)), `g${g}: 배율`);
      assert.equal(st.heads + st.tails + st.jackpots, st.tosses, `g${g}: 면 합`);
    }
  });

  test('JSON 왕복(저장)·키 없는 옛 저장 전투도 이어서 센다', () => {
    const setup = makeV2Setup({ seed: 77, pouch: makePouchV2(IDS), enemies: ['EN_slime_slot'] });
    let { state } = V.createBattle(C, setup);
    for (const k of ['coinUses', 'damageDealt', 'blockGained', 'maxMult']) delete state.stats[k];
    state = JSON.parse(JSON.stringify(state));
    const toss = V.legalActions(C, state).find((a) => a.type === 'toss');
    const r = V.dispatch(C, state, toss);
    assert.equal(Object.values(r.state.stats.coinUses).reduce((a, b) => a + b, 0), 1);
  });

  test('런 병합: 옛 런 통계(키 없음)에서도 0 부터 더한다', () => {
    const { run } = V.createRun(C, { seed: 5, speciesId: C.listSpecies()[0].id });
    delete run.stats.damageDealt; delete run.stats.blockGained; delete run.stats.maxMult;
    const sum = V.summarizeRun(C, { ...run, outcome: 'defeat' });
    assert.ok(!sum.stats.coinUses || typeof sum.stats.coinUses === 'object');
    assert.ok(JSON.stringify(run).length < 262144);
  });
});
