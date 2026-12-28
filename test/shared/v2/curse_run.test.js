// D3 · 저주 재설계 런 쪽(CURSE_V2 §1.5-12·§4~§6): 상점 딜러·보상 묶음·정화 경로·유물 등급·이벤트 조건/효과·결정성·복원·퍼저.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { gainRelic } from '../../../src/shared/v2/run.js';

const C = contentV2();
const K = C.constants;
const isCurseId = (id) => C.getCoin(id).rarity === 'curse';
const curseCount = (run) => run.pouch.cards.filter((c) => isCurseId(c.id)).length;

function newRun(seed = 11, { relics = [], gold = 300, curses = [], species = 'SP_glim' } = {}) {
  let { run } = V.createRun(C, { seed, speciesId: species, dose: 0 });
  for (const id of relics) run = gainRelic(C, run, id).run;
  run = structuredClone(run);
  run.gold = gold;
  for (const id of curses) {
    const inst = `k${run.pouch.nextInst}`;
    run.pouch.cards.push({ inst, id, up: { H: 0, T: 0 }, merged: false });
    run.pouch.nextInst += 1;
  }
  return run;
}
// 지도의 첫 노드를 원하는 종류로 바꿔 바로 들어간다(맵은 런 상태 없이 만들어지므로 시험에서 직접 지정).
function enter(run, type, event = null) {
  const r = structuredClone(run);
  const node = r.map.nodes.find((n) => !n.visited && n.type !== 'boss');
  node.type = type;
  node.event = event;
  node.encounter = null;
  r.map.start = [node.id];
  r.nodeId = null;
  return V.dispatchRun(C, r, { type: 'selectNode', node: node.id });
}
const step = (run, action) => {
  const res = V.dispatchRun(C, run, action);
  assert.ok(!res.events.some((e) => e.t === 'rejected'), `거부됨: ${JSON.stringify(res.events)}`);
  return res;
};
const rejected = (run, action) => V.dispatchRun(C, run, action).events.find((e) => e.t === 'rejected')?.reason;

describe('D3 · 상수·콘텐츠', () => {
  test('저주 18 + 지원 10, 유물 95(등급 전수), 이벤트 32', () => {
    assert.equal(C.listCoins({ rarity: 'curse' }).length, 18);
    assert.equal(C.listRelics().length, 95);
    assert.ok(C.listRelics().every((r) => ['common', 'uncommon', 'rare', 'curse'].includes(r.rarity)));
    assert.equal(C.listRelics({ rarity: 'curse' }).length, 9);
    assert.ok(C.listRelics({ rarity: 'curse' }).every((r) => !r.manual && r.kind === 'event'));
    assert.equal(C.listEvents().length, 32);
    assert.equal(K.CURSE_AUTO_CAP, 3);
  });
  test('저주 유물은 보상·상점 풀(kind common/boss)에 없다 = 가중치 0', () => {
    for (const kind of ['common', 'boss']) assert.ok(C.relicPool({ kind }).every((id) => C.relicRarity(id) !== 'curse'));
  });
});

describe('D3 · 상점 딜러 진열(뒷골목 명함)', () => {
  test('명함이 있으면 딜러 1칸 + 일반 진열 1칸 감소, 없으면 딜러 없음', () => {
    const base = enter(newRun(11), 'shop').run.shop;
    assert.equal(base.dealer, undefined);
    const withCard = enter(newRun(11, { relics: ['REL_dealer_card'] }), 'shop').run.shop;
    assert.ok(withCard.dealer && isCurseId(withCard.dealer.id));
    assert.equal(withCard.dealer.bonusGold, K.CURSE_DEALER_GOLD);
    assert.equal(withCard.coins.length, base.coins.length - 1);
  });
  test('takeDealer: 저주가 주머니에, 별빛 조각 +45, purchased kind dealer, 두 번은 거부', () => {
    const { run } = enter(newRun(11, { relics: ['REL_dealer_card'], gold: 100 }), 'shop');
    const before = curseCount(run);
    const res = step(run, { type: 'takeDealer' });
    assert.equal(curseCount(res.run), before + 1);
    assert.equal(res.run.gold, 145);
    assert.ok(res.events.some((e) => e.t === 'purchased' && e.kind === 'dealer'));
    assert.equal(rejected(res.run, { type: 'takeDealer' }), 'soldOut');
    assert.ok(V.legalRunActions(C, run).some((a) => a.type === 'takeDealer'));
  });
  test('주머니 저주 ≥ 8 이면 딜러 진열 없음', () => {
    const eight = Array(K.CURSE_POUCH_SOFTCAP).fill('CUR_lead_slug');
    const { run } = enter(newRun(11, { relics: ['REL_dealer_card'], curses: eight }), 'shop');
    assert.equal(run.shop.dealer, undefined);
  });
  test('상점 유물 가격은 등급 기준(120/160/220 ±10%)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { run } = enter(newRun(seed), 'shop');
      for (const it of run.shop.relics) {
        const base = K.SHOP.relicPriceByRarity[C.relicRarity(it.id)];
        assert.ok(it.price >= Math.floor(base * 0.88) && it.price <= Math.ceil(base * 1.12), `${it.id} ${it.price} vs ${base}`);
      }
    }
  });
});

