// D3 런 화면 순수 모델: 보상 묶음 항목·저주 유물 해제 선택지·상점 제거 가격·입구 유물·타이밍 필터·결과 칩.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  rewardCoinEntry, rewardCoinId, rewardRelicEntries, removeTargets, curseInflow, filterEntries, cardEntries, TIMING_FILTERS, summarizeEvents,
} from '../../src/client/runscreens/model.js';
import { filterEntries as codexFilter, groupChoices } from '../../src/client/meta/model.js';
import { contentV2 } from '../helpers/c1_v2.js';

const C = contentV2();

describe('D3 보상 항목', () => {
  test('코인 후보: 문자열은 그대로, {curse, upgrades} 는 저주 코인 + 묶음 표시', () => {
    assert.deepEqual(rewardCoinEntry('BAS_jab'), { kind: 'coin', id: 'BAS_jab' });
    const b = rewardCoinEntry({ curse: 'CUR_lead_slug', upgrades: 1 });
    assert.equal(b.id, 'CUR_lead_slug');
    assert.deepEqual(b.bundle, { upgrades: 1 });
    assert.equal(rewardCoinId({ curse: 'CUR_hot_coal', upgrades: 1 }), 'CUR_hot_coal');
    assert.equal(rewardCoinId('BAS_jab'), 'BAS_jab');
  });

  test('유물 후보: 전당표 묶음은 희귀 코인 1택 태그, 보스 해제 선택지는 뒤에 붙는다', () => {
    const e = rewardRelicEntries({ relics: ['REL_lucky_antenna', { relic: 'REL_lead_boots', coinChoice: 'rare' }], release: ['REL_dull_dial'] });
    assert.equal(e.length, 3);
    assert.equal(e[0].bundle, undefined);
    assert.equal(e[1].id, 'REL_lead_boots');
    assert.match(e[1].tag, /희귀 코인/);
    assert.equal(e[2].release, true);
    assert.equal(e[2].id, 'REL_dull_dial');
  });
});

describe('D3 상점·유물', () => {
  test('제거 대상: 일반 가격에 모자라도 저주 코인은 대상(35)', () => {
    const shop = { removeCost: 80, removeCurseCost: 35 };
    const cards = [{ inst: 'a', id: 'BAS_jab' }, { inst: 'b', id: 'CUR_lead_slug' }];
    const isCurse = (c) => c.id.startsWith('CUR_');
    assert.deepEqual(removeTargets(shop, cards, 40, isCurse), [{ inst: 'b', price: 35 }]);
    assert.equal(removeTargets(shop, cards, 100, isCurse).length, 2);
    assert.equal(removeTargets(shop, cards, 10, isCurse).length, 0);
  });

  test('입구 유물 4종만 「저주 유입」, 저주 유물·일반 유물은 아니다', () => {
    const inflow = C.listRelics().filter((r) => curseInflow(r)).map((r) => r.id).sort();
    assert.deepEqual(inflow, ['REL_black_envelope', 'REL_dealer_card', 'REL_hexed_compass', 'REL_pawn_ticket']);
    assert.equal(curseInflow(null), false);
  });
});

describe('D3 도감·주머니 필터', () => {
  test('주머니 타이밍 필터: 저주 18종이 시점별로 갈린다', () => {
    const cards = C.listCoins({ rarity: 'curse' }).map((c, i) => ({ inst: `k${i}`, id: c.id, up: { H: 0, T: 0 }, merged: false }));
    const all = cardEntries(C, cards);
    const counts = TIMING_FILTERS.slice(1).map(([t]) => filterEntries(all, { timing: t }).length);
    assert.deepEqual(counts, [5, 5, 4, 4]);
    assert.equal(filterEntries(all, {}).length, 18);
  });

  test('도감: 코인 탭에 타이밍 그룹, 유물 탭에 저주 등급 그룹', () => {
    assert.ok(groupChoices('coins').some(([id]) => id === 'timing:cashoutEnd'));
    assert.ok(groupChoices('relics').some(([id]) => id === 'relicRarity:curse'));
    const entries = [
      ...C.listCoins({ rarity: 'curse' }).map((c) => ({ tab: 'coins', id: c.id, name: c.name, group: c.rarity, discovered: true, ref: c })),
      ...C.listRelics().map((r) => ({ tab: 'relics', id: r.id, name: r.name, group: r.kind, discovered: true, ref: r })),
    ];
    assert.equal(codexFilter(entries, { group: 'timing:onBust' }).length, 4);
    assert.equal(codexFilter(entries, { group: 'relicRarity:curse' }).length, 9);
  });
});

describe('D3 결과 칩', () => {
  test('딜러·저주 유물·저주 코인·저주 유물 해제', () => {
    const out = summarizeEvents([
      { t: 'purchased', kind: 'dealer', id: 'CUR_lead_slug', price: 0, bonusGold: 45 },
      { t: 'relicGained', id: 'REL_lead_boots' },
      { t: 'coinAdded', id: 'CUR_hot_coal' },
      { t: 'purchased', kind: 'remove', id: 'REL_lead_boots', price: 90, relic: true },
    ], C);
    assert.match(out[0].text, /저주 「납 조각」 받음/);
    assert.equal(out[0].tone, 'bad');
    assert.match(out[1].text, /^저주 유물/);
    assert.equal(out[1].tone, 'bad');
    assert.match(out[2].text, /^저주 코인/);
    assert.match(out[3].text, /저주 유물 「납 장화」 해제 −90/);
  });
});
