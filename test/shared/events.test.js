// events.js — 이벤트 선택지·런 문맥 DSL(계약 §12, §11.9, §20 #27·#28, DATA_SCHEMA §8).
// 런 상태는 run.createRun 으로 만들고 계약 필드(screen·event·gold·hp·relics·pouch·items·rng)만 고친다.
// 확률 분기는 rngStateFor 로 rng.events 상태를 고정한다(success = pct < round(p×100)).
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureContent, loadRealContent, loadRealRaw, hasRealContent, makeRunOptions, rngStateFor, mulberryNext,
  assertNotMutated, assertJsonRoundTrip, assertRejected, assertDeterministic, eventsOf, firstEvent,
} from '../helpers/index.js';
import { eventView, runVar, chooseEventOption, applyRunEffects } from '../../src/shared/events.js';
import { createRun, gainRelic } from '../../src/shared/run.js';
import { addCoin, mergeCandidates, upgradableFaces } from '../../src/shared/pouch.js';

let F;
before(async () => {
  F = await fixtureContent();
});

const SRC = { source: { kind: 'event', id: 'EV_test' } };
const PENDING_KINDS = ['coinChoice', 'relicChoice', 'upgradeFace', 'removeCoin', 'merge', 'transform', 'swapFaces', 'itemReplace', 'loseRelic'];

function baseRun(content = F, opts = {}) {
  return structuredClone(createRun(content, makeRunOptions(opts)).run);
}
function withEvent(run, id) {
  const r = structuredClone(run);
  r.screen = 'event';
  r.event = { id, chosen: null, result: null, success: null, toss: null };
  return r;
}
const apply = (run, effects, content = F) => applyRunEffects(content, run, effects, SRC);
const st = (p) => rngStateFor([p]);
// 테스트 이름용 정적 목록(파일 JSON 만 읽는다 — src 비의존)
const REAL_EVENT_IDS = hasRealContent() ? loadRealRaw().events.events.map((e) => e.id) : [];

// =====================================================================================
describe('§12.1 eventView', () => {
  test('EV_street_flipper: gold 99 → 두 선택지 enabled, 첫 선택지 chance {p:50, tossFx:true}', () => {
    const run = withEvent(baseRun(), 'EV_street_flipper');
    const v = assertNotMutated(run, (r) => eventView(F, r, 'EV_street_flipper'));
    assert.equal(v.id, 'EV_street_flipper');
    assert.equal(v.art, 'event_street_flipper');
    assert.equal(v.choices.length, 2);
    assert.equal(v.choices[0].enabled, true);
    assert.deepEqual(v.choices[0].chance, { p: 50, tossFx: true });
    assert.equal(v.choices[1].enabled, true);
    assert.equal(v.choices[1].chance, null);
    assertJsonRoundTrip(v);
  });

  test('require gold ≥ 30: gold 29 → disabled, gold 30 → enabled(경계)', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    r.gold = 29;
    assert.equal(eventView(F, r, 'EV_street_flipper').choices[0].enabled, false);
    r.gold = 30;
    assert.equal(eventView(F, r, 'EV_street_flipper').choices[0].enabled, true);
  });

  test('알 수 없는 이벤트 ID → UNKNOWN_ID', () => {
    assert.throws(() => eventView(F, baseRun(), 'EV_nope'), { code: 'UNKNOWN_ID' });
  });
});

