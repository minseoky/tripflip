// runmap.js — 막 노드 맵 생성(계약서 §10, GDD §6.1, DATA_SCHEMA §9, 계약 §20 #22~#26).
// 정확한 난수 결과는 헬퍼의 mulberryNext(정본 mulberry32)로 계약의 소비 순서를 따라 손으로 재현한 것만 단언하고,
// 그 밖(맵 모양·인카운터)은 불변 조건 + 같은 입력 동일성 + 시드 20개 성질 유지로 단언한다.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureContent, FIXTURE_IDS, mulberryNext, assertNotMutated, assertJsonRoundTrip, assertDeterministic,
  hasRealContent, loadRealContent,
} from '../helpers/index.js';
import { generateMap, getNode, reachable } from '../../src/shared/runmap.js';
import { NODE_TYPES } from '../../src/shared/constants.js';

const SEEDS = Array.from({ length: 20 }, (_, i) => (i * 2654435761 + 977) >>> 0);
const WEAK_TEMPLATES = ['combatWeak', 'combatWeakOrEvent'];

let content; // 픽스처
let content2Elites; // 정예 조합 2개(EL_moon_rabbit, EL_sun_fox)
let contentManyEvents; // 이벤트 4개(그중 EV_act2_only 는 acts:[2])

function cloneEnemy(raw, fromId, newId) {
  const src = raw.enemies.enemies.find((e) => e.id === fromId);
  const e = structuredClone(src);
  e.id = newId;
  raw.enemies.enemies.push(e);
  return e;
}

function cloneEvent(raw, newId, extra = {}) {
  const ev = structuredClone(raw.events.events[0]);
  ev.id = newId;
  Object.assign(ev, extra);
  raw.events.events.push(ev);
}

before(async () => {
  content = await fixtureContent();
  content2Elites = await fixtureContent((raw) => {
    cloneEnemy(raw, 'EL_moon_rabbit', 'EL_sun_fox');
    for (const a of ['1', '2', '3', '4']) raw.enemies.encounters[a].elite = [['EL_moon_rabbit'], ['EL_sun_fox']];
  });
  contentManyEvents = await fixtureContent((raw) => {
    cloneEvent(raw, 'EV_second');
    cloneEvent(raw, 'EV_third');
    cloneEvent(raw, 'EV_act2_only', { acts: [2] });
  });
});

const gen = (c, opts) => generateMap(c, opts);
const rowNodes = (map, row) => map.nodes.filter((n) => n.row === row);
const nodeById = (map) => new Map(map.nodes.map((n) => [n.id, n]));

function stepN(state, n) {
  let s = state;
  const values = [];
  for (let i = 0; i < n; i++) {
    const r = mulberryNext(s);
    values.push(r.value);
    s = r.state;
  }
  return { state: s, values };
}

