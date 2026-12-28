// FX29b: 전투 밖 화면 UX — 지도 경로 미리보기·이벤트 이름 비노출, 휴식 만체력, 상점 교체 구매, 건너뛰기 보상 분리, 종족 패시브 수치.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../src/shared/v2/index.js';
import { contentV2 } from '../helpers/c1_v2.js';
import { routeToBoss, previewRoute, nodeLines, restHealState } from '../../src/client/runscreens/model.js';
import { skipRewardLine } from '../../src/client/scenes/reward.js';
import { speciesPassives, BUST_COMMON } from '../../src/client/species_passives.js';

const C = contentV2();
const newRun = (seed = 7, species = 'SP_glim') => V.createRun(C, { seed, speciesId: species, dose: 0 }).run;

/** 상점을 연 v2 런(시작 노드에 상점을 끼워 넣는다). */
function shopRun(seed = 7) {
  const run = newRun(seed);
  const n = run.map.nodes.find((x) => x.type === 'shop');
  run.map.start.push(n.id);
  const r = V.dispatchRun(C, run, { type: 'selectNode', node: n.id });
  assert.equal(r.run.screen, 'shop');
  return r.run;
}

describe('지도: 경로 미리보기(FX29b-1)', () => {
  const map = newRun().map;
  test('routeToBoss: 어느 노드에서든 보스까지 닿고, 간선 끝은 모두 경로 노드다', () => {
    for (const n of map.nodes) {
      const rt = routeToBoss(map, n.id);
      assert.ok(rt.nodes.has(n.id) && rt.nodes.has('boss'), n.id);
      for (const e of rt.edges) { const [a, b] = e.split('>'); assert.ok(rt.nodes.has(a) && rt.nodes.has(b)); }
    }
    assert.deepEqual([...routeToBoss(map, 'boss').nodes], ['boss']);
  });
  test('previewRoute: 지금 자리 → 가리킨 노드 → 보스. 출발 전엔 start 간선이 들어가고, 이미 지난 층이면 보스 쪽만', () => {
    const far = map.nodes.find((n) => n.row === 5);
    const pr = previewRoute(map, null, far.id);
    assert.ok(pr.nodes.has(far.id) && pr.nodes.has('boss'));
    assert.ok([...pr.edges].some((e) => e.startsWith('start>')), '출발 간선');
    assert.ok([...pr.nodes].some((id) => map.start.includes(id)), '시작 노드가 경로에 있다');
    // 가리킨 노드에 닿을 수 없는 시작 노드는 경로 밖
    const dead = map.start.filter((s) => !routeToBoss(map, s).nodes.has(far.id));
    for (const d of dead) assert.ok(!pr.nodes.has(d));
    // 지금 자리가 row 6 이면 row 5 노드는 지난 층: 보스 쪽 경로만
    const at6 = map.nodes.find((n) => n.row === 6);
    const back = previewRoute(map, at6.id, far.id);
    assert.deepEqual([...back.nodes].sort(), [...routeToBoss(map, far.id).nodes].sort());
  });
  test('이벤트 노드는 이름을 말하지 않는다: nodeLines 어디에도 이벤트 이름이 없다(전 시드·전 이벤트 노드)', () => {
    const names = C.listEvents ? C.listEvents({}).map((e) => e.name) : [];
    assert.ok(names.length >= 30);
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const m = newRun(seed).map;
      for (const n of m.nodes.filter((x) => x.type === 'event')) {
        seen++;
        const text = nodeLines(C, n).join('\n');
        for (const name of names) assert.ok(!text.includes(name), `${seed}/${n.id}: ${name}`);
        assert.ok(!/이벤트:/.test(text));
      }
    }
    assert.ok(seen > 5, '이벤트 노드를 충분히 봤다');
  });
});

describe('휴식: 만체력(FX29b-2)', () => {
  test('체력이 가득이면 회복은 비활성·"체력이 가득해요", 강화를 권장한다', () => {
    const s = restHealState(0, 3);
    assert.equal(s.ok, false);
    assert.equal(s.line, '체력이 가득해요');
    assert.equal(s.recommendUpgrade, true);
  });
  test('다치면 회복 가능, 강화할 면까지 없으면 막다른 길이 되지 않게 회복(쉬기)은 열려 있다', () => {
    assert.deepEqual(restHealState(12, 3), { ok: true, line: '체력 +12', recommendUpgrade: false });
    assert.equal(restHealState(0, 0).ok, true);
  });
});