describe('§12.1 runVar', () => {
  test('gold, hp, maxHp, pouchSize, act, dose, relicCount', () => {
    const r = baseRun();
    assert.equal(runVar(r, 'gold'), 99);
    assert.equal(runVar(r, 'hp'), 70);
    assert.equal(runVar(r, 'maxHp'), 70);
    assert.equal(runVar(r, 'pouchSize'), 10);
    assert.equal(runVar(r, 'act'), 1);
    assert.equal(runVar(r, 'dose'), 0);
    assert.equal(runVar(r, 'relicCount'), 1);
  });

  test('pairs = mergeCandidates 수(jab·shell·star_chart → 3), curses = 저주 코인 수', () => {
    const r = baseRun();
    assert.equal(runVar(r, 'pairs'), mergeCandidates(F, r.pouch).length);
    assert.equal(runVar(r, 'pairs'), 3);
    assert.equal(runVar(r, 'curses'), 0);
    r.pouch = addCoin(F, r.pouch, 'CUR_lead_slug').pouch;
    assert.equal(runVar(r, 'curses'), 1);
  });

  test('hasFlag:<f>, hasRelic:<id> 는 1/0, 모르는 이름은 0', () => {
    const r = baseRun();
    assert.equal(runVar(r, 'hasFlag:boss_revealed'), 0);
    r.flags = ['boss_revealed'];
    assert.equal(runVar(r, 'hasFlag:boss_revealed'), 1);
    assert.equal(runVar(r, 'hasRelic:REL_lucky_antenna'), 1);
    assert.equal(runVar(r, 'hasRelic:REL_insurance'), 0);
    assert.equal(runVar(r, 'whatever'), 0);
  });
});

describe('§12.1 chooseEventOption — 조건·확률 선택지의 토스 데이터(§20 #27)', () => {
  test('require 거짓 → throw 없이 같은 참조 + rejected(requireFailed)', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    r.gold = 10;
    assertRejected(chooseEventOption(F, r, 0), r, 'requireFailed');
  });

  test('확률 성공: pct 49 < 50 → gold 99−30+90 = 159, toss {p:50, r:49, face:H}, success true', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    r.rng.events = st(49);
    const res = assertNotMutated(r, (x) => chooseEventOption(F, x, 0));
    assert.equal(res.run.gold, 159);
    assert.deepEqual(res.run.event.toss, { p: 50, r: 49, face: 'H' });
    assert.equal(res.run.event.success, true);
    assert.equal(res.run.event.chosen, 0);
    assert.equal(typeof res.run.event.result, 'string');
    assert.equal(res.run.rng.events, mulberryNext(r.rng.events).state, 'rng.events 1회 소비');
    assertJsonRoundTrip(res.run);
  });

  test('확률 실패: pct 50 (50 < 50 거짓) → gold 69, toss face T, success false', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    r.rng.events = st(50);
    const res = chooseEventOption(F, r, 0);
    assert.equal(res.run.gold, 69);
    assert.deepEqual(res.run.event.toss, { p: 50, r: 50, face: 'T' });
    assert.equal(res.run.event.success, false);
  });

  test('tossFx 없는 확률 → event.toss null(분기는 그대로)', async () => {
    const C2 = await fixtureContent((raw) => {
      delete raw.events.events[0].choices[0].chance.tossFx;
    });
    const r = withEvent(baseRun(C2), 'EV_street_flipper');
    r.rng.events = st(10);
    const res = chooseEventOption(C2, r, 0);
    assert.equal(res.run.event.toss, null);
    assert.equal(res.run.gold, 159);
  });

  test('확률 없는 선택지 → rng.events 미소비, toss null', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    const res = chooseEventOption(F, r, 1);
    assert.equal(res.run.rng.events, r.rng.events);
    assert.equal(res.run.event.toss, null);
    assert.equal(res.run.event.chosen, 1);
    assert.equal(res.run.gold, 99);
  });

  test('결정론: 같은 런·같은 선택 → 같은 결과', () => {
    const r = withEvent(baseRun(), 'EV_street_flipper');
    assertDeterministic(() => chooseEventOption(F, r, 0));
  });
});

