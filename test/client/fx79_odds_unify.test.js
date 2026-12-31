// FX79: 전투 중 손패 코인 확률 표기 통일 — 한 번 탭(기본)·두 번 탭/호버(상세)·막대가 같은 숫자·같은 볼드 플래그, tossChances 와 일치.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { oddsMarks, basePct } from '../../src/client/gfx/liveodds.js';
import { coinTipModelBasic, coinTipModel } from '../../src/client/gfx/coins.js';
import { oddsBarModel } from '../../src/client/battle/v2/oddsbar.js';
import { battleRun, V2, useMeasure } from '../helpers/c1_v2.js';

const MEASURE = (ch) => (/[가-힯]/.test(ch) ? 10 : 5);
const oddsRow = (m) => m.rows.find((r) => r.kind === 'oddsText' || r.kind === 'odds');

describe('FX79 확률 표기 통일', () => {
  useMeasure(MEASURE);
  const { content, battle } = battleRun();

  const withState = (st, mods = {}) => {
    const s = structuredClone(battle);
    Object.assign(s.player.statuses, { blessed: 0, jinx: 0 }, st);
    Object.assign(s.modifiers, { headsBonus: 0, jackpotBonus: 0 }, mods); // 시작 유물 보정을 걷어 "보정 없음" 기준을 만든다
    return s;
  };

  test('기본 툴팁 == 상세 == 막대 == tossChances(열기·축복·징크스·잭팟 보너스 조합)', () => {
    const combos = [
      [{}, {}], [{ blessed: 2 }, {}], [{ jinx: 1 }, {}], [{ blessed: 1, jinx: 3 }, { jackpotBonus: 4 }], [{}, { headsBonus: 7, jackpotBonus: 2 }],
    ];
    for (const heat of [0, 3, 6, 10]) {
      for (const [st, mods] of combos) {
        const s = withState(st, mods);
        s.player.heat = heat;
        for (const c of s.hand) {
          const view = content.coinView(c);
          const live = V2.coinChances(content, s, c);
          const mk = oddsMarks(view, live);
          assert.equal(mk.pct.H + mk.pct.T + mk.pct.E, 100, c.id);
          const basic = oddsRow(coinTipModelBasic(view, { odds: live }));
          const detail = oddsRow(coinTipModel(view, { odds: live }));
          assert.deepEqual(basic.pct, mk.pct, `${c.id} basic`);
          assert.deepEqual(detail.pct, mk.pct, `${c.id} detail`);
          assert.deepEqual(basic.bold, mk.bold, `${c.id} basic bold`);
          assert.deepEqual(detail.bold, mk.bold, `${c.id} detail bold`);
          const od = V2.tossOdds(content, s, { inst: c.inst });
          if (od) {
            const bar = oddsBarModel(od, view);
            const txt = bar.segments.map((x) => x[0].text).join('|');
            assert.ok(txt.includes(`앞 ${mk.pct.H}%`), `${c.id} bar H ${txt}`);
            assert.ok(txt.includes(`뒤 ${mk.pct.T}%`), `${c.id} bar T ${txt}`);
            if (mk.pct.E) assert.ok(txt.includes(`잭팟 ${mk.pct.E}%`), `${c.id} bar E ${txt}`);
            const hseg = bar.segments.find((x) => x[0].text.startsWith('앞 '));
            if (hseg) assert.equal(!!hseg[0].bold, mk.bold.H, `${c.id} bar bold H`);
          }
        }
      }
    }
  });

  test('보정 없는 코인은 볼드 없음, 상태가 있으면 바뀐 숫자만 볼드', () => {
    const c = battle.hand.find((x) => !x.merged && content.coinView(x).jackpot > 0);
    const view = content.coinView(c);
    const plain = oddsMarks(view, V2.coinChances(content, withState({}), c));
    assert.deepEqual(plain.bold, { H: false, T: false, E: false });
    assert.deepEqual(plain.pct, basePct(view));
    const blessed = oddsMarks(view, V2.coinChances(content, withState({ blessed: 2 }), c));
    assert.deepEqual(blessed.bold, { H: true, T: true, E: false });
    const jp = oddsMarks(view, V2.coinChances(content, withState({}, { jackpotBonus: 5 }), c));
    assert.equal(jp.bold.E, true);
  });

  test('전투 밖(live 없음)은 기본값·볼드 없음', () => {
    const view = content.coinView(battle.hand[0]);
    const m = oddsRow(coinTipModelBasic(view));
    assert.deepEqual(m.pct, basePct(view));
    assert.ok(!m.bold || !Object.values(m.bold).some(Boolean));
  });

  test('합성 코인은 +5·+3 보정이라 볼드, 잭팟 0 코인은 잭팟 볼드 없음', () => {
    const c = { ...battle.hand.find((x) => content.coinView(x).jackpot > 0), merged: true };
    const view = content.coinView(c);
    const mk = oddsMarks(view, V2.coinChances(content, battle, c));
    assert.equal(mk.bold.H, true);
    assert.equal(mk.bold.E, true);
    const z = oddsMarks({ ...view, jackpot: 0 }, { pH: 55, pJ: 0 });
    assert.equal(z.bold.E, false);
    assert.equal(z.pct.E, 0);
  });
});
