// run.js — 런 상태 머신(계약서 §11, RULES §13.2~§13.5, GDD §6, 계약 §20 #21·#29~#33).
// 전투 자체는 battle 테스트 담당이므로 여기서는 legalRunActions 가 내놓은 전투 행동으로 단순 정책(트립 3 미만이면
// 콜 없이 토스, 아니면 정산)을 돌려 전투를 끝낸다(계약 §19 에 자동 전투 헬퍼가 없음).
// 정확한 난수 결과는 런 스트림 상태에서 헬퍼 mulberryNext(정본 mulberry32)로 계약의 소비 순서를 손 재현한 것만 단언한다.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureContent, FIXTURE_IDS, makeRunOptions, mulberryNext, assertNotMutated, assertJsonRoundTrip,
  assertRejected, assertDeterministic, eventsOf, firstEvent, loadFixtureJson,
} from '../helpers/index.js';
import {
  createRun, dispatchRun, legalRunActions, summarizeRun, doseEffects, gainRelic,
} from '../../src/shared/run.js';
import { generateMap } from '../../src/shared/runmap.js';
import { MODIFIER_DEFAULTS, RUN_SCREENS } from '../../src/shared/constants.js';

const VEC = loadFixtureJson('rng_vectors');
const S12345 = VEC.streams12345;

let plain; // 픽스처 그대로
let easy; // 적·보스 체력 1, 적 피해 1(전투를 빨리 끝내기 위해 — 코인·유물·풀은 픽스처와 같다)
let hard; // 적 체력 999, 적 피해 500(패배 경로)
let extra; // easy + 시험용 유물·이벤트

function tuneEnemies(raw, hp, dmg) {
  for (const e of [...raw.enemies.enemies, ...raw.bosses.bosses]) {
    e.hp = hp;
    for (const mv of Object.values(e.moves)) for (const ef of mv.effects) if (ef.op === 'damage') ef.n = dmg;
  }
}

function addRelic(raw, r) {
  raw.relics.relics.push({ kind: 'common', art: 'relic_insurance', text: '시험용', ...r });
}

before(async () => {
  plain = await fixtureContent();
  easy = await fixtureContent((raw) => tuneEnemies(raw, 1, 1));
  hard = await fixtureContent((raw) => tuneEnemies(raw, 999, 500));
  extra = await fixtureContent((raw) => {
    tuneEnemies(raw, 1, 1);
    addRelic(raw, { id: 'REL_piggy', name: '돼지', triggers: [{ on: 'pickup', effects: [{ op: 'gold', n: 25 }] }] });
    addRelic(raw, { id: 'REL_big_heart', name: '큰 심장', modifiers: { maxHp: 10 } });
    addRelic(raw, { id: 'REL_frail_heart', name: '약한 심장', modifiers: { maxHp: -30 } });
    addRelic(raw, { id: 'REL_satchel', name: '가방', modifiers: { itemSlots: 1 } });
    addRelic(raw, { id: 'REL_cramped', name: '좁은 가방', modifiers: { itemSlots: -1 } });
    addRelic(raw, { id: 'REL_cushion', name: '방석', triggers: [{ on: 'rest', effects: [{ op: 'heal', n: 5, target: 'player' }] }] });
    addRelic(raw, { id: 'REL_coupon', name: '쿠폰', triggers: [{ on: 'shop', effects: [{ op: 'gold', n: 10 }] }] });
    const base = raw.events.events[0];
    raw.events.events.push({
      ...structuredClone(base), id: 'EV_ambush',
      choices: [{ label: '싸운다', effects: [{ op: 'combat', encounter: ['EN_slime_slot'], rewards: { gold: 20 } }], resultText: '' }],
    });
    raw.events.events.push({
      ...structuredClone(base), id: 'EV_pop_up',
      choices: [{ label: '본다', effects: [{ op: 'shop', discountPct: 50, single: true }], resultText: '' }],
    });
  });
});

// ---------------------------------------------------------------- 헬퍼

const newRun = (c, o = {}) => createRun(c, makeRunOptions(o)).run;

function step(c, run, action) {
  const res = dispatchRun(c, run, action);
  const ev = res.events[0];
  if (ev && ev.t === 'rejected') assert.fail(`${JSON.stringify(action)} 거부: ${ev.reason} / ${ev.detail}`);
  return res;
}

function patch(run, fn) {
  const r = structuredClone(run);
  fn(r);
  return r;
}

const node = (run, id) => run.map.nodes.find((n) => n.id === id);

// r1c0 을 원하는 타입으로 바꾼 뒤 선택한다(계약 필드 직접 수정 — 계약 §19.1-3).
function enter(c, run, fields) {
  const r = patch(run, (x) => Object.assign(node(x, 'r1c0'), { encounter: null, event: null }, fields));
  return step(c, r, { type: 'selectNode', node: 'r1c0' });
}

// 마지막 일반 층의 노드에 서 있는 것으로 만든 뒤 보스를 선택한다.
function enterBoss(c, run) {
  const r = patch(run, (x) => {
    x.nodeId = x.map.nodes.find((n) => n.row === x.map.rows - 1).id;
  });
  return step(c, r, { type: 'selectNode', node: 'boss' });
}

function battlePolicy(run, legal) {
  const acts = legal.filter((a) => a.type === 'battle').map((a) => a.action);
  const choose = acts.find((a) => a.type === 'choose');
  if (choose) return choose;
  if (run.battle.player.trip < 3) {
    const t = acts.find((a) => a.type === 'toss' && !a.call);
    if (t) return t;
  }
  return acts.find((a) => a.type === 'cashout') ?? acts[0];
}

// 전투가 끝날 때까지 진행. 모든 전투 이벤트·런 이벤트와 마지막 행동 직전 런을 돌려준다.
function finishBattle(c, run, cap = 400) {
  let cur = run;
  let prev = run;
  const events = [];
  const battleEvents = [];
  for (let i = 0; i < cap && cur.screen === 'battle'; i++) {
    const action = battlePolicy(cur, legalRunActions(c, cur));
    assert.ok(action, '전투 행동이 없다');
    const res = step(c, cur, { type: 'battle', action });
    events.push(...res.events);
    battleEvents.push(...res.battleEvents);
    prev = cur;
    cur = res.run;
  }
  assert.notEqual(cur.screen, 'battle', `전투가 ${cap} 행동 안에 끝나지 않았다`);
  return { run: cur, prev, events, battleEvents };
}

function stepsFrom(state, n) {
  let s = state >>> 0;
  const v = [];
  for (let i = 0; i < n; i++) {
    const r = mulberryNext(s);
    v.push(r.value);
    s = r.state;
  }
  return { values: v, state: s };
}

// 계약 §11.2 불변식(위반 메시지 배열).
function runInvariants(run) {
  const errs = [];
  if (run.v !== 1) errs.push('v');
  if (typeof run.seed !== 'string') errs.push('seed 문자열 아님');
  if (!RUN_SCREENS.includes(run.screen)) errs.push(`screen ${run.screen}`);
  for (const k of ['battle', 'reward', 'shop', 'event', 'rest']) {
    if ((run[k] !== null) !== (run.screen === k)) errs.push(`${k} 와 screen(${run.screen}) 불일치`);
  }
  if ((run.outcome !== null) !== (run.screen === 'over')) errs.push('outcome 과 over 불일치');
  if (!Number.isInteger(run.gold) || run.gold < 0) errs.push(`gold ${run.gold}`);
  if (!Number.isInteger(run.hp) || run.hp < 0 || run.hp > run.maxHp) errs.push(`hp ${run.hp}/${run.maxHp}`);
  if (run.hp === 0 && run.outcome !== 'defeat') errs.push('hp 0 인데 defeat 아님');
  if (run.items.length !== 3 + run.modifiers.itemSlots) errs.push('items 길이');
  if (run.screen === 'battle' && run.pending !== null) errs.push('전투 중 pending');
  const insts = run.pouch.cards.map((c) => c.inst);
  if (new Set(insts).size !== insts.length) errs.push('주머니 inst 중복');
  for (const i of insts) {
    if (!/^k\d+$/.test(i)) errs.push(`주머니 inst ${i}`);
    else if (Number(i.slice(1)) >= run.pouch.nextInst) errs.push(`nextInst ${run.pouch.nextInst} ≤ ${i}`);
  }
  if (run.battle) {
    for (const s of ['toss', 'bust', 'combat']) if (run.rng[s] !== run.battle.rng[s]) errs.push(`rng.${s} 동기화`);
  }
  for (const id of run.visitedNodes) {
    const n = node(run, id);
    if (!n || n.visited !== true) errs.push(`방문 노드 ${id}`);
  }
  if (new Set(run.relics).size !== run.relics.length) errs.push('유물 중복');
  try {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(run)), run);
  } catch {
    errs.push('JSON 왕복 불일치');
  }
  return errs;
}

function autoAction(c, run) {
  const legal = legalRunActions(c, run);
  const by = (t) => legal.filter((a) => a.type === t);
  if (run.screen === 'battle') return { type: 'battle', action: battlePolicy(run, legal) };
  if (run.pending) return by('choose')[0];
  switch (run.screen) {
    case 'map':
      return by('selectNode')[0];
    case 'reward':
      return by('takeRelic')[0] ?? by('takeCoin')[0] ?? by('takeItem')[0] ?? by('proceed')[0];
    case 'rest':
      return by('restHeal')[0];
    case 'shop':
      return by('leaveShop')[0];
    case 'event':
      return run.event.result === null ? by('eventChoice').at(-1) : by('proceed')[0];
    default:
      return legal[0];
  }
}

// 런 끝까지 자동 진행. onStep(prev, action, res) 를 매 행동 후 호출.
function autoRun(c, run, { cap = 6000, onStep = null } = {}) {
  let cur = run;
  for (let i = 0; i < cap && cur.screen !== 'over'; i++) {
    const action = autoAction(c, cur);
    assert.ok(action, `화면 ${cur.screen} 에서 합법 행동이 없다`);
    const res = step(c, cur, action);
    if (onStep) onStep(cur, action, res);
    cur = res.run;
  }
  assert.equal(cur.screen, 'over', '런이 끝나지 않았다');
  return cur;
}

// ---------------------------------------------------------------- createRun(계약 §11.1)

test('계약 §11.1 createRun: 글림 도즈 0 의 초기 상태(체력 70, 골드 99, 시작 유물, 수정자, 아이템 3칸, 맵 화면)', () => {
  const { run, events } = createRun(plain, makeRunOptions());
  assert.ok(Array.isArray(events));
  assert.equal(run.v, 1);
  assert.equal(run.seed, '12345');
  assert.equal(run.speciesId, 'SP_glim');
  assert.equal(run.dose, 0);
  assert.equal(run.daily, null);
  assert.equal(run.act, 1);
  assert.equal(run.hp, 70);
  assert.equal(run.maxHp, 70);
  assert.equal(run.gold, 99);
  assert.deepEqual(run.relics, ['REL_lucky_antenna']);
  assert.deepEqual(run.relicUses, {});
  assert.deepEqual(run.items, [null, null, null]);
  assert.equal(run.modifiers.luckBase, 10);
  assert.equal(run.modifiers.calls, 1);
  assert.deepEqual(Object.keys(run.modifiers).sort(), Object.keys(MODIFIER_DEFAULTS).sort());
  assert.equal(run.screen, 'map');
  assert.equal(run.nodeId, null);
  assert.deepEqual(run.visitedNodes, []);
  for (const k of ['battle', 'reward', 'shop', 'rest', 'event', 'pending', 'outcome']) assert.equal(run[k], null, k);
  assert.deepEqual(run.runMods, []);
  assert.equal(run.removals, 0);
  assert.deepEqual(run.flags, []);
  assert.deepEqual(run.seenEvents, []);
  assert.deepEqual(run.seenElites, []);
  assert.deepEqual(run.unlocks, { coins: [], relics: [] });
  assert.deepEqual(run.nextCombat, { playerStatus: {}, foresight: 0 });
});