// 계약 §10 불변 조건 전부 — 위반 메시지 배열(빈 배열 = 통과).
function mapInvariants(c, map, { act, extraElite = false, seenEvents = [] } = {}) {
  const errs = [];
  const actDef = c.getAct(act);
  const enc = c.getEncounters(act);
  const byId = nodeById(map);
  const final = act === 4;
  if (map.act !== act) errs.push(`act ${map.act} != ${act}`);
  if (map.rows !== actDef.rows) errs.push(`rows ${map.rows} != ${actDef.rows}`);
  if (!enc.boss.includes(map.bossId)) errs.push(`bossId ${map.bossId} 가 보스 풀 밖`);
  // 정렬·ID 규칙
  const last = map.nodes[map.nodes.length - 1];
  if (!last || last.id !== 'boss') errs.push('보스가 마지막 노드가 아니다');
  for (let i = 0; i < map.nodes.length - 1; i++) {
    const a = map.nodes[i];
    const b = map.nodes[i + 1];
    if (b.id === 'boss') continue;
    if (a.row > b.row || (a.row === b.row && a.col >= b.col)) errs.push(`정렬 위반 ${a.id} → ${b.id}`);
  }
  if (byId.size !== map.nodes.length) errs.push('노드 ID 중복');
  for (const n of map.nodes) {
    if (n.id !== 'boss' && n.id !== `r${n.row}c${n.col}`) errs.push(`ID 형식 ${n.id}`);
    if (!NODE_TYPES.includes(n.type)) errs.push(`${n.id}: 타입 ${n.type}`);
    if (n.visited !== false) errs.push(`${n.id}: visited 초기값`);
    if (n.col < 0 || n.col > 2) errs.push(`${n.id}: col 범위`);
  }
  // 보스
  const boss = byId.get('boss');
  if (boss) {
    if (boss.type !== 'boss' || boss.row !== map.rows || boss.col !== 1) errs.push('보스 노드 위치/타입');
    if (JSON.stringify(boss.encounter) !== JSON.stringify([map.bossId])) errs.push('보스 encounter');
    if (boss.next.length !== 0) errs.push('보스 next 비어 있지 않음');
  }
  // 층당 노드 수
  const realRows = final ? map.rows - 1 : map.rows - 1;
  for (let r = 1; r <= realRows; r++) {
    const k = rowNodes(map, r).length;
    if (!final && (k < 1 || k > 3)) errs.push(`층 ${r}: 노드 ${k}`);
  }
  // 간선
  const incoming = new Map(map.nodes.map((n) => [n.id, 0]));
  for (const n of map.nodes) {
    if (n.id !== 'boss' && n.next.length < 1) errs.push(`${n.id}: next 없음`);
    const sorted = [...n.next].sort((x, y) => (byId.get(x)?.col ?? 0) - (byId.get(y)?.col ?? 0));
    if (JSON.stringify(sorted) !== JSON.stringify(n.next)) errs.push(`${n.id}: next 가 col 오름차순 아님`);
    if (new Set(n.next).size !== n.next.length) errs.push(`${n.id}: next 중복`);
    for (const id of n.next) {
      const m = byId.get(id);
      if (!m) {
        errs.push(`${n.id}: 없는 노드 ${id}`);
        continue;
      }
      incoming.set(id, incoming.get(id) + 1);
      if (m.id === 'boss') {
        if (!final && n.row !== map.rows - 1) errs.push(`${n.id}: 보스로 가는 간선이 마지막 층이 아님`);
      } else {
        if (m.row !== n.row + 1) errs.push(`${n.id}→${id}: 인접 층 아님`);
        if (Math.abs(m.col - n.col) > 1) errs.push(`${n.id}→${id}: |Δcol| > 1`);
      }
    }
  }
  for (const n of map.nodes) if (n.row >= 2 && incoming.get(n.id) < 1) errs.push(`${n.id}: 들어오는 간선 없음`);
  const startSet = new Set(map.start);
  for (const n of map.nodes) if (n.row === 1 && !startSet.has(n.id)) errs.push(`${n.id}: start 에 없음`);
  for (const id of map.start) if (byId.get(id)?.row !== 1) errs.push(`start ${id} 가 1층이 아님`);
  // 타입·내용
  const events = [];
  for (const n of map.nodes) {
    if (n.id === 'boss') continue;
    const tpl = actDef.rowTemplates[n.row - 1];
    const pool = WEAK_TEMPLATES.includes(tpl) ? enc.weak : enc.strong;
    if (n.type === 'combat') {
      if (!pool.some((e) => JSON.stringify(e) === JSON.stringify(n.encounter))) errs.push(`${n.id}: 전투 풀 밖 ${n.encounter}`);
      if (n.event !== null) errs.push(`${n.id}: combat 인데 event`);
    } else if (n.type === 'elite') {
      if (!enc.elite.some((e) => JSON.stringify(e) === JSON.stringify(n.encounter))) errs.push(`${n.id}: 정예 풀 밖`);
      if (n.event !== null) errs.push(`${n.id}: elite 인데 event`);
    } else if (n.type === 'event') {
      if (n.encounter !== null) errs.push(`${n.id}: event 인데 encounter`);
      if (typeof n.event !== 'string') errs.push(`${n.id}: event ID 없음`);
      else events.push(n.event);
    } else if (n.type === 'rest' || n.type === 'shop') {
      if (n.encounter !== null || n.event !== null) errs.push(`${n.id}: ${n.type} 에 내용`);
    } else errs.push(`${n.id}: 보스 외 boss 타입`);
  }
  if (new Set(events).size !== events.length) errs.push('이벤트 ID 중복');
  for (const e of events) if (seenEvents.includes(e)) errs.push(`seenEvents 의 ${e} 재등장`);
  const allowed = new Set(c.listEvents({ act }).map((e) => e.id));
  for (const e of events) if (!allowed.has(e)) errs.push(`막 ${act} 에 허용되지 않은 이벤트 ${e}`);
  // 템플릿 보장
  for (let r = 1; r <= map.rows - 1; r++) {
    const tpl = actDef.rowTemplates[r - 1];
    const ns = rowNodes(map, r);
    const cnt = (t) => ns.filter((n) => n.type === t).length;
    const only = (...ts) => ns.every((n) => ts.includes(n.type));
    switch (tpl) {
      case 'combatWeak':
        if (!only('combat')) errs.push(`층 ${r} combatWeak 위반`);
        break;
      case 'combatWeakOrEvent':
      case 'combatStrongOrEvent':
        if (!only('combat', 'event')) errs.push(`층 ${r} ${tpl} 위반`);
        break;
      case 'shopGuaranteed':
        if (cnt('shop') !== 1 || !only('shop', 'combat', 'event')) errs.push(`층 ${r} shopGuaranteed 위반`);
        break;
      case 'eliteGuaranteed':
        if (cnt('elite') !== 1 || !only('elite', 'combat')) errs.push(`층 ${r} eliteGuaranteed 위반`);
        break;
      case 'restGuaranteed': {
        const wantElite = extraElite && ns.length >= 2 ? 1 : 0;
        if (cnt('rest') !== 1 || cnt('elite') !== wantElite || !only('rest', 'elite', 'combat', 'event')) {
          errs.push(`층 ${r} restGuaranteed 위반(extraElite=${extraElite}, k=${ns.length})`);
        }
        break;
      }
      case 'shopOrRestOnly':
        if (!only('rest', 'shop')) errs.push(`층 ${r} shopOrRestOnly 위반`);
        if (ns.length === 1 && ns[0].type !== 'rest') errs.push(`층 ${r} k=1 인데 rest 아님(계약 §20 #23)`);
        if (ns.length >= 2 && (cnt('rest') < 1 || cnt('shop') < 1)) errs.push(`층 ${r} rest·shop 각 1 이상 위반`);
        break;
      case 'rest':
        if (!only('rest')) errs.push(`층 ${r} rest 위반`);
        break;
      case 'elite':
        if (!only('elite')) errs.push(`층 ${r} elite 위반`);
        break;
      default:
        errs.push(`알 수 없는 템플릿 ${tpl}`);
    }
  }
  // 도달성: 모든 노드는 start 에서 닿고 보스로 닿는다
  const seen = new Set(map.start);
  const stack = [...map.start];
  while (stack.length) {
    const n = byId.get(stack.pop());
    for (const id of n?.next ?? []) if (!seen.has(id)) seen.add(id), stack.push(id);
  }
  for (const n of map.nodes) if (!seen.has(n.id)) errs.push(`${n.id}: start 에서 도달 불가`);
  return errs;
}