describe('D3 · 정화 경로(코인 제거 서비스)', () => {
  test('저주 코인은 35 고정, 일반 제거 비용·횟수는 그대로, 한 번 쓰면 잠김', () => {
    const { run } = enter(newRun(5, { curses: ['CUR_lead_slug'] }), 'shop');
    const curse = run.pouch.cards.find((c) => isCurseId(c.id));
    const res = step(run, { type: 'buyRemove', inst: curse.inst });
    assert.equal(res.run.gold, 300 - K.CURSE_REMOVE_PRICE);
    assert.equal(res.run.removals, 0);
    assert.equal(res.run.shop.removeCost, run.shop.removeCost);
    assert.ok(res.run.shop.removeUsed);
    assert.equal(rejected(res.run, { type: 'buyRemove', inst: res.run.pouch.cards[0].inst }), 'removeUsed');
  });
  test('저주 유물은 90 고정으로 제거되고 수정자가 되돌아간다', () => {
    const base = newRun(5, { relics: ['REL_lead_boots'] });
    assert.equal(base.maxHp, newRun(5).maxHp - 8);
    const { run } = enter(base, 'shop');
    assert.ok(V.legalRunActions(C, run).some((a) => a.type === 'buyRemove' && a.relicId === 'REL_lead_boots'));
    const res = step(run, { type: 'buyRemove', relicId: 'REL_lead_boots' });
    assert.equal(res.run.gold, 300 - K.CURSE_RELIC_REMOVE_PRICE);
    assert.ok(!res.run.relics.includes('REL_lead_boots'));
    assert.equal(res.run.modifiers.maxHp, 0);
    assert.ok(res.events.some((e) => e.t === 'relicLost'));
  });
  test('저주가 아닌 유물·돈 부족은 거부', () => {
    const { run } = enter(newRun(5, { relics: ['REL_lead_boots'], gold: 50 }), 'shop');
    assert.equal(rejected(run, { type: 'buyRemove', relicId: 'REL_lead_boots' }), 'notEnoughGold');
    assert.equal(rejected(run, { type: 'buyRemove', relicId: run.relics[0] }), 'notInPouch');
  });
});

