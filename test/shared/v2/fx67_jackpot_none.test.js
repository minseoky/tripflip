// FX67: jackpot 0 = 잭팟 없음(유물 jackpotBonus·합성 +3 으로도 안 난다). 대상은 잭팟 때 양면 효과가 서로를 상쇄하는 3종.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { jackpotChance } from '../../../src/shared/v2/toss.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, makePouchV2 } from '../../helpers/v2.js';
import { oddsLine, coinTooltipModel } from '../../../src/client/coininfo.js';
import { coinOddsFor } from '../../../src/client/gfx/coinfaces.js';
import { faceOddsPct } from '../../../src/shared/toss.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const read = (p) => JSON.parse(readFileSync(new URL(`../../../data/v2/${p}.json`, import.meta.url), 'utf8'));

// 잭팟이 나와도 효과가 상쇄·무의미해지는 코인(의도). 새 jackpot:0 코인은 이 표에 이유와 함께 올려야 한다.
const NO_JACKPOT = Object.freeze({
  RAR_fate_dial: '축복 3 ↔ 징크스 3: 앞면 확률 +30 −30 = 0, 다른 효과 없음',
  ZIZ_rhythm: '축복 1 ↔ 징크스 1 상쇄, 뽑기 2 만 남는다',
  UNC_mirror: '직전 코인 뒤집기 두 번 = 같은 코인을 두 번 뒤집어 효과 없음',
});
const IDS = Object.keys(NO_JACKPOT);

describe('FX67 jackpotChance — jackpot 0 이면 항상 0', () => {
  test('보너스·합성에도 0', () => {
    assert.equal(jackpotChance({ jackpot: 0 }, { jackpotBonus: 10 }), 0);
    assert.equal(jackpotChance({ jackpot: 0, merged: true }, { jackpotBonus: 15 }), 0);
    assert.equal(jackpotChance({ jackpot: 0, merged: true }), 0);
  });
  test('그 밖은 현행: 2 + 5 = 7 · 합성 +3 · 상한 50 · 하한 0', () => {
    assert.equal(jackpotChance({ jackpot: 2 }, { jackpotBonus: 5 }), 7);
    assert.equal(jackpotChance({ jackpot: 2, merged: true }), 5);
    assert.equal(jackpotChance({ jackpot: 50 }, { jackpotBonus: 20 }), 50);
    assert.equal(jackpotChance({ jackpot: 2 }, { jackpotBonus: -5 }), 0);
    assert.equal(jackpotChance({}), 2);
  });
  test('jackpot>0 코인은 옛 식(clamp(j+b+3m,0,50))과 전수 동일', () => {
    for (let j = 1; j <= 50; j += 3) for (const b of [-10, 0, 5, 15]) for (const m of [false, true]) {
      assert.equal(jackpotChance({ jackpot: j, merged: m }, { jackpotBonus: b }), Math.min(50, Math.max(0, j + b + (m ? 3 : 0))));
    }
  });
});

describe('FX67 데이터 가드', () => {
  test('jackpot:0 코인 = 확정 3종 정확히(coins.json·coin_pool_spec.json 모두)', () => {
    const zero = read('coins').coins.filter((c) => c.jackpot === 0).map((c) => c.id).sort();
    assert.deepEqual(zero, [...IDS].sort());
    const spec = read('coin_pool_spec');
    const specZero = (spec.coins || []).filter((c) => c.jackpot === 0).map((c) => c.id).sort();
    assert.deepEqual(specZero, [...IDS].sort());
  });
  test('저주 코인은 대상이 아니다', () => {
    for (const c of read('coins').coins) if (c.rarity === 'curse') assert.ok(c.jackpot > 0, c.id);
  });
  test('이름·전략 태그·설명 문구에 잭팟 언급 없음(대상 3종)', () => {
    for (const c of read('coins').coins.filter((x) => IDS.includes(x.id))) {
      assert.ok(!/잭팟/.test(c.faces.H.text + c.faces.T.text), c.id);
    }
  });
});

describe('FX67 엔진 — 해당 코인은 유물이 있어도 J 가 안 난다', () => {
  const RELICS = ['REL_edge_grinder', 'REL_edge_lord'];
  for (const id of IDS) {
    test(`${id}: 2000 토스 중 J 0회 · 이벤트 pJ 0`, () => {
      let jackpots = 0;
      for (let seed = 1; seed <= 2000; seed++) {
        const s = startV2(V, C, { seed, enemies: ['EN_slime_slot'], relics: RELICS, pouch: makePouchV2(Array(5).fill(id)), extraModifiers: [{ jackpotBonus: 10 }] });
        const { events } = V.dispatch(C, structuredClone(s), { type: 'toss', inst: s.hand[0].inst });
        const ev = events.find((e) => e.t === 'toss');
        assert.equal(ev.pJ, 0);
        if (ev.face === 'J') jackpots++;
      }
      assert.equal(jackpots, 0);
    });
  }
  test('대조: 다른 코인(BAS_jab)은 같은 조건에서 pJ 17 이고 J 가 난다', () => {
    let jackpots = 0;
    let pJ = null;
    for (let seed = 1; seed <= 2000; seed++) {
      const s = startV2(V, C, { seed, enemies: ['EN_slime_slot'], relics: RELICS, pouch: makePouchV2(Array(5).fill('BAS_jab')) });
      const { events } = V.dispatch(C, structuredClone(s), { type: 'toss', inst: s.hand[0].inst });
      const ev = events.find((e) => e.t === 'toss');
      pJ = ev.pJ;
      if (ev.face === 'J') jackpots++;
    }
    assert.equal(pJ, 17);
    assert.ok(jackpots > 200 && jackpots < 500, `J ${jackpots}`);
  });
});

describe('FX67 표시 = 실제 확률', () => {
  const view = (id) => C.coinView({ inst: 'k1', id, up: { H: 0, T: 0 }, merged: false });
  test('기본 툴팁 확률 줄: 잭팟 없음', () => {
    assert.equal(oddsLine({ H: 50, T: 50, E: 0 }), '앞 50% · 뒤 50% · 잭팟 없음');
    assert.equal(oddsLine({ H: 49, T: 49, E: 2 }), '앞 49% · 뒤 49% · 잭팟 2%');
    for (const id of IDS) assert.match(coinTooltipModel(view(id), { level: 'basic' }).oddsText, /잭팟 없음$/);
  });
  test('다른 코인은 % 로 그대로', () => {
    assert.match(coinTooltipModel(view('BAS_jab'), { level: 'basic' }).oddsText, /잭팟 2%$/);
  });
  test('coinOddsFor: 보너스·합성을 줘도 0 — 엔진과 같은 함수', () => {
    for (const id of IDS) {
      assert.equal(coinOddsFor(view(id), true, { mod: { jackpotBonus: 10 } }).E, 0);
      assert.equal(faceOddsPct(50, jackpotChance({ jackpot: view(id).jackpot, merged: true }, { jackpotBonus: 10 })).E, 0);
    }
  });
});