// ---------------------------------------------------------------- 기본 모양(막 1~3)

test('계약 §10: generateMap 은 { map, rngState } 를 반환하고 rngState 는 uint32', () => {
  const res = gen(content, { act: 1, rngState: 12345 });
  assert.ok(res.map && typeof res.map === 'object');
  assert.ok(Number.isInteger(res.rngState) && res.rngState >= 0 && res.rngState <= 0xffffffff);
  assert.notEqual(res.rngState, 12345, 'map 스트림을 소비해야 한다');
});

test('GDD §6.1: 막 1 은 10층(보스 포함), rows = act.rows', () => {
  const { map } = gen(content, { act: 1, rngState: 1 });
  assert.equal(map.rows, 10);
  assert.equal(map.act, 1);
  assert.equal(Math.max(...map.nodes.map((n) => n.row)), 10);
});

test('계약 §10: 1층은 정확히 r1c0·r1c1·r1c2 이고 start 와 같다(경로 3개의 출발 열 0,1,2)', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    assert.deepEqual(map.start, ['r1c0', 'r1c1', 'r1c2']);
    assert.deepEqual(rowNodes(map, 1).map((n) => n.id), ['r1c0', 'r1c1', 'r1c2']);
  }
});

test('계약 §10: 보스 노드 = id "boss", row = rows, col 1, encounter [bossId], next []', () => {
  const { map } = gen(content, { act: 1, rngState: 99 });
  const boss = map.nodes[map.nodes.length - 1];
  assert.equal(boss.id, 'boss');
  assert.equal(boss.type, 'boss');
  assert.equal(boss.row, 10);
  assert.equal(boss.col, 1);
  assert.deepEqual(boss.encounter, [map.bossId]);
  assert.deepEqual(boss.next, []);
  assert.equal(boss.event, null);
  assert.equal(map.bossId, FIXTURE_IDS.boss);
});

test('계약 §10: 9층(rows−1) 모든 노드의 next 는 ["boss"]', () => {
  for (const s of SEEDS.slice(0, 8)) {
    const { map } = gen(content, { act: 1, rngState: s });
    for (const n of rowNodes(map, 9)) assert.deepEqual(n.next, ['boss'], n.id);
  }
});