test('계약 §9·§11.1: 시작 주머니 = 종족 pouch 펼침 k1..k10, nextInst 11, 강화·합성 없음', () => {
  const run = newRun(plain);
  assert.deepEqual(run.pouch.cards.map((c) => c.id), FIXTURE_IDS.starterPouch);
  assert.deepEqual(run.pouch.cards.map((c) => c.inst), ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10']);
  assert.equal(run.pouch.nextInst, 11);
  for (const c of run.pouch.cards) {
    assert.deepEqual(c.up, { H: 0, T: 0 });
    assert.equal(c.merged, false);
  }
});

test('계약 §11.2: stats 는 계약 예시의 키 전부를 0 으로 가진다', () => {
  const run = newRun(plain);
  const keys = ['floors', 'kills', 'elites', 'bosses', 'actsCleared', 'tosses', 'heads', 'tails', 'edges', 'busts', 'maxStreak',
    'maxTrip', 'calls', 'callHits', 'maxCallStreak', 'maxLuck', 'minLuck', 'maxCashoutTrip', 'allHeads5', 'allTails5', 'merges',
    'oneTurnBoss', 'fullHpBoss', 'timeMs'];
  for (const k of keys) assert.equal(run.stats[k], 0, k);
});

test('계약 §11.1 / RULES §6.5: rng 7 스트림 — map 외 6개는 createStreams(12345) 그대로(시작 중 소비 없음)', () => {
  const run = newRun(plain);
  assert.deepEqual(Object.keys(run.rng).sort(), ['bust', 'combat', 'events', 'map', 'rewards', 'shop', 'toss']);
  for (const s of ['combat', 'toss', 'bust', 'rewards', 'shop', 'events']) assert.equal(run.rng[s], S12345[s], s);
  assert.notEqual(run.rng.map, S12345.map);
});

test('계약 §11.1: run.map = generateMap(act 1, rng.map) 이고 run.rng.map = 그 반환 rngState', () => {
  const run = newRun(plain);
  const g = generateMap(plain, { act: 1, rngState: S12345.map, extraElite: false, seenEvents: [], seenElites: [], flags: [] });
  assert.deepEqual(run.map, g.map);
  assert.equal(run.rng.map, g.rngState);
});

test('계약 §11.1: seed 정수 12345 와 문자열 "12345" 는 같은 런, seed 는 문자열로 저장', () => {
  const a = newRun(plain, { seed: 12345 });
  const b = newRun(plain, { seed: '12345' });
  assert.deepEqual(a, b);
  assert.equal(typeof a.seed, 'string');
});

test('계약 §0.4: createRun 결정론 — 같은 옵션 같은 런, 다른 시드는 다른 맵/스트림', () => {
  assertDeterministic(() => createRun(plain, makeRunOptions({ seed: 777 })), { runs: 3 });
  const a = newRun(plain, { seed: 1 });
  const b = newRun(plain, { seed: 2 });
  assert.notDeepEqual(a.rng, b.rng);
});

test('계약 §0.5: createRun 은 옵션 객체를 변경하지 않고 결과는 JSON 왕복 가능', () => {
  const opts = makeRunOptions({ unlocks: { coins: ['RAR_golden_edge'], relics: [] } });
  const { run } = assertNotMutated(opts, (o) => createRun(plain, o));
  assertJsonRoundTrip(run);
  assert.deepEqual(run.unlocks, { coins: ['RAR_golden_edge'], relics: [] });
  assert.deepEqual(runInvariants(run), []);
});

test('계약 §11.1: daily 날짜 문자열을 저장', () => {
  assert.equal(newRun(plain, { daily: '2026-12-26' }).daily, '2026-12-26');
});

test('계약 §11.1 오류: 없는 종족 → UNKNOWN_ID, 종족 누락 → UNKNOWN_ID', () => {
  assert.throws(() => createRun(plain, makeRunOptions({ speciesId: 'SP_nope' })), { code: 'UNKNOWN_ID' });
  assert.throws(() => createRun(plain, makeRunOptions({ speciesId: undefined })), { code: 'UNKNOWN_ID' });
});

test('계약 §11.1 오류: dose ∉ [0,10] 정수 → BAD_ARG', () => {
  for (const dose of [-1, 11, 1.5, '2']) {
    assert.throws(() => createRun(plain, makeRunOptions({ dose })), { code: 'BAD_ARG' }, String(dose));
  }
});

test('계약 §11.1: 종족 modifiers.maxHp·itemSlots 반영(hp = maxHp = 70+5, items 4칸)', async () => {
  const c = await fixtureContent((raw) => {
    raw.species.species[0].modifiers = { luckBase: 10, calls: 1, maxHp: 5, itemSlots: 1 };
  });
  const run = newRun(c);
  assert.equal(run.maxHp, 75);
  assert.equal(run.hp, 75);
  assert.deepEqual(run.items, [null, null, null, null]);
});

test('계약 §11.1: 시작 유물의 pickup 트리거가 createRun 중 실행된다(gold +1 → 100)', async () => {
  const c = await fixtureContent((raw) => {
    raw.relics.relics[0].triggers.push({ on: 'pickup', effects: [{ op: 'gold', n: 1 }] });
  });
  assert.equal(newRun(c).gold, 100);
});

// ---------------------------------------------------------------- 도즈(계약 §11.6, §20 #21, GDD §6.5)

test('계약 §11.6 doseEffects(0): 기본값', () => {
  const d = doseEffects(plain, 0);
  assert.equal(d.enemyHpPct, 100);
  assert.equal(d.bossHpPct, 100);
  assert.equal(d.bossDmgPct, 100);
  assert.equal(d.startGold, 99);
  assert.equal(d.extraElite, false);
  assert.equal(d.restHealPct, 30);
  assert.equal(d.edgeBase, 2);
  assert.deepEqual(d.startCurses, []);
  assert.equal(d.enemyStrength, 0);
  assert.equal(d.houseHp, null);
  assert.equal(d.sealRelic, false);
  assert.equal(d.modifiers.tripSafe ?? 0, 0);
});

test('계약 §11.6 doseEffects(10): 1~10 누적(수치=가장 높은 정의, 불리언 OR, 저주 목록, 수정자 합)', () => {
  const d = doseEffects(plain, 10);
  assert.equal(d.enemyHpPct, 110);
  assert.equal(d.bossHpPct, 120);
  assert.equal(d.bossDmgPct, 110);
  assert.equal(d.startGold, 60);
  assert.equal(d.extraElite, true);
  assert.equal(d.restHealPct, 20);
  assert.equal(d.edgeBase, 1);
  assert.deepEqual(d.startCurses, ['CUR_lead_slug']);
  assert.equal(d.enemyStrength, 1);
  assert.equal(d.houseHp, 400);
  assert.equal(d.sealRelic, true);
  assert.equal(d.modifiers.tripSafe, -1);
  assert.equal(d.modifiers.calls, -1);
  assertJsonRoundTrip(d);
});

test('계약 §11.6 doseEffects(4): 도즈 5 이상 항목은 아직 없음', () => {
  const d = doseEffects(plain, 4);
  assert.equal(d.enemyHpPct, 110);
  assert.equal(d.extraElite, true);
  assert.equal(d.startGold, 60);
  assert.equal(d.modifiers.tripSafe, -1);
  assert.equal(d.bossHpPct, 100);
  assert.equal(d.restHealPct, 30);
  assert.deepEqual(d.startCurses, []);
  assert.equal(d.houseHp, null);
});

test('계약 §20 #21: 같은 수치 필드를 여러 도즈가 정의하면 가장 높은 n 의 값(합·곱 아님)', async () => {
  const c = await fixtureContent((raw) => {
    raw.acts.doses[2].enemyHpPct = 130; // n=3 도 enemyHpPct 정의
    raw.acts.doses[3].modifiers = { tripSafe: -1, goldBonusPct: 5 };
    raw.acts.doses[4].modifiers = { goldBonusPct: 7 };
  });
  assert.equal(doseEffects(c, 2).enemyHpPct, 110);
  assert.equal(doseEffects(c, 3).enemyHpPct, 130);
  assert.equal(doseEffects(c, 10).enemyHpPct, 130);
  assert.equal(doseEffects(c, 5).modifiers.goldBonusPct, 12); // 수정자는 합
});

test('GDD §6.5 도즈 3: 시작 골드 60', () => {
  assert.equal(newRun(plain, { dose: 3 }).gold, 60);
});

test('GDD §6.5 도즈 8: 저주 CUR_lead_slug 1장으로 시작(k11), 콜 수정자 1−1=0', () => {
  const run = newRun(plain, { dose: 8 });
  assert.equal(run.pouch.cards.length, 11);
  assert.deepEqual(run.pouch.cards[10], { inst: 'k11', id: 'CUR_lead_slug', up: { H: 0, T: 0 }, merged: false });
  assert.equal(run.pouch.nextInst, 12);
  assert.equal(run.modifiers.calls, 0);
  assert.equal(run.modifiers.tripSafe, -1);
});

test('계약 §11.6: 도즈 7 edgeBase 1 → modifiers.edgeBonus = 1 − EDGE_BASE(2) = −1', () => {
  assert.equal(newRun(plain, { dose: 7 }).modifiers.edgeBonus, -1);
  assert.equal(newRun(plain, { dose: 6 }).modifiers.edgeBonus, 0);
});

test('계약 §11.1: 도즈 2 extraElite → 1막 맵 5층(k≥2)에 정예', () => {
  let saw = false;
  for (let s = 1; s <= 20; s++) {
    const run = newRun(plain, { seed: s, dose: 2 });
    const row5 = run.map.nodes.filter((n) => n.row === 5);
    if (row5.length >= 2) {
      saw = true;
      assert.equal(row5.filter((n) => n.type === 'elite').length, 1, `seed ${s}`);
    }
  }
  assert.ok(saw);
});

// ---------------------------------------------------------------- 노드 선택(계약 §11.3 selectNode)

test('계약 §11.3 selectNode: 시작 노드 → nodeId·visitedNodes·visited·floors, nodeEntered', () => {
  const run = newRun(easy);
  const target = run.map.start[1];
  const res = step(easy, run, { type: 'selectNode', node: target });
  assert.equal(res.run.nodeId, target);
  assert.deepEqual(res.run.visitedNodes, [target]);
  assert.equal(node(res.run, target).visited, true);
  assert.equal(res.run.stats.floors, 1);
  const ev = firstEvent(res.events, 'nodeEntered');
  assert.deepEqual({ node: ev.node, type: ev.type }, { node: target, type: node(run, target).type });
});

test('계약 §11.3 badNode: 도달 불가 노드(2층·보스·없는 ID)는 거부, detail null', () => {
  const run = newRun(easy);
  for (const id of ['boss', 'zz', run.map.nodes.find((n) => n.row === 2).id]) {
    const res = dispatchRun(easy, run, { type: 'selectNode', node: id });
    const ev = assertRejected(res, run, 'badNode');
    assert.equal(ev.detail, null);
    assert.deepEqual(res.battleEvents, []);
  }
});

test('계약 §11.3: 노드 선택 후 다음 선택지는 그 노드의 next 만', () => {
  const run = enter(easy, newRun(easy), { type: 'rest' }).run;
  const res = step(easy, run, { type: 'restHeal' });
  const sel = legalRunActions(easy, res.run).filter((a) => a.type === 'selectNode').map((a) => a.node);
  assert.deepEqual(sel.sort(), [...node(res.run, 'r1c0').next].sort());
  const notNext = res.run.map.nodes.find((n) => n.row === 2 && !node(res.run, 'r1c0').next.includes(n.id));
  if (notNext) assertRejected(dispatchRun(easy, res.run, { type: 'selectNode', node: notNext.id }), res.run, 'badNode');
  assertRejected(dispatchRun(easy, res.run, { type: 'selectNode', node: 'r1c1' }), res.run, 'badNode');
});

test('계약 §11.3 legalRunActions(map): selectNode 후보 = map.start', () => {
  const run = newRun(easy);
  const sel = legalRunActions(easy, run).filter((a) => a.type === 'selectNode').map((a) => a.node);
  assert.deepEqual(sel.sort(), [...run.map.start].sort());
});

test('계약 §11.3 wrongScreen: 맵에서 상점·휴식·보상·전투 행동 거부', () => {
  const run = newRun(easy);
  for (const a of [{ type: 'restHeal' }, { type: 'leaveShop' }, { type: 'takeCoin', index: 0 }, { type: 'proceed' },
    { type: 'battle', action: { type: 'cashout' } }, { type: 'eventChoice', index: 0 }]) {
    assertRejected(dispatchRun(easy, run, a), run, 'wrongScreen');
  }
});

test('계약 §11.3: 알 수 없는 행동 → unknownAction, 거부 이벤트 모양 {t,action,code,reason,detail}', () => {
  const run = newRun(easy);
  const res = dispatchRun(easy, run, { type: 'fly' });
  const ev = assertRejected(res, run, 'unknownAction');
  assert.equal(ev.action, 'fly');
  assert.ok('detail' in ev);
  assert.deepEqual(res.battleEvents, []);
});

test('계약 §0.5: dispatchRun 은 입력 런을 변경하지 않는다(selectNode)', () => {
  const run = newRun(easy);
  assertNotMutated(run, (r) => dispatchRun(easy, r, { type: 'selectNode', node: 'r1c0' }));
});

// ---------------------------------------------------------------- 전투 시작(계약 §11.4)

test('계약 §11.4: 전투 노드 → screen battle, battleStarted{kind normal, encounter}, battleEvents 첫 이벤트 battleStart', () => {
  const res = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] });
  assert.equal(res.run.screen, 'battle');
  assert.ok(res.run.battle);
  const bs = firstEvent(res.events, 'battleStarted');
  assert.equal(bs.kind, 'normal');
  assert.deepEqual(bs.encounter, ['EN_slime_slot']);
  assert.equal(res.battleEvents[0].t, 'battleStart');
  assert.deepEqual(runInvariants(res.run), []);
});