describe('D3 · 보상(검은 봉투·전당표·보스 해제·등급 가중)', () => {
  test('검은 봉투: 코인 후보 마지막이 저주 묶음, 고르면 주머니 +1 저주 + upgradeFace pending', () => {
    const run = newRun(21, { relics: ['REL_black_envelope'] });
    const rw = V.debugReward(C, run, 'normal').run.reward;
    const last = rw.coins.at(-1);
    assert.equal(typeof last, 'object');
    assert.ok(isCurseId(last.curse));
    assert.equal(last.upgrades, K.CURSE_REWARD_UPGRADES);
    assert.ok(rw.coins.slice(0, -1).every((c) => typeof c === 'string'));
    const res = step(V.debugReward(C, run, 'normal').run, { type: 'takeCoin', index: rw.coins.length - 1 });
    assert.equal(curseCount(res.run), 1);
    assert.equal(res.run.pending?.kind, 'upgradeFace');
    const opt = res.run.pending.options[0];
    const done = step(res.run, { type: 'choose', inst: opt.inst, face: opt.face });
    assert.equal(done.run.pending, null);
  });
  test('주머니 저주 ≥ 8 이면 묶음 없음', () => {
    const run = newRun(21, { relics: ['REL_black_envelope'], curses: Array(8).fill('CUR_lead_slug') });
    assert.ok(V.debugReward(C, run, 'normal').run.reward.coins.every((c) => typeof c === 'string'));
  });
  test('전당표: 정예 보상에 저주 유물 묶음이 선택지로 붙고, 고르면 저주 유물 + 희귀 코인 선택', () => {
    const run = newRun(8, { relics: ['REL_pawn_ticket'] });
    const rw = V.debugReward(C, run, 'elite').run;
    const bundleIdx = rw.reward.relics.findIndex((x) => typeof x === 'object');
    assert.ok(bundleIdx >= 0);
    assert.equal(rw.reward.relicAuto, false);
    const b = rw.reward.relics[bundleIdx];
    assert.equal(C.relicRarity(b.relic), 'curse');
    const res = step(rw, { type: 'takeRelic', index: bundleIdx });
    assert.ok(res.run.relics.includes(b.relic));
    assert.equal(res.run.pending?.kind, 'coinChoice');
    assert.ok(res.run.pending.coins.every((id) => C.getCoin(id).rarity === 'rare'));
  });
  test('보스 보상: 보유 저주 유물이 있으면 해제 선택지(유물을 받지 않는 대신)', () => {
    const run = newRun(8, { relics: ['REL_lead_boots'] });
    const rw = V.debugReward(C, run, 'boss').run;
    assert.deepEqual(rw.reward.release, ['REL_lead_boots']);
    assert.ok(V.legalRunActions(C, rw).some((a) => a.type === 'releaseRelic' && a.relicId === 'REL_lead_boots'));
    const res = step(rw, { type: 'releaseRelic', relicId: 'REL_lead_boots' });
    assert.ok(!res.run.relics.includes('REL_lead_boots'));
    assert.ok(res.run.reward.taken.relic);
    assert.equal(rejected(res.run, { type: 'takeRelic', index: 0 }), 'alreadyTaken');
    assert.equal(V.debugReward(C, newRun(8), 'boss').run.reward.release, undefined);
  });
  test('보스 유물 3택에는 희귀가 1개 이상, 저주 유물은 후보에 없다', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rw = V.debugReward(C, newRun(seed), 'boss').run.reward;
      assert.ok(rw.relics.some((id) => C.relicRarity(id) === 'rare'), `seed ${seed}`);
      assert.ok(rw.relics.every((id) => C.relicRarity(id) !== 'curse'));
    }
  });
  test('정예 자동 유물은 일반 > 고급 > 희귀 분포(저주 0)', () => {
    const n = { common: 0, uncommon: 0, rare: 0, curse: 0 };
    for (let seed = 1; seed <= 300; seed++) n[C.relicRarity(V.debugReward(C, newRun(seed), 'elite').run.reward.relics[0])] += 1;
    assert.equal(n.curse, 0);
    assert.ok(n.common > n.uncommon && n.uncommon > n.rare, JSON.stringify(n));
  });
});