test('계약 §10: 노드 키 모양 {id,row,col,type,next,encounter,event,visited} 이 모든 노드에 존재', () => {
  const { map } = gen(content, { act: 2, rngState: 7 });
  for (const n of map.nodes) {
    assert.deepEqual(Object.keys(n).sort(), ['col', 'encounter', 'event', 'id', 'next', 'row', 'type', 'visited'], n.id);
  }
  assert.deepEqual(Object.keys(map).sort(), ['act', 'bossId', 'nodes', 'rows', 'start']);
});

for (const act of [1, 2, 3]) {
  test(`계약 §10 불변 조건: 막 ${act}, 시드 20개 전부 통과`, () => {
    for (const s of SEEDS) {
      const { map } = gen(content, { act, rngState: s });
      assert.deepEqual(mapInvariants(content, map, { act }), [], `seed ${s}`);
    }
  });
}

test('GDD §6.1: 층당 노드 1~3, 총 노드 수 ≤ 9×3+1', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    for (let r = 1; r <= 9; r++) {
      const k = rowNodes(map, r).length;
      assert.ok(k >= 1 && k <= 3, `seed ${s} 층 ${r} k=${k}`);
    }
    assert.ok(map.nodes.length <= 28);
  }
});

test('계약 §10: 간선은 인접 층·|Δcol| ≤ 1, next 는 col 오름차순·중복 없음', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 3, rngState: s });
    const byId = nodeById(map);
    for (const n of map.nodes) {
      if (n.row >= 9) continue;
      const cols = n.next.map((id) => byId.get(id).col);
      assert.deepEqual(cols, [...cols].sort((a, b) => a - b));
      assert.equal(new Set(cols).size, cols.length);
      for (const id of n.next) {
        const m = byId.get(id);
        assert.equal(m.row, n.row + 1);
        assert.ok(Math.abs(m.col - n.col) <= 1);
      }
    }
  }
});

test('계약 §10: 2층 이상 모든 노드는 들어오는 간선 ≥ 1, 보스 외 모든 노드 next ≥ 1', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    const inc = new Set(map.nodes.flatMap((n) => n.next));
    for (const n of map.nodes) {
      if (n.row >= 2) assert.ok(inc.has(n.id), `seed ${s} ${n.id}`);
      if (n.id !== 'boss') assert.ok(n.next.length >= 1);
    }
  }
});

test('GDD §6.1: 여러 시드에서 맵 모양이 다양하다(모든 시드가 같은 노드 집합은 아님)', () => {
  const shapes = new Set(SEEDS.map((s) => gen(content, { act: 1, rngState: s }).map.nodes.map((n) => n.id).join()));
  assert.ok(shapes.size >= 5, `서로 다른 모양 ${shapes.size}개`);
});

// ---------------------------------------------------------------- 층 템플릿(GDD §6.1, 계약 §20 #22·#23)

test('GDD §6.1 1층: 전부 combat, encounter 는 약한 풀', () => {
  const weak = content.getEncounters(1).weak.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    for (const n of rowNodes(gen(content, { act: 1, rngState: s }).map, 1)) {
      assert.equal(n.type, 'combat');
      assert.ok(weak.includes(JSON.stringify(n.encounter)));
    }
  }
});

test('GDD §6.1 2층: combat(약한 풀) 또는 event 만', () => {
  const weak = content.getEncounters(1).weak.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    for (const n of rowNodes(gen(content, { act: 1, rngState: s }).map, 2)) {
      assert.ok(['combat', 'event'].includes(n.type));
      if (n.type === 'combat') assert.ok(weak.includes(JSON.stringify(n.encounter)));
    }
  }
});

test('GDD §6.1 3·8층(shopGuaranteed): 상점 정확히 1, 나머지 combat(강한 풀)/event', () => {
  const strong = content.getEncounters(1).strong.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    for (const r of [3, 8]) {
      const ns = rowNodes(map, r);
      assert.equal(ns.filter((n) => n.type === 'shop').length, 1, `seed ${s} 층 ${r}`);
      for (const n of ns) {
        assert.ok(['shop', 'combat', 'event'].includes(n.type));
        if (n.type === 'combat') assert.ok(strong.includes(JSON.stringify(n.encounter)));
      }
    }
  }
});

test('GDD §6.1 4·7층(eliteGuaranteed): 정예 정확히 1, 나머지 combat(계약 §20 #22: 7층도 이벤트 없음)', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    for (const r of [4, 7]) {
      const ns = rowNodes(map, r);
      assert.equal(ns.filter((n) => n.type === 'elite').length, 1);
      assert.ok(ns.every((n) => n.type === 'elite' || n.type === 'combat'), `seed ${s} 층 ${r}`);
    }
  }
});