test('계약 §11.4: 전투에 런의 체력·유물·소모품·수정자·종족·플래그가 넘어간다', () => {
  const r0 = patch(newRun(plain), (r) => {
    r.hp = 33;
    r.items = ['ITM_trip_candy', null, null];
    r.flags = ['met_dealer'];
  });
  const b = enter(plain, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run.battle;
  assert.equal(b.player.hp, 33);
  assert.equal(b.player.maxHp, 70);
  assert.deepEqual(b.relics, ['REL_lucky_antenna']);
  assert.deepEqual(b.items, ['ITM_trip_candy', null, null]);
  assert.equal(b.speciesId, 'SP_glim');
  assert.equal(b.kind, 'normal');
  assert.equal(b.player.luckBase, 10);
  assert.equal(b.player.callsLeft, 2); // CALLS_PER_TURN 1 + 글림 calls 1
  assert.deepEqual(b.flags, ['met_dealer']);
  assert.equal(b.modifiers.luckBase, 10);
});

test('계약 §11.4: 전투 더미의 inst 집합 = 런 주머니 inst 집합', () => {
  const run = newRun(plain);
  const b = enter(plain, run, { type: 'combat', encounter: ['EN_slime_slot'] }).run.battle;
  const insts = ['hand', 'drawPile', 'discardPile', 'vanishPile', 'table'].flatMap((p) => b[p].map((c) => c.inst));
  assert.deepEqual(insts.sort(), run.pouch.cards.map((c) => c.inst).sort());
});

test('계약 §11.4·§20 #6: 전투 시작·행동마다 run.rng.{toss,bust,combat} = battle.rng, 다른 스트림은 불변', () => {
  let run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const other = { map: run.rng.map, rewards: run.rng.rewards, shop: run.rng.shop, events: run.rng.events };
  assert.notEqual(run.rng.combat, S12345.combat, '초기 셔플로 combat 소비');
  for (let i = 0; i < 6 && run.screen === 'battle'; i++) {
    for (const s of ['toss', 'bust', 'combat']) assert.equal(run.rng[s], run.battle.rng[s]);
    for (const [k, v] of Object.entries(other)) assert.equal(run.rng[k], v, k);
    run = step(easy, run, { type: 'battle', action: battlePolicy(run, legalRunActions(easy, run)) }).run;
  }
});

test('계약 §11.6: 도즈 0 전투 enemyScale = 기본값, 적 체력 원본', () => {
  const b = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] }).run.battle;
  assert.deepEqual(b.enemyScale, { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false });
  assert.equal(b.enemies[0].maxHp, 24);
});

test('GDD §6.5 도즈 1: 일반 적 체력 floor(24×110/100)=26, floor(16×110/100)=17', () => {
  const b = enter(plain, newRun(plain, { dose: 1 }), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] }).run.battle;
  assert.equal(b.enemies[0].maxHp, 26);
  assert.equal(b.enemies[1].maxHp, 17);
  assert.equal(b.enemies[0].hp, 26);
});

test('계약 §11.6 도즈 10: enemyScale 전부 전투로 전달, 하우스 체력 houseHp 400', () => {
  const res = enterBoss(plain, newRun(plain, { dose: 10 }));
  const b = res.run.battle;
  assert.deepEqual(b.enemyScale, { hpPct: 110, bossHpPct: 120, bossDmgPct: 110, strength: 1, houseHp: 400, sealRelic: true });
  assert.equal(b.kind, 'boss');
  assert.equal(b.enemies[0].id, 'BOSS_the_house');
  assert.equal(b.enemies[0].maxHp, 400);
});

test('GDD §6.5 도즈 5: 보스 체력 floor(320×120/100)=384', () => {
  const b = enterBoss(plain, newRun(plain, { dose: 5 })).run.battle;
  assert.equal(b.enemies[0].maxHp, 384);
});

test('GDD §6.5 도즈 9: 모든 적 전투 시작 힘 +1', () => {
  const b = enter(plain, newRun(plain, { dose: 9 }), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] }).run.battle;
  for (const e of b.enemies) assert.equal(e.statuses.strength, 1, e.instId);
});

test('GDD §6.5 도즈 4·8: 전투 tripSafe 4−1=3, 콜 1+(1−1)=1', () => {
  const b = enter(plain, newRun(plain, { dose: 8 }), { type: 'combat', encounter: ['EN_slime_slot'] }).run.battle;
  assert.equal(b.player.tripSafe, 3);
  assert.equal(b.player.callsLeft, 1);
});

test('계약 §11.4: 정예 노드 → battle.kind elite, 보스 노드 → kind boss', () => {
  assert.equal(enter(plain, newRun(plain), { type: 'elite', encounter: ['EL_moon_rabbit'] }).run.battle.kind, 'elite');
  const res = enterBoss(plain, newRun(plain));
  assert.equal(res.run.battle.kind, 'boss');
  assert.equal(firstEvent(res.events, 'battleStarted').kind, 'boss');
});

test('계약 §11.4: nextCombat 의 playerStatus·foresight 가 다음 전투 시작에 적용되고 비워진다', () => {
  const r0 = patch(newRun(plain), (r) => {
    r.nextCombat = { playerStatus: { blessed: 2 }, foresight: 1 };
  });
  const run = enter(plain, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  assert.equal(run.battle.player.statuses.blessed, 3); // 2 + 행운 안테나 combatStart 축복 1
  assert.equal(run.battle.player.foresight, 1);
  assert.deepEqual(run.nextCombat, { playerStatus: {}, foresight: 0 });
});

test('계약 §11.3 battle: 전투 거부는 런 거부 battleRejected(detail = 전투 reason), battleEvents []', () => {
  const run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const res = dispatchRun(easy, run, { type: 'battle', action: { type: 'toss', inst: 'k999' } });
  const ev = assertRejected(res, run, 'battleRejected');
  assert.equal(ev.detail, 'notInHand');
  assert.deepEqual(res.battleEvents, []);
});

test('계약 §11.3: 전투 중 selectNode·restHeal·discardItem 은 wrongScreen', () => {
  const run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  for (const a of [{ type: 'selectNode', node: 'r2c0' }, { type: 'restHeal' }, { type: 'discardItem', slot: 0 }]) {
    assertRejected(dispatchRun(easy, run, a), run, 'wrongScreen');
  }
});

test('계약 §11.3 legalRunActions(battle): 전투 행동을 {type:"battle", action} 로 감싸고 cashout 을 포함', () => {
  const run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const legal = legalRunActions(easy, run).filter((a) => a.type === 'battle');
  assert.ok(legal.length >= 2);
  assert.ok(legal.some((a) => a.action.type === 'cashout'));
  assert.ok(legal.some((a) => a.action.type === 'toss'));
});

// ---------------------------------------------------------------- 승리 정산(계약 §11.4, RULES §13.2)

test('계약 §11.4 승리 정산: screen reward, battle null, battleEnded{victory}, 체력은 전투 결과 그대로', () => {
  const start = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const { run, prev, events } = finishBattle(easy, start);
  assert.equal(run.screen, 'reward');
  assert.equal(run.battle, null);
  assert.equal(firstEvent(events, 'battleEnded').outcome, 'victory');
  assert.equal(run.hp, Math.max(1, prev.battle.player.hp));
  assert.equal(run.maxHp, 70);
  assert.deepEqual(runInvariants(run), []);
});

test('계약 §11.4: 통계 합산 — tosses/heads/tails/edges = 전투 toss 이벤트 수, kills = 일반 적 수', () => {
  const start = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] }).run;
  const { run, battleEvents } = finishBattle(easy, start);
  const tosses = eventsOf(battleEvents, 'toss');
  assert.equal(run.stats.tosses, tosses.length);
  assert.equal(run.stats.heads, tosses.filter((e) => e.face === 'H').length);
  assert.equal(run.stats.tails, tosses.filter((e) => e.face === 'T').length);
  assert.equal(run.stats.edges, tosses.filter((e) => e.face === 'E').length);
  assert.equal(run.stats.kills, 2);
  assert.equal(run.stats.elites, 0);
  assert.equal(run.stats.bosses, 0);
  assert.equal(run.stats.calls, 0); // 정책은 콜하지 않는다
});

test('RULES E59 / §13.2: 승리 후 런 주머니에 temp 코인 없음(보상 미선택이면 주머니 불변)', () => {
  const r0 = newRun(easy);
  const start = enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const { run } = finishBattle(easy, start);
  assert.deepEqual(run.pouch, r0.pouch);
  const after = step(easy, run, { type: 'proceed' }).run;
  assert.deepEqual(after.pouch, r0.pouch);
});

test('계약 §11.4: 전투에서 쓴 소모품은 런 items 에서도 빠진다(items = result.items)', () => {
  const r0 = patch(newRun(easy), (r) => {
    r.items = ['ITM_trip_candy', null, null];
  });
  let run = enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  run = step(easy, run, { type: 'battle', action: { type: 'useItem', slot: 0 } }).run;
  if (run.screen === 'battle') run = finishBattle(easy, run).run;
  assert.equal(run.items[0], null);
});