describe('상점: 가득 찬 소모품 칸(FX29b-3)', () => {
  const FULL = ['ITM_trip_candy', 'ITM_luck_drop', 'ITM_mirror_candy'];
  test('replaceSlot 없이는 여전히 itemSlotsFull, replaceSlot 이 있으면 그 칸만 바뀌고 값은 그대로 치른다(환불 없음)', () => {
    const run = shopRun();
    run.items = [...FULL];
    run.gold = 500;
    const idx = run.shop.items.findIndex((i) => !i.sold);
    const it = run.shop.items[idx];
    const rej = V.dispatchRun(C, run, { type: 'buyItem', index: idx });
    assert.deepEqual(rej.run.items, FULL);
    assert.equal(rej.run.gold, 500);
    const bad = V.dispatchRun(C, run, { type: 'buyItem', index: idx, replaceSlot: 9 });
    assert.deepEqual(bad.run.items, FULL);
    const ok = V.dispatchRun(C, run, { type: 'buyItem', index: idx, replaceSlot: 1 });
    assert.deepEqual(ok.run.items, [FULL[0], it.id, FULL[2]]);
    assert.equal(ok.run.gold, 500 - it.price);
    assert.equal(ok.run.shop.items[idx].sold, true);
    assert.ok(ok.events.some((e) => e.t === 'itemDiscarded' && e.slot === 1 && e.id === FULL[1]));
    assert.ok(ok.events.some((e) => e.t === 'itemGained' && e.slot === 1 && e.id === it.id));
    assert.ok(ok.events.some((e) => e.t === 'purchased' && e.kind === 'item'));
  });
  test('돈이 모자라면 교체해도 거부(아무것도 안 바뀐다)', () => {
    const run = shopRun();
    run.items = [...FULL];
    run.gold = 0;
    const idx = run.shop.items.findIndex((i) => !i.sold);
    const r = V.dispatchRun(C, run, { type: 'buyItem', index: idx, replaceSlot: 0 });
    assert.deepEqual(r.run.items, FULL);
    assert.equal(r.run.shop.items[idx].sold, false);
  });
  test('빈 칸이 있으면 replaceSlot 을 줘도 빈 칸에 들어간다(기존 소모품은 안 사라진다)', () => {
    const run = shopRun();
    run.items = ['ITM_trip_candy', null, null];
    run.gold = 500;
    const idx = run.shop.items.findIndex((i) => !i.sold);
    const r = V.dispatchRun(C, run, { type: 'buyItem', index: idx, replaceSlot: 0 });
    assert.equal(r.run.items[0], 'ITM_trip_candy');
    assert.equal(r.run.items[1], run.shop.items[idx].id);
  });
});

describe('보상: 건너뛰기 보상 분리 표시(FX29b-4)', () => {
  test('skipCoins 는 coinResult.gold·rewardSkipped.gold 에 건너뛴 금액만 기록하고 전투 보상 gold 는 건드리지 않는다', () => {
    const { run } = V.debugReward(C, newRun(), 'normal');
    const before = run.gold;
    const battleGold = run.reward.gold;
    const r = V.dispatchRun(C, run, { type: 'skipCoins' });
    const bonus = C.constants.SKIP_GOLD + run.modifiers.skipGoldBonus;
    assert.equal(r.run.reward.coinResult.gold, bonus);
    assert.equal(r.events.find((e) => e.t === 'rewardSkipped').gold, bonus);
    assert.equal(r.run.gold, before + bonus);
    assert.equal(r.run.reward.gold, battleGold, '전투 보상 합계에 섞이지 않는다');
    assert.equal(skipRewardLine(r.run.reward), `코인을 건너뛰고 +${bonus} 별빛 조각`);
  });
  test('코인을 골랐거나 옛 저장(금액 기록 없음)이면 건너뛰기 줄이 없다', () => {
    assert.equal(skipRewardLine({ coinResult: { result: 'picked', id: 'X' } }), null);
    assert.equal(skipRewardLine({ coinResult: { result: 'skipped' } }), null);
    assert.equal(skipRewardLine({}), null);
  });
});

describe('종족 선택: 패시브 수치(FX29b-6)', () => {
  const sp = (id) => C.listSpecies().find((s) => s.id === id);
  test('모든 종족의 modifiers·triggers 가 문구로 옮겨진다(옮기지 못한 키가 없다)', () => {
    for (const s of C.listSpecies()) {
      const pv = speciesPassives(s, C.constants);
      assert.ok(pv.facts.length > 0, `${s.id}: 문구로 옮겨진 패시브가 없다`);
      assert.equal(pv.hp, s.maxHp);
      assert.ok(!/undefined|NaN/.test(pv.short + pv.facts.map((f) => f.text).join()), s.id);
    }
  });
  test('수치가 데이터에서 나온다: 글림 앞면 확률, 무그 터짐 피해 0·안전 열기, 카라파스 방어 유지, 눌 앞면 −20%p', () => {
    const glim = sp('SP_glim');
    assert.ok(speciesPassives(glim, C.constants).short.includes(`+${glim.modifiers.headsBonus}%p`));
    const moog = speciesPassives(sp('SP_moog'), C.constants);
    assert.ok(moog.short.includes('터져도 피해 0') && moog.short.includes(`열기 ${sp('SP_moog').modifiers.safeHeat}칸`));
    assert.ok(speciesPassives(sp('SP_carapace'), C.constants).short.includes(`방어 ${sp('SP_carapace').modifiers.keepBlockPct}% 다음 턴 유지`));
    const nul = speciesPassives(sp('SP_null'), C.constants);
    assert.ok(nul.short.includes('앞면 확률 −20%p') && nul.short.includes('뒷면 토스 시 열기 −1'));
    assert.ok(speciesPassives(sp('SP_echo'), C.constants).facts.some((f) => f.text.includes('전투당 1회')));
  });
  test('터짐 뒤 턴 유지는 종족 특성이 아니라 공통 규칙이라고 못 박는다', () => {
    assert.match(BUST_COMMON, /모든 종족 공통/);
    assert.equal(speciesPassives(sp('SP_moog'), C.constants).common, BUST_COMMON);
  });
});