test('GDD §6.1 5층(restGuaranteed, extraElite 없음): 휴식 정확히 1, 정예 없음', () => {
  for (const s of SEEDS) {
    const ns = rowNodes(gen(content, { act: 1, rngState: s }).map, 5);
    assert.equal(ns.filter((n) => n.type === 'rest').length, 1);
    assert.equal(ns.filter((n) => n.type === 'elite').length, 0);
    assert.ok(ns.every((n) => ['rest', 'combat', 'event'].includes(n.type)));
  }
});

test('GDD §6.5 도즈 2 / 계약 §20 #24: extraElite 면 5층 k≥2 일 때 정예 정확히 1, k=1 이면 휴식만', () => {
  let sawK2 = false;
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s, extraElite: true });
    const ns = rowNodes(map, 5);
    assert.equal(ns.filter((n) => n.type === 'rest').length, 1);
    if (ns.length >= 2) {
      sawK2 = true;
      assert.equal(ns.filter((n) => n.type === 'elite').length, 1, `seed ${s}`);
    } else assert.equal(ns[0].type, 'rest');
    assert.deepEqual(mapInvariants(content, map, { act: 1, extraElite: true }), []);
  }
  assert.ok(sawK2, '시드 20개 중 5층 k≥2 인 맵이 있어야 한다');
});

test('GDD §6.1 6층(combatStrongOrEvent): combat(강한 풀)/event 만', () => {
  const strong = content.getEncounters(2).strong.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    for (const n of rowNodes(gen(content, { act: 2, rngState: s }).map, 6)) {
      assert.ok(['combat', 'event'].includes(n.type));
      if (n.type === 'combat') assert.ok(strong.includes(JSON.stringify(n.encounter)));
    }
  }
});

test('GDD §6.1 9층(shopOrRestOnly) / 계약 §20 #23: rest·shop 만, k=1 → rest, k≥2 → 각 ≥1', () => {
  for (const s of SEEDS) {
    const ns = rowNodes(gen(content, { act: 1, rngState: s }).map, 9);
    assert.ok(ns.every((n) => n.type === 'rest' || n.type === 'shop'));
    if (ns.length === 1) assert.equal(ns[0].type, 'rest');
    else {
      assert.ok(ns.some((n) => n.type === 'rest'), `seed ${s}`);
      assert.ok(ns.some((n) => n.type === 'shop'), `seed ${s}`);
    }
  }
});

test('계약 §10 3단계: 정예 encounter 는 막 정예 풀의 조합', () => {
  const elite = content.getEncounters(1).elite.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    for (const n of gen(content, { act: 1, rngState: s }).map.nodes.filter((x) => x.type === 'elite')) {
      assert.ok(elite.includes(JSON.stringify(n.encounter)));
    }
  }
});

// ---------------------------------------------------------------- 이벤트(GDD §6.1 재등장 금지, 계약 §20 #26)

test('계약 §20 #26: 이벤트가 1종뿐이면 맵 전체에 이벤트 노드는 최대 1개(나머지는 전투로)', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s });
    const ev = map.nodes.filter((n) => n.type === 'event');
    assert.ok(ev.length <= 1, `seed ${s}: ${ev.length}`);
    for (const n of ev) assert.equal(n.event, 'EV_street_flipper');
  }
});

test('계약 §10: seenEvents 의 이벤트는 등장하지 않는다(유일 이벤트가 seen 이면 이벤트 노드 0)', () => {
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s, seenEvents: ['EV_street_flipper'] });
    assert.equal(map.nodes.filter((n) => n.type === 'event').length, 0, `seed ${s}`);
    assert.deepEqual(mapInvariants(content, map, { act: 1, seenEvents: ['EV_street_flipper'] }), []);
  }
});

test('계약 §10: 여러 이벤트 — 맵 안 이벤트 ID 중복 없음, seenEvents 와 교집합 없음', () => {
  const seen = ['EV_second'];
  let total = 0;
  for (const s of SEEDS) {
    const { map } = gen(contentManyEvents, { act: 1, rngState: s, seenEvents: seen });
    const ids = map.nodes.filter((n) => n.type === 'event').map((n) => n.event);
    total += ids.length;
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!ids.includes('EV_second'));
    assert.deepEqual(mapInvariants(contentManyEvents, map, { act: 1, seenEvents: seen }), [], `seed ${s}`);
  }
  assert.ok(total > 0, '시드 20개에서 이벤트 노드가 한 번은 나와야 한다');
});