describe('§12.2 런 문맥 op — 골드·체력', () => {
  test('gold{n}: gold = max(0, gold+n), gold 이벤트', () => {
    const res = assertNotMutated(baseRun(), (r) => apply(r, [{ op: 'gold', n: -500 }]));
    assert.equal(res.run.gold, 0);
    assert.ok(firstEvent(res.events, 'gold'));
    assertJsonRoundTrip(res.run);
  });

  test('heal{n}: maxHp 상한', () => {
    const r = baseRun();
    r.hp = 50;
    assert.equal(apply(r, [{ op: 'heal', n: 999 }]).run.hp, 70);
  });

  test('loseHp 로 0 → outcome defeat, screen over, 이후 효과 중단', () => {
    const res = apply(baseRun(), [{ op: 'loseHp', n: 100 }, { op: 'gold', n: 50 }]);
    assert.equal(res.run.hp, 0);
    assert.equal(res.run.outcome, 'defeat');
    assert.equal(res.run.screen, 'over');
    assert.equal(res.run.gold, 99);
  });

  test('maxHp +5 → hp 도 +5; maxHp −100 → maxHp 1, hp 1', () => {
    const r = baseRun();
    r.hp = 60;
    const up = apply(r, [{ op: 'maxHp', n: 5 }]).run;
    assert.equal(up.maxHp, 75);
    assert.equal(up.hp, 65);
    const down = apply(r, [{ op: 'maxHp', n: -100 }]).run;
    assert.equal(down.maxHp, 1);
    assert.equal(down.hp, 1);
  });

  test('maxHp −5 → hp = min(hp, maxHp)', () => {
    const r = baseRun();
    r.hp = 40;
    const out = apply(r, [{ op: 'maxHp', n: -5 }]).run;
    assert.equal(out.maxHp, 65);
    assert.equal(out.hp, 40);
  });
});

describe('§12.2 런 문맥 op — 주머니', () => {
  test('addCoin{n:2, up} → 주머니 끝에 k11·k12 영구 추가', () => {
    const res = apply(baseRun(), [{ op: 'addCoin', coin: 'UNC_mirror', to: 'pouch', n: 2, temp: false, up: { H: 1 } }]);
    const cards = res.run.pouch.cards;
    assert.equal(cards.length, 12);
    assert.deepEqual(cards.slice(10).map((c) => [c.inst, c.id, c.up.H]), [['k11', 'UNC_mirror', 1], ['k12', 'UNC_mirror', 1]]);
    assert.equal(res.run.pouch.nextInst, 13);
    assert.equal(eventsOf(res.events, 'coinAdded').length, 2);
  });

  test('addCoin randomPool → 보상 풀 코인 1장, rng.events 소비', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'addCoin', coin: 'randomPool', to: 'pouch' }]);
    const added = res.run.pouch.cards[10].id;
    const pool = F.rewardCoinPool({ speciesId: 'SP_glim' });
    assert.ok([...pool.common, ...pool.uncommon, ...pool.rare].includes(added));
    assert.notEqual(res.run.rng.events, r.rng.events);
  });

  test('upgradeFace{scope:choose, face:H} → pending upgradeFace, 후보 = H 면만', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'upgradeFace', scope: 'choose', face: 'H' }]);
    assert.equal(res.pending.kind, 'upgradeFace');
    const expected = upgradableFaces(F, r.pouch).filter((o) => o.face === 'H');
    assert.deepEqual(res.pending.options, expected);
    assertJsonRoundTrip(res.run);
  });

  test('upgradeFace{scope:random} → 한 면 즉시 강화, rng.events 소비', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'upgradeFace', scope: 'random', face: 'any' }]);
    assert.equal(res.pending, null);
    const ups = res.run.pouch.cards.reduce((s, c) => s + c.up.H + c.up.T, 0);
    assert.equal(ups, 1);
    assert.notEqual(res.run.rng.events, r.rng.events);
    assert.ok(firstEvent(res.events, 'coinUpgraded'));
  });

  test('removeCoin{scope:choose} → pending removeCoin(모든 inst, remaining 1), 남은 효과는 보류', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'removeCoin', scope: 'choose', n: 1 }, { op: 'gold', n: 40 }]);
    assert.equal(res.pending.kind, 'removeCoin');
    assert.deepEqual(res.pending.options, r.pouch.cards.map((c) => c.inst));
    assert.equal(res.pending.remaining, 1);
    assert.equal(res.run.gold, 99, 'pending 뒤 효과는 해소 후 실행');
  });

  test('removeCoin{scope:allCurses} → 저주 전부 즉시 제거', () => {
    const r = baseRun();
    r.pouch = addCoin(F, r.pouch, 'CUR_lead_slug').pouch;
    r.pouch = addCoin(F, r.pouch, 'CUR_lead_slug').pouch;
    const res = apply(r, [{ op: 'removeCoin', scope: 'allCurses' }]);
    assert.equal(res.pending, null);
    assert.equal(res.run.pouch.cards.length, 10);
    assert.equal(res.run.pouch.cards.some((c) => c.id === 'CUR_lead_slug'), false);
  });

  test('mergeCoin → pending merge(후보 = mergeCandidates); 후보 없으면 건너뜀', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'mergeCoin' }]);
    assert.equal(res.pending.kind, 'merge');
    assert.deepEqual(res.pending.options, mergeCandidates(F, r.pouch));
    const lone = baseRun();
    lone.pouch = { cards: [{ inst: 'k1', id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false }], nextInst: 11 };
    const res2 = apply(lone, [{ op: 'mergeCoin' }, { op: 'gold', n: 1 }]);
    assert.equal(res2.pending, null);
    assert.equal(res2.run.gold, 100);
  });

  test('transformCoin{scope:random} → 코인 1장 id 교체(inst 유지), rng.events 소비', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'transformCoin', scope: 'random' }]);
    const changed = res.run.pouch.cards.filter((c, i) => c.id !== r.pouch.cards[i].id);
    assert.equal(changed.length, 1);
    assert.deepEqual(res.run.pouch.cards.map((c) => c.inst), r.pouch.cards.map((c) => c.inst));
    assert.notEqual(res.run.rng.events, r.rng.events);
  });

  test('swapFaces{scope:choose} → pending swapFaces', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'swapFaces', scope: 'choose' }]);
    assert.equal(res.pending.kind, 'swapFaces');
    assert.deepEqual(res.pending.options, r.pouch.cards.map((c) => c.inst));
  });
});