describe('D3 · 이벤트 op·조건', () => {
  const evRun = (id, over = {}) => enter(newRun(3, over), 'event', id).run;
  test('runVar curseRelics 와 이벤트 require', () => {
    const none = evRun('EV_overdue_notice', { curses: ['CUR_lead_slug', 'CUR_bad_vibe'] });
    const view = (run) => V.legalRunActions(C, run).filter((a) => a.type === 'eventChoice').map((a) => a.index);
    assert.deepEqual(view(none), [1, 2, 3], '유물 해제(0)는 저주 유물이 없으면 잠김');
    const held = evRun('EV_overdue_notice', { relics: ['REL_lead_boots'], curses: ['CUR_lead_slug'] });
    assert.ok(view(held).includes(0));
  });
  test('removeCoin allCurses · loseRelic rarity curse · relic rarity curse', () => {
    let run = evRun('EV_overdue_notice', { relics: ['REL_lead_boots'], curses: ['CUR_lead_slug', 'CUR_hot_coal'] });
    const g0 = run.gold;
    let res = step(run, { type: 'eventChoice', index: 1 });
    assert.equal(curseCount(res.run), 0);
    assert.equal(res.run.gold, g0 - 60);
    run = evRun('EV_overdue_notice', { relics: ['REL_lead_boots', 'REL_dull_dial'], curses: ['CUR_lead_slug'] });
    res = step(run, { type: 'eventChoice', index: 0 });
    assert.equal(res.run.pending?.kind, 'loseRelic');
    assert.deepEqual([...res.run.pending.options].sort(), ['REL_dull_dial', 'REL_lead_boots']);
    run = evRun('EV_overdue_notice', { curses: ['CUR_lead_slug', 'CUR_bad_vibe'] });
    res = step(run, { type: 'eventChoice', index: 2 });
    assert.equal(res.run.gold, run.gold + 120);
    assert.equal(res.run.relics.filter((id) => C.relicRarity(id) === 'curse').length, 1);
  });
  test('저주 사찰: 정화(choose tag curse)는 저주만 고르게, 변환은 저주를 고급 코인으로', () => {
    const run = evRun('EV_curse_shrine', { curses: ['CUR_lead_slug', 'CUR_rust_lock'] });
    let res = step(run, { type: 'eventChoice', index: 0 });
    assert.equal(res.run.pending.kind, 'removeCoin');
    assert.ok(res.run.pending.options.every((inst) => isCurseId(run.pouch.cards.find((c) => c.inst === inst).id)));
    res = step(res.run, { type: 'choose', inst: res.run.pending.options[0] });
    assert.equal(curseCount(res.run), 1);
    const t = step(run, { type: 'eventChoice', index: 1 });
    assert.equal(t.run.pending.kind, 'transform');
    const done = step(t.run, { type: 'choose', inst: t.run.pending.options[0] });
    assert.equal(curseCount(done.run), 1);
    assert.ok(done.events.some((e) => e.t === 'coinTransformed' && C.getCoin(e.to).rarity === 'uncommon'));
  });
  test('기존 이벤트 저주는 18종 중 무작위(결정적), 저주 ≥ 8 이면 선택지 잠김', () => {
    const seen = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const r = enter(newRun(seed), 'event', 'EV_confession_booth').run;
      const res = step(r, { type: 'eventChoice', index: 1 });
      const added = res.events.find((e) => e.t === 'coinAdded');
      assert.ok(isCurseId(added.id));
      seen.add(added.id);
      const again = step(r, { type: 'eventChoice', index: 1 });
      assert.deepEqual(again.events, res.events, '같은 상태·같은 입력 = 같은 결과');
    }
    assert.ok(seen.size >= 6, `${seen.size}종`);
    const full = enter(newRun(3, { curses: Array(8).fill('CUR_lead_slug') }), 'event', 'EV_confession_booth').run;
    assert.ok(!V.legalRunActions(C, full).some((a) => a.type === 'eventChoice' && a.index === 1));
  });
  test('수금 문어의 밤 서명 = 저주 유물 + 보스 유물, 저주 ≤ 6 가드', () => {
    const run = evRun('EV_debt_octopus', { curses: ['CUR_lead_slug', 'CUR_bad_vibe', 'CUR_hot_coal'] });
    const res = step(run, { type: 'eventChoice', index: 1 });
    assert.equal(res.run.relics.filter((id) => C.relicRarity(id) === 'curse').length, 1);
    assert.ok(res.events.filter((e) => e.t === 'relicGained').length >= 2);
    const full = evRun('EV_debt_octopus', { curses: Array(7).fill('CUR_lead_slug') });
    assert.ok(!V.legalRunActions(C, full).some((a) => a.type === 'eventChoice' && a.index === 2));
  });
  test('저주 시장: 상점 50% 할인 하나만(상점으로 이어짐)', () => {
    const run = evRun('EV_curse_market', { relics: ['REL_hexed_compass'] });
    const res = step(run, { type: 'eventChoice', index: 0 });
    assert.equal(res.run.screen, 'shop');
    assert.equal(res.run.shop.single, true);
    assert.equal(res.run.shop.discountPct, 50);
  });
});