test('계약 §4.4 listEvents: acts:[2] 이벤트는 막 1 맵에 나오지 않고 막 2 맵에는 나올 수 있다', () => {
  let inAct2 = 0;
  for (const s of SEEDS) {
    const m1 = gen(contentManyEvents, { act: 1, rngState: s }).map;
    assert.ok(!m1.nodes.some((n) => n.event === 'EV_act2_only'), `seed ${s}`);
    const m2 = gen(contentManyEvents, { act: 2, rngState: s }).map;
    if (m2.nodes.some((n) => n.event === 'EV_act2_only')) inAct2++;
  }
  assert.ok(inAct2 > 0, '막 2 맵 20개 중 한 번은 EV_act2_only 가 나와야 한다');
});

test('계약 §20 #26: 이벤트가 소진되면 combatWeakOrEvent 층의 전환 노드는 약한 풀 전투', () => {
  const weak = content.getEncounters(1).weak.map((e) => JSON.stringify(e));
  for (const s of SEEDS) {
    const { map } = gen(content, { act: 1, rngState: s, seenEvents: ['EV_street_flipper'] });
    for (const n of rowNodes(map, 2)) {
      assert.equal(n.type, 'combat');
      assert.ok(weak.includes(JSON.stringify(n.encounter)));
    }
  }
});

// ---------------------------------------------------------------- 정예 중복 금지

test('GDD §6.1 정예 막 내 중복 금지: 조합이 2개면 4층·7층 정예는 서로 다르다', () => {
  for (const s of SEEDS) {
    const { map } = gen(content2Elites, { act: 1, rngState: s });
    const elites = map.nodes.filter((n) => n.type === 'elite').map((n) => n.encounter.join(','));
    assert.equal(elites.length, 2);
    assert.notEqual(elites[0], elites[1], `seed ${s}`);
  }
});

test('계약 §10: seenElites 에 있는 조합은 피한다(첫 정예 = 안 쓴 조합)', () => {
  for (const s of SEEDS) {
    const { map } = gen(content2Elites, { act: 1, rngState: s, seenElites: ['EL_moon_rabbit'] });
    const first = map.nodes.find((n) => n.type === 'elite');
    assert.deepEqual(first.encounter, ['EL_sun_fox'], `seed ${s}`);
  }
});

test('계약 §10: 안 쓴 정예 조합이 없으면 전체에서 고른다(정예 노드는 항상 채워짐)', () => {
  for (const s of SEEDS.slice(0, 10)) {
    const { map } = gen(content, { act: 1, rngState: s, seenElites: ['EL_moon_rabbit'] });
    const elites = map.nodes.filter((n) => n.type === 'elite');
    assert.equal(elites.length, 2);
    for (const n of elites) assert.deepEqual(n.encounter, ['EL_moon_rabbit']);
  }
});

// ---------------------------------------------------------------- 결정론·불변성·직렬화

test('계약 §0.4: 같은 입력 → 깊은 비교로 같은 map·rngState', () => {
  for (const act of [1, 2, 3, 4]) {
    assertDeterministic(() => gen(content, { act, rngState: 424242, seenEvents: [], seenElites: [] }), { runs: 3, label: `act ${act}` });
  }
});

test('계약 §0.4: rngState 가 다르면 맵이 달라진다(시드 20개 중 서로 다른 결과 다수)', () => {
  const hashes = new Set(SEEDS.map((s) => JSON.stringify(gen(content, { act: 1, rngState: s }).map)));
  assert.ok(hashes.size >= 15, `${hashes.size}`);
});

test('계약 §0.5: generateMap 은 seenEvents·seenElites·flags 입력 배열을 변경하지 않는다', () => {
  const opts = { act: 1, rngState: 5, extraElite: true, seenEvents: ['EV_second'], seenElites: ['EL_moon_rabbit'], flags: ['x_flag'] };
  assertNotMutated(opts, (o) => gen(contentManyEvents, o));
});

test('계약 §0.5: 맵은 JSON 직렬화 가능(왕복 동일)', () => {
  for (const act of [1, 4]) assertJsonRoundTrip(gen(content, { act, rngState: 31337 }).map, `act ${act}`);
});

test('계약 §10: 반환 rngState 는 입력 상태에서 mulberry32 를 N 번 진행한 값(map 스트림만 순차 소비), N ≥ 경로 24 + 내용 pick + 보스 1', () => {
  for (const s of SEEDS.slice(0, 6)) {
    const { map, rngState } = gen(content, { act: 1, rngState: s });
    let st = s >>> 0;
    let n = 0;
    while (st !== rngState && n < 2000) {
      st = mulberryNext(st).state;
      n++;
    }
    assert.equal(st, rngState, `seed ${s}: 2000 스텝 안에 도달하지 못했다`);
    const picks = map.nodes.filter((x) => ['combat', 'elite', 'event'].includes(x.type)).length;
    // 경로: 3 경로 × 2~9층 8회 이상(재시도 제외), 내용: combat/elite/event 노드마다 pick 1 이상, 보스 1
    assert.ok(n >= 24 + picks + 1, `seed ${s}: N=${n} < ${24 + picks + 1}`);
  }
});