describe('§12.2 런 문맥 op — 유물·소모품·코인 선택', () => {
  test('relic{id} → 보유 목록 끝에 추가, relicGained', () => {
    const res = apply(baseRun(), [{ op: 'relic', kind: 'any', id: 'REL_mojo_jar' }]);
    assert.deepEqual(res.run.relics, ['REL_lucky_antenna', 'REL_mojo_jar']);
    assert.equal(res.run.modifiers.mojoPerTurn, 1);
    assert.equal(firstEvent(res.events, 'relicGained').id, 'REL_mojo_jar');
  });

  test('relic{kind:common} → 보유하지 않은 common 유물, rng.rewards 소비', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'relic', kind: 'common' }]);
    const gained = res.run.relics.at(-1);
    assert.ok(['REL_insurance', 'REL_mojo_jar'].includes(gained));
    assert.notEqual(res.run.rng.rewards, r.rng.rewards);
  });

  test('relic{kind:common} 후보 없음 → 골드 +50', () => {
    let r = baseRun();
    r = gainRelic(F, r, 'REL_insurance').run;
    r = gainRelic(F, r, 'REL_mojo_jar').run;
    const res = apply(r, [{ op: 'relic', kind: 'common' }]);
    assert.equal(res.run.relics.length, 3);
    assert.equal(res.run.gold, r.gold + 50);
  });

  test('item{id} → 첫 빈 슬롯; 슬롯 가득이면 pending itemReplace', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'item', id: 'ITM_trip_candy' }]);
    assert.deepEqual(res.run.items, ['ITM_trip_candy', null, null]);
    const full = baseRun();
    full.items = ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy'];
    const res2 = apply(full, [{ op: 'item', id: 'ITM_mirror_candy' }]);
    assert.equal(res2.pending.kind, 'itemReplace');
    assert.equal(res2.pending.item, 'ITM_mirror_candy');
  });

  test('coinChoice{rarity:rare, count:1} → pending coinChoice ["RAR_third_eye"](잠긴 golden_edge 제외), skippable', () => {
    const res = apply(baseRun(), [{ op: 'coinChoice', count: 1, rarity: 'rare' }]);
    assert.equal(res.pending.kind, 'coinChoice');
    assert.deepEqual(res.pending.coins, ['RAR_third_eye']);
    assert.equal(res.pending.skippable, true);
  });

  test('loseRelic{scope:random, gold} → starter 아닌 유물 제거, 골드 가산', () => {
    const r = gainRelic(F, baseRun(), 'REL_mojo_jar').run;
    const res = apply(r, [{ op: 'loseRelic', scope: 'random', gold: 120 }]);
    assert.deepEqual(res.run.relics, ['REL_lucky_antenna']);
    assert.equal(res.run.gold, r.gold + 120);
    assert.equal(res.run.modifiers.mojoPerTurn, 0, '수정자 재계산');
    assert.equal(firstEvent(res.events, 'relicLost').id, 'REL_mojo_jar');
  });
});