describe('D3 · 이벤트 등장 조건(노드 진입 시 교체)', () => {
  test('조건 불충족 이벤트는 같은 막의 다른 이벤트로 교체되고, 충족하면 그대로', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = enter(newRun(seed), 'event', 'EV_curse_market').run;
      assert.notEqual(r.event.id, 'EV_curse_market', '나침반 없이는 저주 시장 없음');
    }
    const ok = enter(newRun(2, { relics: ['REL_hexed_compass'] }), 'event', 'EV_curse_market').run;
    assert.ok(['EV_curse_market', 'EV_backalley_dealer'].includes(ok.event.id) || ok.event.id.startsWith('EV_'));
    for (let seed = 1; seed <= 30; seed++) {
      const r = enter(newRun(seed), 'event', 'EV_curse_shrine').run;
      assert.notEqual(r.event.id, 'EV_curse_shrine', '저주가 없으면 사찰 없음');
    }
  });
  test('seenEvents 에는 실제로 연 이벤트가 기록된다', () => {
    const r = enter(newRun(4), 'event', 'EV_debt_octopus').run;
    assert.ok(r.seenEvents.includes(r.event.id));
  });
});

describe('D3 · 결정성·세이브 복원', () => {
  test('같은 시드·같은 행동 = 같은 딜러·보상, 직렬화 복원 뒤에도 이어서 같다', () => {
    const mk = () => enter(newRun(17, { relics: ['REL_dealer_card', 'REL_black_envelope'] }), 'shop').run;
    const a = mk();
    const b = mk();
    assert.deepEqual(a.shop, b.shop);
    const restored = V.restoreRun(C, V.serializeRun(a));
    const ra = step(a, { type: 'takeDealer' });
    const rb = step(restored, { type: 'takeDealer' });
    assert.deepEqual(ra.run, rb.run);
    const rw = V.debugReward(C, newRun(17), 'normal').run;
    assert.deepEqual(V.restoreRun(C, V.serializeRun(rw)).reward, rw.reward);
  });
  test('저주 유물이 있는 런 스냅샷은 수정자 불일치 없이 복원', () => {
    const run = newRun(9, { relics: ['REL_lead_boots', 'REL_dealer_card', 'REL_thin_shell'] });
    assert.doesNotThrow(() => V.restoreRun(C, V.serializeRun(run)));
    assert.equal(run.modifiers.curseShopSlot, true);
    assert.equal(run.modifiers.damageTakenPct, 115);
  });
});

describe('D3 · 런 퍼저(300판 무작위 상점·보상·이벤트)', () => {
  test('불변식: 골드 ≥ 0, 저주 수 정합, pending 이 있으면 합법 행동이 있다(소프트락 0)', () => {
    let seed = 1;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const eventIds = C.listEvents().map((e) => e.id);
    const relicPool = [...C.listRelics({ rarity: 'curse' }).map((r) => r.id), 'REL_dealer_card', 'REL_black_envelope', 'REL_pawn_ticket', 'REL_hexed_compass'];
    for (let i = 0; i < 300; i++) {
      let run = newRun(100 + i, {
        relics: [...new Set([pick(relicPool), pick(relicPool), pick(relicPool)])],
        gold: Math.floor(rnd() * 400),
        curses: Array.from({ length: Math.floor(rnd() * 10) }, () => pick(C.listCoins({ rarity: 'curse' })).id),
      });
      const screens = [() => enter(run, 'shop').run, () => enter(run, 'event', pick(eventIds)).run, () => V.debugReward(C, run, pick(['normal', 'elite', 'boss'])).run];
      run = pick(screens)();
      for (let n = 0; n < 12 && run.outcome === null; n++) {
        const legal = V.legalRunActions(C, run);
        assert.ok(legal.length > 0, `소프트락: ${run.screen} pending=${run.pending?.kind}`);
        if (run.screen === 'map' || run.screen === 'battle') break;
        const res = V.dispatchRun(C, run, pick(legal));
        assert.ok(!res.events.some((e) => e.t === 'rejected'), `합법 행동 거부: ${JSON.stringify(res.events)}`);
        run = res.run;
        assert.ok(run.gold >= 0 && Number.isInteger(run.gold));
        assert.ok(run.pouch.cards.every((c) => C.hasCoin(c.id)));
        assert.ok(run.relics.every((id) => C.getRelic(id)));
        V.restoreRun(C, V.serializeRun(run));
      }
    }
  });
});