// ---------------------------------------------------------------- 보상(계약 §11.5, RULES §13.3)

test('RULES §13.3 일반 전투 보상: 골드 = 10+floor(v1×9)(rng.rewards 첫 값), 즉시 gold 에 더함', () => {
  const r0 = newRun(easy);
  const { run } = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
  const [v1] = stepsFrom(r0.rng.rewards, 1).values;
  assert.equal(run.reward.gold, 10 + Math.floor(v1 * 9));
  assert.equal(run.gold, 99 + run.reward.gold);
});

test('계약 §11.5: 일반 보상 소비 = 골드 1 + 코인 3×(weighted+pick) + 소모품 pct 1 (+ 드롭 시 pick 1), 드롭 = floor(v8×100) < 25', () => {
  for (const seed of [12345, 1, 2, 3, 4, 5]) {
    const r0 = newRun(easy, { seed });
    const { run } = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
    const { values } = stepsFrom(r0.rng.rewards, 9);
    const drop = Math.floor(values[7] * 100) < 25;
    if (drop) {
      assert.equal(run.reward.item, easy.listItems().map((i) => i.id)[Math.floor(values[8] * 2)], `seed ${seed}`);
      assert.equal(run.rng.rewards, stepsFrom(r0.rng.rewards, 9).state);
    } else {
      assert.equal(run.reward.item, null, `seed ${seed}`);
      assert.equal(run.rng.rewards, stepsFrom(r0.rng.rewards, 8).state);
    }
  }
});

test('RULES §13.3 / E63: 코인 3택1 — 서로 다름, 풀(공용 ∪ 종족) 안, 주머니에 3장 이상인 GLM_star_chart(4장) 제외', () => {
  for (const seed of [12345, 11, 12, 13, 14, 15, 16, 17]) {
    const r0 = newRun(easy, { seed });
    const { run } = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
    const coins = run.reward.coins;
    assert.equal(coins.length, 3);
    assert.equal(new Set(coins).size, 3);
    assert.ok(!coins.includes('GLM_star_chart'), `seed ${seed}`);
    // 남은 풀이 정확히 3종(일반 1·희귀 1·전설 1)이므로 3택1 = 그 3종
    assert.deepEqual([...coins].sort(), ['COM_streak_hammer', 'RAR_third_eye', 'UNC_mirror']);
  }
});

test('계약 §11.5 코인 절차 손 재현: 선택지마다 weighted([62,31,7]) → 희귀도, 비면 rare→uncommon→common, pick', () => {
  const pool = { common: ['COM_streak_hammer'], uncommon: ['UNC_mirror'], rare: ['RAR_third_eye'] }; // GLM 제외 후
  for (const seed of [12345, 21, 22, 23, 24, 25]) {
    const r0 = newRun(easy, { seed });
    const { run } = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
    const v = stepsFrom(r0.rng.rewards, 7).values;
    const taken = [];
    for (let i = 0; i < 3; i++) {
      const r = v[1 + 2 * i] * 100;
      const rar = r < 62 ? 'common' : r < 93 ? 'uncommon' : 'rare';
      const avail = (k) => pool[k].filter((id) => !taken.includes(id));
      let cands = avail(rar);
      if (!cands.length) for (const k of ['rare', 'uncommon', 'common']) if ((cands = avail(k)).length) break;
      taken.push(cands[Math.floor(v[2 + 2 * i] * cands.length)]);
    }
    assert.deepEqual(run.reward.coins, taken, `seed ${seed}`);
  }
});

test('계약 §11.5: 일반 보상 모양 — kind normal, relics [], relicAuto false, taken 초기값', () => {
  const { run } = finishBattle(easy, enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run);
  const rw = run.reward;
  assert.equal(rw.kind, 'normal');
  assert.deepEqual(rw.relics, []);
  assert.equal(rw.relicAuto, false);
  assert.deepEqual(rw.taken, { coins: false, item: rw.item === null, relic: true });
  assertJsonRoundTrip(rw);
});

test('계약 §11.5: 종족 전용 코인은 주머니에 3장 미만이면 보상 풀에 들어온다(GLM_star_chart 2장일 때 등장)', () => {
  let seen = false;
  for (let seed = 1; seed <= 20 && !seen; seed++) {
    const r0 = patch(newRun(easy, { seed }), (r) => {
      r.pouch.cards = r.pouch.cards.filter((c) => c.inst !== 'k7' && c.inst !== 'k8');
    });
    const { run } = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
    for (const id of run.reward.coins) {
      assert.ok(['COM_streak_hammer', 'GLM_star_chart', 'UNC_mirror', 'RAR_third_eye'].includes(id));
    }
    if (run.reward.coins.includes('GLM_star_chart')) seen = true;
  }
  assert.ok(seen, '시드 20개 중 종족 코인이 한 번은 보상에 나와야 한다');
});

test('RULES §13.3: 해금 안 된 RAR_golden_edge 는 보상에 없고, unlocks.coins 에 있으면 풀에 들어온다(rewardChoices +1 로 4택)', () => {
  const run0 = patch(newRun(easy, { unlocks: { coins: ['RAR_golden_edge'], relics: [] } }), (r) => {
    r.runMods = [{ key: 'rewardChoices', n: 1 }];
    r.modifiers.rewardChoices = 1;
  });
  const { run } = finishBattle(easy, enter(easy, run0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
  assert.equal(run.reward.coins.length, 4);
  assert.deepEqual([...run.reward.coins].sort(), ['COM_streak_hammer', 'RAR_golden_edge', 'RAR_third_eye', 'UNC_mirror']);
  const { run: locked } = finishBattle(easy, enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run);
  assert.ok(!locked.reward.coins.includes('RAR_golden_edge'));
});

test('계약 §11.5: 후보가 바닥나면 선택지가 줄어든다(rewardChoices +1 이어도 남은 풀 3종이면 3개)', () => {
  const run0 = patch(newRun(easy), (r) => {
    r.runMods = [{ key: 'rewardChoices', n: 1 }];
    r.modifiers.rewardChoices = 1;
  });
  const { run } = finishBattle(easy, enter(easy, run0, { type: 'combat', encounter: ['EN_slime_slot'] }).run);
  assert.equal(run.reward.coins.length, 3);
});

test('계약 §11.5: goldBonusPct 50 → 보상 골드 = floor(g×150/100)(같은 난수의 g)', () => {
  const base = finishBattle(easy, enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] }).run).run;
  const r0 = patch(newRun(easy), (r) => {
    r.runMods = [{ key: 'goldBonusPct', n: 50 }];
    r.modifiers.goldBonusPct = 50;
  });
  const bonus = finishBattle(easy, enter(easy, r0, { type: 'combat', encounter: ['EN_slime_slot'] }).run).run;
  assert.equal(bonus.reward.gold, Math.floor((base.reward.gold * 150) / 100));
});

test('RULES §13.3 정예 보상: 골드 25+floor(v1×11), 일반 유물 자동 획득(relicAuto), elites+1, seenElites', () => {
  const r0 = newRun(easy);
  const { run } = finishBattle(easy, enter(easy, r0, { type: 'elite', encounter: ['EL_moon_rabbit'] }).run);
  const v = stepsFrom(r0.rng.rewards, 10).values;
  const rw = run.reward;
  assert.equal(rw.kind, 'elite');
  assert.equal(rw.gold, 25 + Math.floor(v[0] * 11));
  assert.equal(rw.relics.length, 1);
  assert.ok(FIXTURE_IDS.commonRelics.includes(rw.relics[0]));
  assert.equal(rw.relicAuto, true);
  assert.equal(rw.taken.relic, true);
  assert.ok(run.relics.includes(rw.relics[0]));
  // 유물 pick 은 소모품(pct 1 + 드롭 시 pick 1) 다음 값
  const drop = Math.floor(v[7] * 100) < 50;
  const relicV = drop ? v[9] : v[8];
  assert.equal(rw.relics[0], ['REL_insurance', 'REL_mojo_jar'][Math.floor(relicV * 2)]);
  assert.equal(run.stats.elites, 1);
  assert.equal(run.stats.kills, 0);
  assert.deepEqual(run.seenElites, ['EL_moon_rabbit']);
});

test('계약 §11.5: 정예 보상에서 일반 유물이 모두 보유 중이면 골드 RELIC_FALLBACK_GOLD 50', () => {
  let r0 = newRun(easy);
  r0 = gainRelic(easy, r0, 'REL_insurance').run;
  r0 = gainRelic(easy, r0, 'REL_mojo_jar').run;
  const { run } = finishBattle(easy, enter(easy, r0, { type: 'elite', encounter: ['EL_moon_rabbit'] }).run);
  assert.deepEqual(run.reward.relics, []);
  const g = 25 + Math.floor(stepsFrom(r0.rng.rewards, 1).values[0] * 11);
  assert.equal(run.gold, 99 + g + 50);
});

test('RULES §13.3 / 계약 §20 #32 보스 보상: 골드 70+floor(v1×21), 코인 0/50/50 + 대체로 일반 1, 소모품 없음, 보스 유물 선택지', () => {
  const r0 = newRun(easy);
  const { run } = finishBattle(easy, enterBoss(easy, r0).run);
  const v = stepsFrom(r0.rng.rewards, 8);
  const rw = run.reward;
  assert.equal(rw.kind, 'boss');
  assert.equal(rw.gold, 70 + Math.floor(v.values[0] * 21));
  assert.equal(run.gold, 99 + rw.gold);
  // 일반 가중치 0 → 첫 두 선택지는 희귀·전설, 세 번째는 둘 다 소진 → rare→uncommon→common 대체로 일반
  assert.deepEqual([...rw.coins.slice(0, 2)].sort(), ['RAR_third_eye', 'UNC_mirror']);
  assert.equal(rw.coins[2], 'COM_streak_hammer');
  assert.equal(rw.item, null);
  assert.deepEqual(rw.relics, ['REL_monks_calm']);
  assert.equal(rw.relicAuto, false);
  assert.deepEqual(rw.taken, { coins: false, item: true, relic: false });
  assert.ok(!run.relics.includes('REL_monks_calm'), '보스 유물은 자동 획득이 아니다');
  // 소비: 골드 1 + 코인 6 + 소모품 0 + 유물 pick 1(후보 1개)
  assert.equal(run.rng.rewards, v.state);
  assert.equal(run.stats.bosses, 1);
  assert.equal(run.stats.actsCleared, 1);
});

test('계약 §11.5 이벤트 전투 보상: rewards.gold 그대로(난수 없음), coinChoice 없으면 코인 없음', () => {
  const r0 = newRun(extra);
  let run = enter(extra, r0, { type: 'event', event: 'EV_ambush' }).run;
  const res = step(extra, run, { type: 'eventChoice', index: 0 });
  run = res.run;
  assert.equal(run.screen, 'battle');
  assert.equal(run.battle.kind, 'event');
  assert.equal(firstEvent(res.events, 'battleStarted').kind, 'event');
  const done = finishBattle(extra, run).run;
  assert.equal(done.screen, 'reward');
  assert.equal(done.reward.kind, 'event');
  assert.equal(done.reward.gold, 20);
  assert.deepEqual(done.reward.coins, []);
  assert.equal(done.reward.item, null);
  assert.equal(done.gold, 99 + 20);
  assert.equal(done.rng.rewards, r0.rng.rewards);
  const back = step(extra, done, { type: 'proceed' }).run;
  assert.equal(back.screen, 'map');
  assert.equal(back.event, null);
});

// ---------------------------------------------------------------- 보상 행동(계약 §11.3)