// ---------------------------------------------------------------- 정확한 소비 순서(헬퍼 mulberryNext 로 손 재현)

test('계약 §10 1단계: 경로 = p=0,1,2 순 랜덤 워크(d = int(−1,1) = −1+floor(v×3), 범위 밖이면 다시) — 노드·간선 일치', () => {
  for (const s of SEEDS.slice(0, 8)) {
    let st = s >>> 0;
    const next = () => {
      const r = mulberryNext(st);
      st = r.state;
      return r.value;
    };
    const nodes = new Set();
    const edges = new Set();
    for (let p = 0; p < 3; p++) {
      let col = p;
      nodes.add(`r1c${col}`);
      for (let row = 2; row <= 9; row++) {
        let d;
        do d = -1 + Math.floor(next() * 3);
        while (col + d < 0 || col + d > 2);
        edges.add(`r${row - 1}c${col}>r${row}c${col + d}`);
        col += d;
        nodes.add(`r${row}c${col}`);
      }
    }
    const { map } = gen(content, { act: 1, rngState: s });
    const gotNodes = new Set(map.nodes.filter((n) => n.id !== 'boss').map((n) => n.id));
    const gotEdges = new Set(map.nodes.filter((n) => n.row <= 8).flatMap((n) => n.next.map((m) => `${n.id}>${m}`)));
    assert.deepEqual([...gotNodes].sort(), [...nodes].sort(), `seed ${s} 노드`);
    assert.deepEqual([...gotEdges].sort(), [...edges].sort(), `seed ${s} 간선`);

    // 2단계 2층(combatWeakOrEvent): 경로 소비 직후, 1층은 호출 없음, 2층 노드마다 pct() < 40 → event.
    // 3단계에서 (row,col) 순 첫 event 노드가 유일 이벤트 EV_street_flipper 를 받고, 나머지 event 는 combat 으로 바뀐다.
    const row2 = [...nodes].filter((id) => id.startsWith('r2c')).sort();
    const wantEvent = row2.filter(() => Math.floor(next() * 100) < 40);
    const got2 = rowNodes(map, 2);
    for (const n of got2) {
      if (wantEvent.length && n.id === wantEvent[0]) {
        assert.equal(n.type, 'event', `seed ${s} ${n.id}`);
        assert.equal(n.event, 'EV_street_flipper');
      } else assert.equal(n.type, 'combat', `seed ${s} ${n.id}`);
    }
  }
});

// ---------------------------------------------------------------- 최종막(act 4, 계약 §20 #25)

test('계약 §20 #25: 최종막 = r1c1(rest) → r2c1(elite) → boss, rows 3, start ["r1c1"]', () => {
  const { map } = gen(content, { act: 4, rngState: 777 });
  assert.equal(map.rows, 3);
  assert.equal(map.act, 4);
  assert.deepEqual(map.start, ['r1c1']);
  assert.deepEqual(map.nodes.map((n) => n.id), ['r1c1', 'r2c1', 'boss']);
  const [r1, r2, boss] = map.nodes;
  assert.equal(r1.type, 'rest');
  assert.deepEqual(r1.next, ['r2c1']);
  assert.equal(r1.encounter, null);
  assert.equal(r2.type, 'elite');
  assert.deepEqual(r2.encounter, ['EL_moon_rabbit']);
  assert.deepEqual(r2.next, ['boss']);
  assert.equal(boss.row, 3);
  assert.equal(boss.col, 1);
  assert.deepEqual(boss.encounter, ['BOSS_the_house']);
  assert.equal(map.bossId, 'BOSS_the_house');
});

test('계약 §10 최종막: 경로 rng 없음 — 정예 pick 1 + 보스 pick 1 = 정확히 2회 소비', () => {
  for (const s of SEEDS.slice(0, 5)) {
    const { rngState } = gen(content, { act: 4, rngState: s });
    assert.equal(rngState, stepN(s >>> 0, 2).state, `seed ${s}`);
  }
});