describe('§12.2 런 문맥 op — 전투·상점·플래그·수정자·다음 전투', () => {
  test('combat → 전투 요청 반환, 이후 효과 버림', () => {
    const res = apply(baseRun(), [
      { op: 'combat', encounter: ['EN_slime_slot'], rewards: { gold: 30 }, playerStatus: { dazed: 2 } },
      { op: 'gold', n: 50 },
    ]);
    assert.deepEqual(res.combat.encounter, ['EN_slime_slot']);
    assert.deepEqual(res.combat.rewards, { gold: 30 });
    assert.deepEqual(res.combat.playerStatus, { dazed: 2 });
    assert.equal(res.run.gold, 99);
  });

  test('shop → 특수 상점 요청, 이후 효과 버림', () => {
    const res = apply(baseRun(), [{ op: 'shop', discountPct: 50, single: true }, { op: 'gold', n: 5 }]);
    assert.ok(res.shop);
    assert.equal(res.run.gold, 99);
  });

  test('setFlag 두 번 → flags 에 한 번만, flagSet', () => {
    const res = apply(baseRun(), [{ op: 'setFlag', flag: 'boss_revealed' }, { op: 'setFlag', flag: 'boss_revealed' }]);
    assert.deepEqual(res.run.flags, ['boss_revealed']);
    assert.ok(firstEvent(res.events, 'flagSet'));
  });

  test('modifier{key,n} → runMods 누적, 수정자 재계산(luckBase 10+5)', () => {
    const res = apply(baseRun(), [{ op: 'modifier', key: 'luckBase', n: 5 }]);
    assert.deepEqual(res.run.runMods, [{ key: 'luckBase', n: 5 }]);
    assert.equal(res.run.modifiers.luckBase, 15);
    assert.deepEqual(firstEvent(res.events, 'modifierAdded'), { t: 'modifierAdded', key: 'luckBase', n: 5 });
  });

  test('foresee{n} / nextCombat{status,n} → nextCombat 누적', () => {
    const res = apply(baseRun(), [
      { op: 'foresee', n: 2 }, { op: 'nextCombat', status: 'blessed', n: 3 }, { op: 'nextCombat', status: 'blessed', n: 1 },
    ]);
    assert.equal(res.run.nextCombat.foresight, 2);
    assert.equal(res.run.nextCombat.playerStatus.blessed, 4);
  });

  test('전투 op(draw) → 무시 + ignored{op}', () => {
    const r = baseRun();
    const res = apply(r, [{ op: 'draw', n: 1 }]);
    assert.deepEqual(firstEvent(res.events, 'ignored'), { t: 'ignored', op: 'draw' });
    assert.deepEqual(res.run, r);
  });

  test('if 는 runVar 로 평가, repeat 는 펼침', () => {
    const eff = [{ op: 'if', cond: { var: 'gold', op: '>=', value: 50 }, then: [{ op: 'gold', n: 1 }], else: [{ op: 'gold', n: 2 }] }];
    assert.equal(apply(baseRun(), eff).run.gold, 100);
    const poor = baseRun();
    poor.gold = 10;
    assert.equal(apply(poor, eff).run.gold, 12);
    assert.equal(apply(baseRun(), [{ op: 'repeat', n: 3, effects: [{ op: 'gold', n: 1 }] }]).run.gold, 102);
  });
});