function rewardRun(seed = 12345) {
  return finishBattle(easy, enter(easy, newRun(easy, { seed }), { type: 'combat', encounter: ['EN_slime_slot'] }).run).run;
}

test('계약 §11.3 takeCoin: 주머니 끝에 k11 로 추가(강화 없음), taken.coins, coinAdded', async () => {
  const run = await rewardRun();
  const id = run.reward.coins[1];
  const res = step(easy, run, { type: 'takeCoin', index: 1 });
  assert.deepEqual(res.run.pouch.cards.at(-1), { inst: 'k11', id, up: { H: 0, T: 0 }, merged: false });
  assert.equal(res.run.pouch.nextInst, 12);
  assert.equal(res.run.reward.taken.coins, true);
  const ev = firstEvent(res.events, 'coinAdded');
  assert.deepEqual({ inst: ev.inst, id: ev.id }, { inst: 'k11', id });
});

test('계약 §11.3: takeCoin 두 번·takeCoin 후 skipCoins → alreadyTaken, 범위 밖 index → badIndex', async () => {
  const run = await rewardRun();
  assertRejected(dispatchRun(easy, run, { type: 'takeCoin', index: 3 }), run, 'badIndex');
  const took = step(easy, run, { type: 'takeCoin', index: 0 }).run;
  assertRejected(dispatchRun(easy, took, { type: 'takeCoin', index: 1 }), took, 'alreadyTaken');
  assertRejected(dispatchRun(easy, took, { type: 'skipCoins' }), took, 'alreadyTaken');
});

test('RULES §13.3 skipCoins: 골드 +SKIP_GOLD(5), skipGoldBonus 가산', async () => {
  const run = await rewardRun();
  const res = step(easy, run, { type: 'skipCoins' });
  assert.equal(res.run.gold, run.gold + 5);
  assert.equal(res.run.reward.taken.coins, true);
  assert.equal(res.run.pouch.cards.length, 10);
  const bonus = patch(run, (r) => {
    r.runMods = [{ key: 'skipGoldBonus', n: 10 }];
    r.modifiers.skipGoldBonus = 10;
  });
  assert.equal(step(easy, bonus, { type: 'skipCoins' }).run.gold, run.gold + 15);
});

test('계약 §11.3 takeItem: 첫 빈 슬롯에, itemGained, taken.item', async () => {
  const run = patch(await rewardRun(), (r) => {
    r.reward.item = 'ITM_mirror_candy';
    r.reward.taken.item = false;
    r.items = ['ITM_trip_candy', null, null];
  });
  const res = step(easy, run, { type: 'takeItem' });
  assert.deepEqual(res.run.items, ['ITM_trip_candy', 'ITM_mirror_candy', null]);
  assert.equal(res.run.reward.taken.item, true);
  const ev = firstEvent(res.events, 'itemGained');
  assert.deepEqual({ slot: ev.slot, id: ev.id }, { slot: 1, id: 'ITM_mirror_candy' });
  assertRejected(dispatchRun(easy, res.run, { type: 'takeItem' }), res.run, 'alreadyTaken');
});

test('계약 §11.9 itemReplace: 슬롯 가득이면 pending → choose{slot} 교체 / choose{skip} 버림', async () => {
  const run = patch(await rewardRun(), (r) => {
    r.reward.item = 'ITM_mirror_candy';
    r.reward.taken.item = false;
    r.items = ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy'];
  });
  const res = step(easy, run, { type: 'takeItem' });
  assert.equal(res.run.pending.kind, 'itemReplace');
  assert.equal(res.run.pending.item, 'ITM_mirror_candy');
  assert.equal(firstEvent(res.events, 'choiceOpened').kind, 'itemReplace');
  const rep = step(easy, res.run, { type: 'choose', slot: 1 }).run;
  assert.deepEqual(rep.items, ['ITM_trip_candy', 'ITM_mirror_candy', 'ITM_trip_candy']);
  assert.equal(rep.pending, null);
  const skip = step(easy, res.run, { type: 'choose', skip: true }).run;
  assert.deepEqual(skip.items, ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy']);
  assert.equal(skip.pending, null);
});

test('계약 §11.3/§11.9: pending 중에는 다른 행동 pendingChoice, time 은 허용, 잘못된 choose 는 badArg', async () => {
  const run = patch(await rewardRun(), (r) => {
    r.reward.item = 'ITM_mirror_candy';
    r.reward.taken.item = false;
    r.items = ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy'];
  });
  const p = step(easy, run, { type: 'takeItem' }).run;
  assertRejected(dispatchRun(easy, p, { type: 'proceed' }), p, 'pendingChoice');
  assertRejected(dispatchRun(easy, p, { type: 'takeCoin', index: 0 }), p, 'pendingChoice');
  assertRejected(dispatchRun(easy, p, { type: 'choose', slot: 7 }), p, 'badArg');
  const t = step(easy, p, { type: 'time', ms: 250 }).run;
  assert.equal(t.stats.timeMs, 250);
  assert.notEqual(t.pending, null);
  const fresh = newRun(easy);
  assertRejected(dispatchRun(easy, fresh, { type: 'choose', slot: 0 }), fresh, 'noPending');
});

test('계약 §11.3 proceed(보상): 남은 선택 버리고 map, reward null', async () => {
  const run = await rewardRun();
  const res = step(easy, run, { type: 'proceed' });
  assert.equal(res.run.screen, 'map');
  assert.equal(res.run.reward, null);
  assert.equal(res.run.pouch.cards.length, 10);
  assert.equal(res.run.gold, run.gold);
  assert.deepEqual(runInvariants(res.run), []);
});

test('계약 §11.3 takeRelic: 보스 유물 선택 → gainRelic(수정자 반영), taken.relic, 두 번째는 alreadyTaken', () => {
  const { run } = finishBattle(easy, enterBoss(easy, newRun(easy)).run);
  assertRejected(dispatchRun(easy, run, { type: 'takeRelic', index: 1 }), run, 'badIndex');
  const res = step(easy, run, { type: 'takeRelic', index: 0 });
  assert.ok(res.run.relics.includes('REL_monks_calm'));
  assert.equal(res.run.modifiers.noTrip, true);
  assert.equal(res.run.modifiers.payoutBonus, 3);
  assert.equal(res.run.reward.taken.relic, true);
  assert.equal(firstEvent(res.events, 'relicGained').id, 'REL_monks_calm');
  assertRejected(dispatchRun(easy, res.run, { type: 'takeRelic', index: 0 }), res.run, 'alreadyTaken');
});

// ---------------------------------------------------------------- 막 전환(계약 §11.7, §20 #31)

test('계약 §11.7: 보스 보상 proceed → act 2, 체력 + floor((70×25+99)/100)=18, 새 맵, actStarted', () => {
  const won = patch(finishBattle(easy, enterBoss(easy, newRun(easy)).run).run, (r) => {
    r.hp = 30;
  });
  const res = step(easy, won, { type: 'proceed' });
  const run = res.run;
  assert.equal(run.act, 2);
  assert.equal(run.hp, 48);
  assert.equal(run.screen, 'map');
  assert.equal(run.reward, null);
  assert.equal(run.nodeId, null);
  assert.deepEqual(run.visitedNodes, []);
  assert.equal(run.map.act, 2);
  assert.equal(firstEvent(res.events, 'actStarted').act, 2);
  const g = generateMap(easy, {
    act: 2, rngState: won.rng.map, extraElite: false, seenEvents: won.seenEvents, seenElites: won.seenElites, flags: won.flags,
  });
  assert.deepEqual(run.map, g.map);
  assert.equal(run.rng.map, g.rngState);
});

test('계약 §11.7: 막 전환 회복은 maxHp 를 넘지 않는다(hp 65 → 70)', () => {
  const won = patch(finishBattle(easy, enterBoss(easy, newRun(easy)).run).run, (r) => {
    r.hp = 65;
  });
  assert.equal(step(easy, won, { type: 'proceed' }).run.hp, 70);
});

test('계약 §11.7: 보스 유물을 고르지 않고 proceed 하면 유물은 그대로(남은 선택 버림)', () => {
  const won = finishBattle(easy, enterBoss(easy, newRun(easy)).run).run;
  const next = step(easy, won, { type: 'proceed' }).run;
  assert.deepEqual(next.relics, won.relics);
});

test('계약 §11.7: 막 3 보스 후 proceed → 최종막(act 4) 맵 3층(r1c1 휴식 → r2c1 정예 → boss)', () => {
  const r3 = patch(newRun(easy), (r) => {
    r.act = 3;
    r.map = generateMap(easy, { act: 3, rngState: 99 }).map;
  });
  const won = finishBattle(easy, enterBoss(easy, r3).run).run;
  assert.equal(won.stats.actsCleared, 3);
  const run = step(easy, won, { type: 'proceed' }).run;
  assert.equal(run.act, 4);
  assert.equal(run.map.rows, 3);
  assert.deepEqual(run.map.start, ['r1c1']);
  assert.deepEqual(run.map.nodes.map((n) => [n.id, n.type]), [['r1c1', 'rest'], ['r2c1', 'elite'], ['boss', 'boss']]);
});

test('계약 §11.4·§20 #31: 최종 보스 승리 → 보상 없이 outcome victory, screen over, runEnded{victory}', () => {
  const r4 = patch(newRun(easy), (r) => {
    r.act = 4;
    r.map = generateMap(easy, { act: 4, rngState: 5 }).map;
  });
  const { run, events } = finishBattle(easy, enterBoss(easy, r4).run);
  assert.equal(run.outcome, 'victory');
  assert.equal(run.screen, 'over');
  assert.equal(run.reward, null);
  assert.equal(run.battle, null);
  assert.equal(run.stats.bosses, 1);
  assert.equal(run.stats.actsCleared, 4);
  const end = firstEvent(events, 'runEnded');
  assert.equal(end.outcome, 'victory');
  assert.equal(end.summary.victory, true);
  assert.deepEqual(runInvariants(run), []);
});

// ---------------------------------------------------------------- 패배·포기·종료(계약 §11.3·§11.4)

test('계약 §11.4 패배: hp 0, outcome defeat, screen over, battle null, runEnded{defeat}', () => {
  const start = enter(hard, newRun(hard), { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const { run, events } = finishBattle(hard, start);
  assert.equal(run.hp, 0);
  assert.equal(run.outcome, 'defeat');
  assert.equal(run.screen, 'over');
  assert.equal(run.battle, null);
  assert.equal(firstEvent(events, 'battleEnded').outcome, 'defeat');
  const end = firstEvent(events, 'runEnded');
  assert.equal(end.outcome, 'defeat');
  assert.equal(end.summary.victory, false);
  assert.equal(end.summary.stats.doseWin, -1);
  assert.deepEqual(runInvariants(run), []);
});

test('계약 §11.3: 종료된 런은 모든 행동(time·abandon 포함) runOver', () => {
  const over = step(easy, newRun(easy), { type: 'abandon' }).run;
  for (const a of [{ type: 'time', ms: 10 }, { type: 'abandon' }, { type: 'selectNode', node: 'r1c0' }, { type: 'proceed' }]) {
    assertRejected(dispatchRun(easy, over, a), over, 'runOver');
  }
});

test('계약 §11.3 abandon: outcome defeat, screen over(체력은 그대로)', () => {
  const run = newRun(easy);
  const res = step(easy, run, { type: 'abandon' });
  assert.equal(res.run.outcome, 'defeat');
  assert.equal(res.run.screen, 'over');
  assert.equal(res.run.hp, 70);
  const inBattle = enter(easy, run, { type: 'combat', encounter: ['EN_slime_slot'] }).run;
  const ab = step(easy, inBattle, { type: 'abandon' }).run;
  assert.equal(ab.outcome, 'defeat');
  assert.equal(ab.battle, null);
  assert.deepEqual(runInvariants(ab), []);
});

test('HW-14: 포기는 summary.abandoned, 패배(전투 사망)는 abandoned 가 아니다', () => {
  const ab = step(easy, newRun(easy), { type: 'abandon' }).run;
  assert.equal(summarizeRun(easy, ab).abandoned, true);
  assert.equal(summarizeRun(easy, ab).outcome, 'defeat');
  const dead = finishBattle(hard, enter(hard, newRun(hard), { type: 'combat', encounter: ['EN_slime_slot'] }).run).run;
  assert.equal(summarizeRun(hard, dead).abandoned, false);
});

test('계약 §11.3 time: stats.timeMs 누적, 이벤트 없음, 음수·비정수 → badArg', () => {
  const run = newRun(easy);
  const a = step(easy, run, { type: 'time', ms: 1500 });
  assert.deepEqual(a.events, []);
  const b = step(easy, a.run, { type: 'time', ms: 1500 }).run;
  assert.equal(b.stats.timeMs, 3000);
  assertRejected(dispatchRun(easy, run, { type: 'time', ms: -1 }), run, 'badArg');
  assertRejected(dispatchRun(easy, run, { type: 'time', ms: 1.5 }), run, 'badArg');
});

test('계약 §11.3 discardItem: 슬롯 비우기, itemDiscarded', () => {
  const run = patch(newRun(easy), (r) => {
    r.items = [null, 'ITM_trip_candy', null];
  });
  const res = step(easy, run, { type: 'discardItem', slot: 1 });
  assert.deepEqual(res.run.items, [null, null, null]);
  const ev = firstEvent(res.events, 'itemDiscarded');
  assert.deepEqual({ slot: ev.slot, id: ev.id }, { slot: 1, id: 'ITM_trip_candy' });
  const bad = dispatchRun(easy, run, { type: 'discardItem', slot: 9 });
  assertRejected(bad, run);
});

// ---------------------------------------------------------------- 휴식(계약 §11.3, RULES §13.4, §20 #30)

test('RULES §13.4 / 계약 §20 #30 restHeal: hp 40 + floor((70×30+99)/100)=21 → 61, map 으로', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'rest' }).run, (r) => {
    r.hp = 40;
  });
  assert.equal(run.screen, 'rest');
  assert.deepEqual(run.rest, {});
  const res = step(easy, run, { type: 'restHeal' });
  assert.equal(res.run.hp, 61);
  assert.equal(res.run.screen, 'map');
  assert.equal(res.run.rest, null);
  assert.equal(firstEvent(res.events, 'restDone').choice, 'heal');
});

