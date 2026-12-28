// D3(CURSE_V2 §1.5-10): 저주 4시점 무작위 퍼저 1,000판 — 판 ≤ 상한, 열기 0..10, 체력 정합, 소프트락 0, 턴당 자동 발동 ≤ 3.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { makeV2Setup, makePouchV2, checkV2Invariants, seededPicker } from '../../helpers/v2.js';

const C = contentV2();
const CURSES = C.listCoins({ rarity: 'curse' }).map((c) => c.id);
const FILLER = ['BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_penny'];
const RELICS = ['REL_curse_furnace', 'REL_grudge_ledger', 'REL_tithe_box', 'REL_coal_tongs', 'REL_curse_bond', 'REL_moon_debt', 'REL_lead_lining']
  .filter((id) => { try { C.getRelic(id); return true; } catch { return false; } });

describe('D3 저주 · ⑩ 퍼저', () => {
  test('저주 18종 균등 주머니 1,000판: 불변식 위반·소프트락·상한 초과 없음', () => {
    const N = 1000;
    let totalFired = 0;
    const timings = { firstToss: 0, cashoutEnd: 0, onBust: 0, endTurnHeld: 0 };
    for (let g = 0; g < N; g++) {
      const pick = seededPicker(9000 + g);
      const n = 3 + pick.int(6);
      const ids = [];
      for (let i = 0; i < n; i++) ids.push(CURSES[(g + i * 5) % CURSES.length]);
      while (ids.length < 12) ids.push(pick.pick(FILLER));
      const relics = g % 3 === 0 && RELICS.length ? [pick.pick(RELICS)] : [];
      const setup = makeV2Setup({
        seed: 70000 + g, pouch: makePouchV2(ids), enemies: ['EN_slime_slot'], relics, player: { hp: 70, maxHp: 70 },
      });
      let { state, events } = V.createBattle(C, setup);
      const pouch = setup.pouch.map((c) => c.inst);
      let turnAuto = 0;
      const scan = (ev) => {
        for (const e of ev) {
          if (e.t === 'turnStart' && e.side === 'player') turnAuto = 0;
          if (e.t === 'curseFired') {
            totalFired += 1;
            timings[e.timing] += 1;
            if (e.auto) turnAuto += 1;
            assert.ok(turnAuto <= C.constants.CURSE_AUTO_CAP, `g${g}: 턴당 자동 발동 ${turnAuto}`);
          }
        }
      };
      scan(events);
      let steps = 0;
      while (state.phase !== 'over' && steps < 160) {
        const legal = V.legalActions(C, state);
        assert.ok(legal.length > 0, `g${g}: 소프트락(합법 행동 없음) phase=${state.phase} pending=${state.pending !== null}`);
        const cash = legal.find((a) => a.type === 'cashout');
        const act = state.pending !== null ? pick.pick(legal) : (state.table.length > 0 && pick.next() < 0.3 ? cash : pick.pick(legal));
        const r = V.dispatch(C, state, act);
        assert.notEqual(r.events[0]?.t, 'rejected', `g${g}: 합법 행동 거부 ${JSON.stringify(act)}`);
        scan(r.events);
        state = g % 10 === 0 ? JSON.parse(JSON.stringify(r.state)) : r.state; // 세이브 복원(JSON 왕복)
        steps += 1;
        assert.ok(state.table.length <= C.constants.TABLE_MAX + state.modifiers.tableMax, `g${g}: 판 초과`);
        assert.ok(state.player.heat >= 0 && state.player.heat <= 10, `g${g}: 열기 ${state.player.heat}`);
        assert.ok(state.player.hp >= 0 && state.player.hp <= state.player.maxHp, `g${g}: 체력 ${state.player.hp}`);
        assert.deepEqual(checkV2Invariants(state, { pouchInsts: state.phase === 'over' ? null : pouch }), [], `g${g}`);
        if (state.pending === null && state.phase === 'toss') {
          // 저주 중 직접 던질 수 있는 것은 endTurnHeld 뿐
          for (const a of V.legalActions(C, state)) {
            if (a.type !== 'toss') continue;
            const c = state.hand.find((h) => h.inst === a.inst);
            const d = C.getCoin(c.id);
            if (d.rarity === 'curse') assert.equal(d.curse.timing, 'endTurnHeld', `g${g}: ${c.id} 가 합법 토스에 있다`);
          }
        }
      }
    }
    assert.ok(totalFired > N, `저주가 충분히 발동해야 한다: ${totalFired}`);
    for (const [k, v] of Object.entries(timings)) assert.ok(v > 20, `${k} 시점 표본 ${v}`);
  });
});