test('계약 §20 #25: flags 에 skip_final_elite 면 r2c1 없음, r1c1.next = ["boss"], rows 3, 소비 1회(보스 pick)', () => {
  const s = 4242;
  const { map, rngState } = gen(content, { act: 4, rngState: s, flags: ['skip_final_elite'] });
  assert.equal(map.rows, 3);
  assert.deepEqual(map.nodes.map((n) => n.id), ['r1c1', 'boss']);
  assert.deepEqual(map.nodes[0].next, ['boss']);
  assert.equal(map.nodes[0].type, 'rest');
  assert.equal(rngState, stepN(s, 1).state);
});

test('계약 §10 최종막: 정예 조합 2개면 정예 pick 이 첫 난수로 결정(v<0.5 → 첫 조합)', () => {
  for (const s of SEEDS.slice(0, 8)) {
    const v = mulberryNext(s >>> 0).value;
    const want = content2Elites.getEncounters(4).elite[Math.floor(v * 2)];
    const { map } = gen(content2Elites, { act: 4, rngState: s });
    assert.deepEqual(getNode(map, 'r2c1').encounter, want, `seed ${s}`);
  }
});

test('계약 §10 4단계: 보스는 후보 1개여도 pick 1회 소비 — 최종막 정예·보스 순서(seenElites 무관 소비 수 동일)', () => {
  const s = 1001;
  const a = gen(content, { act: 4, rngState: s });
  const b = gen(content, { act: 4, rngState: s, seenElites: ['EL_moon_rabbit'] });
  assert.equal(a.rngState, b.rngState);
  assert.deepEqual(a.map, b.map);
});

// ---------------------------------------------------------------- getNode / reachable

test('계약 §10 getNode: 노드 반환, 없는 ID → UNKNOWN_ID', () => {
  const { map } = gen(content, { act: 1, rngState: 3 });
  assert.deepEqual(getNode(map, 'r1c0'), map.nodes[0]);
  assert.equal(getNode(map, 'boss').type, 'boss');
  assert.throws(() => getNode(map, 'r99c9'), { code: 'UNKNOWN_ID' });
});

test('계약 §10 reachable: null → start, 노드 → 그 next, 보스 → []', () => {
  const { map } = gen(content, { act: 1, rngState: 3 });
  assert.deepEqual(reachable(map, null), map.start);
  const n = getNode(map, 'r1c2');
  assert.deepEqual(reachable(map, 'r1c2'), n.next);
  assert.deepEqual(reachable(map, 'boss'), []);
  for (const id of rowNodes(map, 9).map((x) => x.id)) assert.deepEqual(reachable(map, id), ['boss']);
});

test('계약 §0.5: getNode·reachable 은 맵을 변경하지 않는다', () => {
  const { map } = gen(content, { act: 2, rngState: 8 });
  assertNotMutated(map, (m) => [getNode(m, 'r1c1'), reachable(m, null), reachable(m, 'r1c0')]);
});

// ---------------------------------------------------------------- 오류

test('계약 §0.3: 없는 막(act 5) → UNKNOWN_ID', () => {
  assert.throws(() => gen(content, { act: 5, rngState: 1 }), { code: 'UNKNOWN_ID' });
});

test('계약 §3: rngState 가 정수가 아니면 BAD_ARG', () => {
  assert.throws(() => gen(content, { act: 1, rngState: 'abc' }), { code: 'BAD_ARG' });
  assert.throws(() => gen(content, { act: 1, rngState: 1.5 }), { code: 'BAD_ARG' });
});

// ---------------------------------------------------------------- 실제 콘텐츠(있을 때만)

test('실제 data: 막 1~3 각 시드 5개 맵이 불변 조건을 만족, 막 4 는 3층', { skip: !hasRealContent() }, async () => {
  const real = await loadRealContent();
  for (const act of [1, 2, 3]) {
    for (const s of SEEDS.slice(0, 5)) {
      const { map } = generateMap(real, { act, rngState: s });
      assert.equal(map.rows, real.getAct(act).rows);
      assert.deepEqual(mapInvariants(real, map, { act }), [], `act ${act} seed ${s}`);
    }
  }
  const { map } = generateMap(real, { act: 4, rngState: 9 });
  assert.equal(map.rows, 3);
  assert.equal(map.nodes[map.nodes.length - 1].id, 'boss');
});

test('실제 data: 막 1~3 맵 하나에서 이벤트가 재등장하지 않고 extraElite 5층 정예 보장', { skip: !hasRealContent() }, async () => {
  const real = await loadRealContent();
  for (const s of SEEDS.slice(0, 5)) {
    const { map } = generateMap(real, { act: 1, rngState: s, extraElite: true });
    assert.deepEqual(mapInvariants(real, map, { act: 1, extraElite: true }), [], `seed ${s}`);
  }
});