test('RULES §13.4 restHeal: maxHp 상한(hp 60 → 70)', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'rest' }).run, (r) => {
    r.hp = 60;
  });
  assert.equal(step(easy, run, { type: 'restHeal' }).run.hp, 70);
});

test('GDD §6.5 도즈 6 restHeal: floor((70×20+99)/100)=14 → 40 → 54', () => {
  const run = patch(enter(easy, newRun(easy, { dose: 6 }), { type: 'rest' }).run, (r) => {
    r.hp = 40;
  });
  assert.equal(step(easy, run, { type: 'restHeal' }).run.hp, 54);
});

test('계약 §11.3 restHeal: restHealBonus 가산(40 + 21 + 4 = 65)', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'rest' }).run, (r) => {
    r.hp = 40;
    r.runMods = [{ key: 'restHealBonus', n: 4 }];
    r.modifiers.restHealBonus = 4;
  });
  assert.equal(step(easy, run, { type: 'restHeal' }).run.hp, 65);
});

test('계약 §11.3: 휴식 시 유물 rest 트리거가 먼저(방석 heal 5 → 45, 그 뒤 21 → 66)', () => {
  let r0 = gainRelic(extra, newRun(extra), 'REL_cushion').run;
  r0 = patch(enter(extra, r0, { type: 'rest' }).run, (r) => {
    r.hp = 40;
  });
  assert.equal(step(extra, r0, { type: 'restHeal' }).run.hp, 66);
});

test('계약 §11.3 restUpgrade: 면 강화 → up.T=1, coinUpgraded, map', () => {
  const run = enter(easy, newRun(easy), { type: 'rest' }).run;
  const res = step(easy, run, { type: 'restUpgrade', inst: 'k1', face: 'T' });
  assert.deepEqual(res.run.pouch.cards[0].up, { H: 0, T: 1 });
  assert.equal(res.run.screen, 'map');
  const ev = firstEvent(res.events, 'coinUpgraded');
  assert.deepEqual({ inst: ev.inst, id: ev.id, face: ev.face }, { inst: 'k1', id: 'BAS_jab', face: 'T' });
  assert.equal(firstEvent(res.events, 'restDone').choice, 'upgrade');
});

test('RULES E64 restUpgrade: 이미 강화된 면 / 없는 inst → 거부(notUpgradable / notInPouch)', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'rest' }).run, (r) => {
    r.pouch.cards[0].up = { H: 1, T: 1 };
  });
  assertRejected(dispatchRun(easy, run, { type: 'restUpgrade', inst: 'k1', face: 'H' }), run, 'notUpgradable');
  assertRejected(dispatchRun(easy, run, { type: 'restUpgrade', inst: 'k99', face: 'H' }), run);
});

test('RULES E65 restMerge: 같은 ID 2장 → 앞선 쪽 merged·up{1,1}, 다른 쪽 제거, merges+1', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'rest' }).run, (r) => {
    r.pouch.cards[1].up = { H: 1, T: 0 };
  });
  const res = step(easy, run, { type: 'restMerge', a: 'k2', b: 'k1' });
  const cards = res.run.pouch.cards;
  assert.equal(cards.length, 9);
  assert.deepEqual(cards[0], { inst: 'k1', id: 'BAS_jab', up: { H: 1, T: 1 }, merged: true });
  assert.ok(!cards.some((c) => c.inst === 'k2'));
  assert.equal(res.run.stats.merges, 1);
  assert.equal(firstEvent(res.events, 'restDone').choice, 'merge');
});

test('계약 §11.3 restMerge: 다른 ID 짝 → notMergeable', () => {
  const run = enter(easy, newRun(easy), { type: 'rest' }).run;
  assertRejected(dispatchRun(easy, run, { type: 'restMerge', a: 'k1', b: 'k4' }), run, 'notMergeable');
});

// ---------------------------------------------------------------- 상점(계약 §11.5, RULES §13.4, §20 #29)

const PRICE = (base) => new Set(Array.from({ length: 21 }, (_, i) => Math.floor((base * (90 + i) + 50) / 100)));

function shopRun(c = easy, o = {}, prep = (r) => r) {
  return enter(c, prep(newRun(c, o)), { type: 'shop' });
}

test('계약 §11.5 상점 구성(픽스처 글림): 코인 4(일반 2 — 3번째 슬롯은 후보 소진으로 생략 —, 희귀 1, 전설 1), 유물 2, 서비스', () => {
  const { run, events } = shopRun();
  const sh = run.shop;
  assert.equal(run.screen, 'shop');
  assert.equal(sh.coins.length, 4);
  assert.deepEqual([sh.coins[0].id, sh.coins[1].id].sort(), ['COM_streak_hammer', 'GLM_star_chart']);
  assert.equal(sh.coins[2].id, 'UNC_mirror');
  assert.equal(sh.coins[3].id, 'RAR_third_eye');
  assert.equal(sh.relics.length, 2);
  assert.ok(FIXTURE_IDS.commonRelics.includes(sh.relics[0].id));
  assert.equal(sh.relics[1].id, 'REL_monks_calm');
  assert.equal(sh.removeCost, 60);
  assert.equal(sh.removeUsed, false);
  assert.deepEqual(sh.services, { upgrade: 75, merge: 50, reforge: 45 });
  assert.equal(sh.single, false);
  for (const x of [...sh.coins, ...sh.relics, ...sh.items]) assert.equal(x.sold, false);
  assert.ok(firstEvent(events, 'shopOpened'));
  assertJsonRoundTrip(sh);
});

test('계약 §11.5 상점 소모품: 서로 다른 ID(픽스처는 2종뿐이라 최대 2개)', () => {
  const sh = shopRun().run.shop;
  const ids = sh.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), ['ITM_mirror_candy', 'ITM_trip_candy']);
});

test('RULES §13.4 / 계약 §11.5 가격: floor((base×(90+int(0,20))+50)/100) 집합 안(시드 10개)', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const sh = shopRun(easy, { seed }).run.shop;
    const cp = { COM_streak_hammer: 45, GLM_star_chart: 45, UNC_mirror: 70, RAR_third_eye: 110 };
    for (const c of sh.coins) assert.ok(PRICE(cp[c.id]).has(c.price), `${c.id} ${c.price}`);
    assert.ok(PRICE(140).has(sh.relics[0].price));
    assert.ok(PRICE(200).has(sh.relics[1].price));
    for (const it of sh.items) assert.ok(PRICE(plain.getItem(it.id).price).has(it.price), `${it.id} ${it.price}`);
  }
});

test('계약 §11.5 상점 첫 슬롯 손 재현: id = 일반 풀[floor(v1×2)], 가격 = floor((45×(90+floor(v2×21))+50)/100)', () => {
  for (const seed of [12345, 3, 4, 5]) {
    const r0 = newRun(easy, { seed });
    const sh = enter(easy, r0, { type: 'shop' }).run.shop;
    const [v1, v2] = stepsFrom(r0.rng.shop, 2).values;
    const pool = easy.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: [] }).common;
    assert.equal(sh.coins[0].id, pool[Math.floor(v1 * pool.length)], `seed ${seed}`);
    assert.equal(sh.coins[0].price, Math.floor((45 * (90 + Math.floor(v2 * 21)) + 50) / 100), `seed ${seed}`);
  }
});

test('계약 §11.5: 상점 생성은 rng.shop 만 소비(다른 스트림 불변)', () => {
  const r0 = newRun(easy);
  const run = enter(easy, r0, { type: 'shop' }).run;
  assert.notEqual(run.rng.shop, r0.rng.shop);
  for (const s of ['map', 'combat', 'toss', 'bust', 'rewards', 'events']) assert.equal(run.rng[s], r0.rng[s], s);
});

test('계약 §20 #29 할인: shopDiscountPct 50 → 같은 재고, 가격 max(1, floor(p×50/100)), 서비스는 할인 없음', () => {
  const base = shopRun().run.shop;
  const disc = shopRun(easy, {}, (r) => patch(r, (x) => {
    x.runMods = [{ key: 'shopDiscountPct', n: 50 }];
    x.modifiers.shopDiscountPct = 50;
  })).run.shop;
  for (const k of ['coins', 'relics', 'items']) {
    assert.deepEqual(disc[k].map((x) => x.id), base[k].map((x) => x.id), k);
    disc[k].forEach((x, i) => assert.equal(x.price, Math.max(1, Math.floor((base[k][i].price * 50) / 100)), `${k}[${i}]`));
  }
  assert.deepEqual(disc.services, base.services);
  assert.equal(disc.removeCost, base.removeCost);
});

test('계약 §11.5: 음수 할인(−20) = 할증 floor(p×120/100)', () => {
  const base = shopRun().run.shop;
  const up = shopRun(easy, {}, (r) => patch(r, (x) => {
    x.runMods = [{ key: 'shopDiscountPct', n: -20 }];
    x.modifiers.shopDiscountPct = -20;
  })).run.shop;
  up.coins.forEach((x, i) => assert.equal(x.price, Math.floor((base.coins[i].price * 120) / 100)));
});