// =====================================================================================
describe('실제 data/events.json 25개 — 모든 선택지·분기 적용 가능', { skip: !hasRealContent() }, () => {
  let R;
  let prepared;
  before(async () => {
    R = await loadRealContent();
    // 모든 require 를 만족하는 런: 골드 999, 저주 1장, 비 starter 유물 1개(관련 require 와 무관한 것)
    let run = baseRun(R, { speciesId: 'SP_glim' });
    run.gold = 999;
    run.pouch = addCoin(R, run.pouch, 'CUR_bad_vibe').pouch;
    const reqRelics = new Set(['REL_crystal_ball', 'REL_moth_wings', 'REL_lucky_sevens', 'REL_monks_calm', 'REL_cracked_mirror', 'REL_dealers_eye']);
    const extra = R.listRelics({ kind: 'common' }).find((x) => !reqRelics.has(x.id));
    run = gainRelic(R, run, extra.id).run;
    prepared = run;
  });

  test('이벤트 수 25, 전부 eventView 가능', () => {
    const list = R.listEvents();
    assert.equal(list.length, 25);
    for (const ev of list) {
      const v = eventView(R, withEvent(prepared, ev.id), ev.id);
      assert.equal(v.choices.length, ev.choices.length, ev.id);
    }
  });

  for (const id of REAL_EVENT_IDS) {
    test(`${id}: 모든 선택지 × (성공·실패) 적용 — 무시된 op 없음, 상태 유효`, () => {
      const ev = R.getEvent(id);
      ev.choices.forEach((ch, index) => {
        const branches = ch.chance ? [0, 99] : [null];
        for (const pct of branches) {
          const label = `${id}[${index}]${pct === null ? '' : pct === 0 ? ' 성공' : ' 실패'}`;
          const run = withEvent(prepared, id);
          if (pct !== null) run.rng.events = st(pct);
          assert.equal(eventView(R, run, id).choices[index].enabled, true, `${label}: require 불충족`);
          const res = assertNotMutated(run, (r) => chooseEventOption(R, r, index), label);
          assert.notEqual(res.events[0]?.t, 'rejected', `${label}: 거부됨`);
          assert.equal(eventsOf(res.events, 'ignored').length, 0, `${label}: 처리되지 않은 op`);
          const out = res.run;
          assertJsonRoundTrip(out, label);
          assert.ok(Number.isInteger(out.gold) && out.gold >= 0, `${label}: gold ${out.gold}`);
          assert.ok(out.hp >= 0 && out.hp <= out.maxHp && out.maxHp >= 1, `${label}: hp ${out.hp}/${out.maxHp}`);
          assert.equal(out.event.chosen, index, label);
          if (res.pending) assert.ok(PENDING_KINDS.includes(res.pending.kind), `${label}: pending ${res.pending.kind}`);
          if (res.combat) for (const e of res.combat.encounter) assert.ok(R.hasEnemy(e), `${label}: 적 ${e}`);
          if (ch.chance) {
            const p = Math.round(ch.chance.p * 100);
            assert.equal(out.event.success, pct === 0, label);
            if (ch.chance.tossFx) assert.deepEqual(out.event.toss, { p, r: pct, face: pct === 0 ? 'H' : 'T' }, label);
          }
        }
      });
    });
  }
});