test('계약 §11.5: 보유 유물은 상점 유물 후보에서 빠진다(보험 보유 → 일반 슬롯은 모조 단지)', () => {
  const r0 = gainRelic(easy, newRun(easy), 'REL_insurance').run;
  assert.equal(enter(easy, r0, { type: 'shop' }).run.shop.relics[0].id, 'REL_mojo_jar');
});

test('계약 §11.3 shop 트리거: 상점 진입 시 유물 shop 트리거(쿠폰 gold +10)', () => {
  const r0 = gainRelic(extra, newRun(extra), 'REL_coupon').run;
  assert.equal(enter(extra, r0, { type: 'shop' }).run.gold, 109);
});

test('계약 §11.3 buyCoin: 골드 차감, 주머니 추가(k11), sold, purchased{coin}', () => {
  const run = shopRun().run;
  const item = run.shop.coins[0];
  const res = step(easy, run, { type: 'buyCoin', index: 0 });
  assert.equal(res.run.gold, 99 - item.price);
  assert.deepEqual(res.run.pouch.cards.at(-1), { inst: 'k11', id: item.id, up: { H: 0, T: 0 }, merged: false });
  assert.equal(res.run.shop.coins[0].sold, true);
  const ev = firstEvent(res.events, 'purchased');
  assert.deepEqual({ kind: ev.kind, id: ev.id, price: ev.price }, { kind: 'coin', id: item.id, price: item.price });
  assertRejected(dispatchRun(easy, res.run, { type: 'buyCoin', index: 0 }), res.run, 'soldOut');
});

test('계약 §11.3 상점 거부: notEnoughGold(골드 부족), badIndex', () => {
  const run = patch(shopRun().run, (r) => {
    r.gold = 10;
  });
  assertRejected(dispatchRun(easy, run, { type: 'buyCoin', index: 0 }), run, 'notEnoughGold');
  assertRejected(dispatchRun(easy, run, { type: 'buyRelic', index: 0 }), run, 'notEnoughGold');
  assertRejected(dispatchRun(easy, run, { type: 'buyRemove', inst: 'k1' }), run, 'notEnoughGold');
  assertRejected(dispatchRun(easy, run, { type: 'buyCoin', index: 9 }), run, 'badIndex');
});

test('계약 §11.3 buyRelic: gainRelic → 수정자 반영(수도승: noTrip, payoutBonus 3)', () => {
  const run = patch(shopRun().run, (r) => {
    r.gold = 500;
  });
  const price = run.shop.relics[1].price;
  const res = step(easy, run, { type: 'buyRelic', index: 1 });
  assert.equal(res.run.gold, 500 - price);
  assert.ok(res.run.relics.includes('REL_monks_calm'));
  assert.equal(res.run.modifiers.noTrip, true);
  assert.equal(res.run.shop.relics[1].sold, true);
  assert.equal(firstEvent(res.events, 'purchased').kind, 'relic');
});

test('계약 §11.3 buyItem: 빈 슬롯에, 가득이면 itemSlotsFull', () => {
  const run = shopRun().run;
  const it = run.shop.items[0];
  const res = step(easy, run, { type: 'buyItem', index: 0 });
  assert.equal(res.run.items[0], it.id);
  assert.equal(res.run.gold, 99 - it.price);
  const full = patch(run, (r) => {
    r.items = ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy'];
  });
  assertRejected(dispatchRun(easy, full, { type: 'buyItem', index: 0 }), full, 'itemSlotsFull');
});

test('RULES §13.4 / E66 buyRemove: 60 지불, 제거, removals 1, removeUsed, removeCost 80, 방문당 1회', () => {
  const run = shopRun().run;
  const res = step(easy, run, { type: 'buyRemove', inst: 'k1' });
  assert.equal(res.run.gold, 39);
  assert.ok(!res.run.pouch.cards.some((c) => c.inst === 'k1'));
  assert.equal(res.run.removals, 1);
  assert.equal(res.run.shop.removeUsed, true);
  assert.equal(res.run.shop.removeCost, 80);
  assert.equal(firstEvent(res.events, 'coinRemoved').inst, 'k1');
  const rich = patch(res.run, (r) => {
    r.gold = 999;
  });
  assertRejected(dispatchRun(easy, rich, { type: 'buyRemove', inst: 'k2' }), rich, 'removeUsed');
  assertRejected(dispatchRun(easy, run, { type: 'buyRemove', inst: 'k99' }), run, 'notInPouch');
});

test('계약 §11.5: 다음 상점의 제거 가격 = 60 + 20×removals(removals 2 → 100)', () => {
  const sh = shopRun(easy, {}, (r) => patch(r, (x) => {
    x.removals = 2;
  })).run.shop;
  assert.equal(sh.removeCost, 100);
});

test('계약 §11.3 buyUpgrade: 75 지불 → up.H=1; 강화된 면·저주 → notUpgradable', () => {
  const run = shopRun(easy, { dose: 8 }).run; // 저주 k11 포함, 골드 60 → 부족하니 올린다
  const rich = patch(run, (r) => {
    r.gold = 200;
  });
  const res = step(easy, rich, { type: 'buyUpgrade', inst: 'k1', face: 'H' });
  assert.equal(res.run.gold, 125);
  assert.deepEqual(res.run.pouch.cards[0].up, { H: 1, T: 0 });
  assert.equal(firstEvent(res.events, 'purchased').kind, 'upgrade');
  assertRejected(dispatchRun(easy, res.run, { type: 'buyUpgrade', inst: 'k1', face: 'H' }), res.run, 'notUpgradable');
  assertRejected(dispatchRun(easy, rich, { type: 'buyUpgrade', inst: 'k11', face: 'T' }), rich, 'notUpgradable');
  const poor = patch(rich, (r) => {
    r.gold = 74;
  });
  assertRejected(dispatchRun(easy, poor, { type: 'buyUpgrade', inst: 'k1', face: 'H' }), poor, 'notEnoughGold');
});

test('계약 §11.3 buyMerge: 50 지불 → 합성, merges+1; 다른 ID → notMergeable', () => {
  const run = shopRun().run;
  const res = step(easy, run, { type: 'buyMerge', a: 'k4', b: 'k5' });
  assert.equal(res.run.gold, 49);
  assert.equal(res.run.pouch.cards.find((c) => c.inst === 'k4').merged, true);
  assert.ok(!res.run.pouch.cards.some((c) => c.inst === 'k5'));
  assert.equal(res.run.stats.merges, 1);
  assertRejected(dispatchRun(easy, run, { type: 'buyMerge', a: 'k1', b: 'k6' }), run, 'notMergeable');
});

test('계약 §11.3 buyReforge 손 재현: 45 지불, faceFrom.H = 후보[floor(v×len)](rng.shop 1회), 저주 → notReforgeable', () => {
  const run = shopRun().run;
  const res = step(easy, run, { type: 'buyReforge', inst: 'k1', face: 'H' });
  assert.equal(res.run.gold, 54);
  const cands = easy.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: [] }).common.filter((id) => id !== 'BAS_jab');
  const r = mulberryNext(run.rng.shop);
  assert.deepEqual(res.run.pouch.cards[0].faceFrom, { H: cands[Math.floor(r.value * cands.length)] });
  assert.equal(res.run.rng.shop, r.state);
  assert.equal(res.run.pouch.cards[0].id, 'BAS_jab');
  const cursed = patch(shopRun(easy, { dose: 8 }).run, (x) => {
    x.gold = 100;
  });
  assertRejected(dispatchRun(easy, cursed, { type: 'buyReforge', inst: 'k11', face: 'H' }), cursed, 'notReforgeable');
});

test('계약 §11.3 leaveShop: map, shop null', () => {
  const res = step(easy, shopRun().run, { type: 'leaveShop' });
  assert.equal(res.run.screen, 'map');
  assert.equal(res.run.shop, null);
});

test('계약 §12.2 shop{discountPct 50, single}: 이벤트 특수 상점 — 할인 가격, 첫 구매 후 닫힘, 할인은 이번 상점만', () => {
  const run = enter(extra, newRun(extra), { type: 'event', event: 'EV_pop_up' }).run;
  const res = step(extra, run, { type: 'eventChoice', index: 0 });
  const sh = res.run.shop;
  assert.equal(res.run.screen, 'shop');
  assert.equal(sh.single, true);
  const max = (b) => Math.floor((Math.max(...PRICE(b)) * 50) / 100);
  for (const c of sh.coins) assert.ok(c.price <= max(110));
  for (const it of sh.items) assert.ok(it.price <= max(55));
  const bought = step(extra, res.run, { type: 'buyItem', index: 0 }).run;
  // FX11: 맵으로 바로 가지 않고 이벤트 종료창(구입 요약)을 거친다 → 계속하면 맵
  assert.equal(bought.screen, 'event');
  assert.equal(bought.shop, null);
  assert.equal(bought.event.shopEnd, true);
  assert.equal(bought.event.fx.length, 1);
  assert.equal(bought.event.fx[0].t, 'purchased');
  assert.equal(bought.x.eventShop, undefined);
  assert.equal(bought.modifiers.shopDiscountPct, 0);
  assert.deepEqual(runInvariants(bought), []);
  const done = step(extra, bought, { type: 'proceed' }).run;
  assert.equal(done.screen, 'map');
  assert.equal(done.event, null);
});

test('FX11 이벤트 상점을 구매 없이 나가도 종료창(shopEnd, fx 없음) → proceed → 맵', () => {
  const run = enter(extra, newRun(extra), { type: 'event', event: 'EV_pop_up' }).run;
  const shop = step(extra, run, { type: 'eventChoice', index: 0 }).run;
  assert.equal(shop.shop.single, true);
  assert.equal(shop.shop.discountPct, 50);
  const left = step(extra, shop, { type: 'leaveShop' }).run;
  assert.equal(left.screen, 'event');
  assert.equal(left.event.shopEnd, true);
  assert.deepEqual(left.event.fx, []);
  assert.equal(typeof left.event.result, 'string');
  assert.equal(step(extra, left, { type: 'proceed' }).run.screen, 'map');
  // 일반 상점은 그대로 맵으로
  assert.equal(step(extra, shopRun().run, { type: 'leaveShop' }).run.screen, 'map');
});

// ---------------------------------------------------------------- 이벤트(계약 §11.3, §12)

test('계약 §11.3 이벤트 노드: event = {id, chosen:null, result:null, success:null, toss:null}, seenEvents, eventStarted', () => {
  const res = enter(easy, newRun(easy), { type: 'event', event: 'EV_street_flipper' });
  assert.equal(res.run.screen, 'event');
  assert.deepEqual(res.run.event, { id: 'EV_street_flipper', chosen: null, result: null, success: null, toss: null });
  assert.deepEqual(res.run.seenEvents, ['EV_street_flipper']);
  assert.equal(firstEvent(res.events, 'eventStarted').id, 'EV_street_flipper');
});

test('계약 §12.1 eventChoice 손 재현: r = floor(v×100)(rng.events 1회), 성공 = r < 50, 골드 99−30(+90)', () => {
  for (const seed of [12345, 7, 8, 9, 10, 11]) {
    const run = enter(easy, newRun(easy, { seed }), { type: 'event', event: 'EV_street_flipper' }).run;
    const res = step(easy, run, { type: 'eventChoice', index: 0 });
    const nx = mulberryNext(run.rng.events);
    const r = Math.floor(nx.value * 100);
    const ok = r < 50;
    assert.equal(res.run.event.chosen, 0);
    assert.equal(res.run.event.success, ok);
    assert.deepEqual(res.run.event.toss, { p: 50, r, face: ok ? 'H' : 'T' });
    assert.equal(res.run.gold, ok ? 159 : 69, `seed ${seed}`);
    assert.equal(res.run.rng.events, nx.state);
    assert.equal(typeof res.run.event.result, 'string');
    const ev = firstEvent(res.events, 'eventResult');
    assert.equal(ev.index, 0);
    assert.equal(ev.success, ok);
  }
});

test('계약 §12.1 require 거짓 → requireFailed(같은 참조), 결과 전 proceed 거부, 결과 후 proceed → map', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'event', event: 'EV_street_flipper' }).run, (r) => {
    r.gold = 10;
  });
  assertRejected(dispatchRun(easy, run, { type: 'eventChoice', index: 0 }), run, 'requireFailed');
  assertRejected(dispatchRun(easy, run, { type: 'proceed' }), run);
  assertRejected(dispatchRun(easy, run, { type: 'eventChoice', index: 5 }), run, 'badIndex');
  const done = step(easy, run, { type: 'eventChoice', index: 1 }).run;
  assert.equal(done.gold, 10);
  assert.equal(done.event.success, null);
  assert.equal(done.rng.events, run.rng.events, 'chance 없는 선택은 rng.events 미소비');
  assertRejected(dispatchRun(easy, done, { type: 'eventChoice', index: 1 }), done);
  const back = step(easy, done, { type: 'proceed' }).run;
  assert.equal(back.screen, 'map');
  assert.equal(back.event, null);
});

// ---------------------------------------------------------------- gainRelic(계약 §11.1)

test('계약 §11.1 gainRelic: 추가 → 수정자 재계산(모조 단지: mojoPerTurn 1, tripSafe −1), relicGained', () => {
  const run = newRun(easy);
  const res = assertNotMutated(run, (r) => gainRelic(easy, r, 'REL_mojo_jar'));
  assert.deepEqual(res.run.relics, ['REL_lucky_antenna', 'REL_mojo_jar']);
  assert.equal(res.run.modifiers.mojoPerTurn, 1);
  assert.equal(res.run.modifiers.tripSafe, -1);
  assert.equal(res.run.modifiers.luckBase, 10);
  assert.equal(firstEvent(res.events, 'relicGained').id, 'REL_mojo_jar');
  assertJsonRoundTrip(res.run);
});

test('계약 §11.1 gainRelic: 이미 있으면 그대로', () => {
  const run = gainRelic(easy, newRun(easy), 'REL_mojo_jar').run;
  assert.deepEqual(gainRelic(easy, run, 'REL_mojo_jar').run, run);
});

test('계약 §11.1 gainRelic: maxHp +10 → maxHp 80, hp 도 +10', () => {
  const run = patch(newRun(extra), (r) => {
    r.hp = 50;
  });
  const res = gainRelic(extra, run, 'REL_big_heart').run;
  assert.equal(res.maxHp, 80);
  assert.equal(res.hp, 60);
});

test('계약 §11.1 gainRelic: maxHp −30 → maxHp 40, hp = min(hp, 40)', () => {
  const res = gainRelic(extra, newRun(extra), 'REL_frail_heart').run;
  assert.equal(res.maxHp, 40);
  assert.equal(res.hp, 40);
});

test('계약 §11.1 gainRelic: itemSlots +1 → null 추가, −1 → 뒤에서 잘라냄', () => {
  const run = patch(newRun(extra), (r) => {
    r.items = ['ITM_trip_candy', null, 'ITM_mirror_candy'];
  });
  assert.deepEqual(gainRelic(extra, run, 'REL_satchel').run.items, ['ITM_trip_candy', null, 'ITM_mirror_candy', null]);
  assert.deepEqual(gainRelic(extra, run, 'REL_cramped').run.items, ['ITM_trip_candy', null]);
});

test('계약 §11.1 gainRelic: pickup 트리거 실행(돼지 gold +25)', () => {
  assert.equal(gainRelic(extra, newRun(extra), 'REL_piggy').run.gold, 124);
});

test('계약 §11.1 gainRelic: 없는 유물 → UNKNOWN_ID', () => {
  assert.throws(() => gainRelic(easy, newRun(easy), 'REL_nope'), { code: 'UNKNOWN_ID' });
});

// ---------------------------------------------------------------- summarizeRun(계약 §11.8, RULES §13.5)

test('계약 §11.8 summarizeRun(시작 직후): 점수 hp 70×2 + floor(99/2) = 189, 배수 10', () => {
  const run = newRun(easy);
  const s = assertNotMutated(run, (r) => summarizeRun(easy, r));
  assert.equal(s.outcome, null);
  assert.equal(s.victory, false);
  assert.equal(s.speciesId, 'SP_glim');
  assert.equal(s.dose, 0);
  assert.equal(s.daily, null);
  assert.equal(s.act, 1);
  assert.equal(s.floors, 0);
  assert.equal(s.hp, 70);
  assert.equal(s.maxHp, 70);
  assert.equal(s.gold, 99);
  assert.equal(s.timeSec, 0);
  assert.equal(s.pouchSize, 10);
  assert.deepEqual(s.relics, ['REL_lucky_antenna']);
  assert.equal(s.score.total, 189);
  assert.equal(s.score.base, 189);
  assert.equal(s.score.mult, 10);
  assertJsonRoundTrip(s);
});

test('계약 §11.8: summary.stats = run.stats 전부 + victory·pouchSize·timeSec·dose·doseWin', () => {
  const run = patch(newRun(easy, { dose: 3 }), (r) => {
    r.stats.kills = 4;
    r.stats.timeMs = 61500;
  });
  const s = summarizeRun(easy, run);
  for (const [k, v] of Object.entries(run.stats)) assert.equal(s.stats[k], v, k);
  assert.equal(s.stats.victory, 0);
  assert.equal(s.stats.pouchSize, 10);
  assert.equal(s.stats.timeSec, 61);
  assert.equal(s.stats.dose, 3);
  assert.equal(s.stats.doseWin, -1);
  assert.equal(s.timeSec, 61);
});

test('RULES §13.5 / E67 형식: kills 10, hp 50, gold 100, 승리, 1800초, 도즈 2 → 408, doseWin 2', () => {
  const run = patch(newRun(easy), (r) => {
    r.dose = 2;
    r.outcome = 'victory';
    r.screen = 'over';
    r.hp = 50;
    r.gold = 100;
    r.stats.kills = 10;
    r.stats.timeMs = 1800999;
  });
  const s = summarizeRun(easy, run);
  assert.equal(s.victory, true);
  assert.equal(s.timeSec, 1800);
  assert.equal(s.score.base, 340);
  assert.equal(s.score.mult, 12);
  assert.equal(s.score.total, 408);
  assert.equal(s.stats.victory, 1);
  assert.equal(s.stats.doseWin, 2);
});

test('RULES §13.5: 도즈 3 시작 런 점수 = floor((140 + floor(60/2)) × 13 / 10) = 221', () => {
  assert.equal(summarizeRun(easy, newRun(easy, { dose: 3 })).score.total, 221);
});

test('계약 §11.8: 포기한 런 요약 = outcome defeat, victory false, doseWin −1', () => {
  const s = summarizeRun(easy, step(easy, newRun(easy, { dose: 4 }), { type: 'abandon' }).run);
  assert.equal(s.outcome, 'defeat');
  assert.equal(s.victory, false);
  assert.equal(s.stats.doseWin, -1);
});

// ---------------------------------------------------------------- 전체 런(자동 진행)

test('GDD §6.1: 쉬운 적으로 런 끝까지 — 승리, 방문 33 노드, 보스 4, actsCleared 4, 매 행동 후 불변식', () => {
  let steps = 0;
  const final = autoRun(easy, newRun(easy), {
    onStep: (prev, action, res) => {
      steps++;
      const errs = runInvariants(res.run);
      if (errs.length) assert.fail(`${steps}번째 ${JSON.stringify(action)}: ${errs.join(', ')}`);
    },
  });
  assert.equal(final.outcome, 'victory');
  assert.equal(final.act, 4);
  assert.equal(final.stats.floors, 33);
  assert.equal(final.stats.bosses, 4);
  assert.equal(final.stats.actsCleared, 4);
  assert.ok(final.stats.elites >= 1, `정예 ${final.stats.elites}`); // 최종막 r2c1 정예는 반드시 지난다
  const s = summarizeRun(easy, final);
  assert.equal(s.victory, true);
  assert.equal(s.floors, 33);
});

test('계약 §11.11 난수 규율: 전체 런에서 각 스트림은 담당 행동에서만 바뀐다', () => {
  autoRun(easy, newRun(easy, { seed: 4242 }), {
    onStep: (prev, action, res) => {
      const next = res.run;
      const changed = (s) => prev.rng[s] !== next.rng[s];
      const why = JSON.stringify(action);
      if (changed('map')) assert.ok(action.type === 'proceed' && next.act === prev.act + 1, `map: ${why}`);
      const enteringBattle = prev.screen !== 'battle' && next.screen === 'battle';
      for (const s of ['toss', 'bust', 'combat']) {
        if (changed(s)) assert.ok(action.type === 'battle' || enteringBattle, `${s}: ${why}`);
      }
      if (changed('shop')) assert.ok(prev.screen !== 'shop' && next.screen === 'shop', `shop: ${why}`);
      if (changed('rewards')) assert.ok(prev.screen === 'battle' || prev.screen === 'event', `rewards: ${why}`);
      if (changed('events')) assert.equal(action.type, 'eventChoice', `events: ${why}`);
    },
  });
});

test('계약 §11.3: legalRunActions 가 내놓는 행동은 거부되지 않는다(자동 런 각 화면에서 전부 시험)', () => {
  const seenScreens = new Set();
  autoRun(easy, newRun(easy, { seed: 99 }), {
    onStep: (prev) => {
      if (seenScreens.has(prev.screen) || prev.screen === 'battle') return;
      seenScreens.add(prev.screen);
      for (const a of legalRunActions(easy, prev)) {
        const ev = dispatchRun(easy, prev, a).events[0];
        assert.ok(!ev || ev.t !== 'rejected', `${prev.screen}: ${JSON.stringify(a)} 거부(${ev && ev.reason})`);
      }
    },
  });
  assert.ok(seenScreens.has('map') && seenScreens.has('reward'));
});

test('계약 §0.4: 같은 시드·같은 정책 → 같은 최종 런(결정론)', () => {
  assertDeterministic(() => autoRun(easy, newRun(easy, { seed: 31337 })), { runs: 2 });
});

test('GDD §6.3 골드 경제: 자동 런의 골드는 항상 0 이상, 보상 골드는 kind 별 범위 안', () => {
  const ranges = { normal: [10, 18], elite: [25, 35], boss: [70, 90] };
  autoRun(easy, newRun(easy, { seed: 5150 }), {
    onStep: (prev, action, res) => {
      assert.ok(res.run.gold >= 0);
      if (prev.screen === 'battle' && res.run.screen === 'reward') {
        const rw = res.run.reward;
        const [lo, hi] = ranges[rw.kind];
        assert.ok(rw.gold >= lo && rw.gold <= hi, `${rw.kind} 골드 ${rw.gold}`);
        // 해석: reward.gold 는 굴린 골드만, 정예 유물 대체 골드 50 은 run.gold 에만 더한다(계약 §11.5-4).
        // 계약 §11.5-4: 정예·보스 모두 유물 후보가 없으면 대체 골드 50.
        const bonus = (rw.kind === 'elite' || rw.kind === 'boss') && rw.relics.length === 0 ? 50 : 0;
        assert.equal(res.run.gold, prev.gold + rw.gold + bonus);
      }
    },
  });
});
