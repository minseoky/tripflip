// CX1: 이벤트 도감 — 발견 기록 왕복·합치기·옛 세이브 호환, 미발견 비노출, 선택 기록.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSave, validateSave, addCodex, mergeSaves, migrateSave, repairSave, checkMonotonic } from '../../src/shared/save.js';
import { buildCodex, eventRecap, CODEX_TABS } from '../../src/client/meta/model.js';
import { recordCodex } from '../../src/client/runscreens/flow.js';

// 이벤트 도감은 v2 이벤트 데이터(저주 이벤트 포함)를 쓴다 — 목록 조회만 필요해 최소 콘텐츠로 충분.
const EVENTS = JSON.parse(fs.readFileSync(new URL('../../data/v2/events.json', import.meta.url), 'utf8')).events;
const content = { listEvents: () => EVENTS, getEvent: (id) => EVENTS.find((e) => e.id === id) };
const fresh = (now = 1000) => createSave({ nick: 't', now });

test('새 세이브: 이벤트 탭은 비어 있고(총량 없음), 탭이 목록에 있다', () => {
  assert.ok(CODEX_TABS.some((t) => t.id === 'events'));
  assert.deepEqual(buildCodex(content, fresh(), 'events'), []);
});

test('발견한 이벤트만 목록에 나온다 — 저주 이벤트도 방문 전에는 없다', () => {
  let s = addCodex(fresh(), { events: ['EV_coin_well'], evPick: { EV_coin_well: 0 } });
  let list = buildCodex(content, s, 'events');
  assert.deepEqual(list.map((e) => e.id), ['EV_coin_well']);
  assert.equal(list.some((e) => e.id === 'EV_curse_shrine'), false);
  s = addCodex(s, { events: ['EV_curse_shrine'] });
  list = buildCodex(content, s, 'events');
  assert.deepEqual(list.map((e) => e.id).sort(), ['EV_coin_well', 'EV_curse_shrine']);
  assert.equal(list.find((e) => e.id === 'EV_curse_shrine').pick, null);
});

test('addCodex: 중복 방문은 한 번만, 선택은 가장 최근 값, 방문하지 않은 ID 의 선택은 버린다', () => {
  let s = addCodex(fresh(), { events: ['EV_coin_well'], evPick: { EV_coin_well: 0 } });
  s = addCodex(s, { events: ['EV_coin_well'], evPick: { EV_coin_well: 2, EV_zen_garden: 1 } });
  assert.deepEqual(s.codex.events, ['EV_coin_well']);
  assert.deepEqual(s.codex.evPick, { EV_coin_well: 2 });
  assert.equal(validateSave(s).ok, true);
});

test('검증: 옛 세이브(키 없음)는 유효, 잘못된 선택 번호·미방문 선택은 거부', () => {
  const old = fresh();
  delete old.codex.events; delete old.codex.evPick;
  assert.equal(validateSave(old).ok, true);
  assert.equal(validateSave(migrateSave(old)).ok, true);
  assert.deepEqual(buildCodex(content, old, 'events'), []);
  assert.deepEqual(addCodex(old, { events: ['EV_coin_well'] }).codex.events, ['EV_coin_well']);
  const bad = addCodex(fresh(), { events: ['EV_coin_well'] });
  bad.codex.evPick = { EV_coin_well: 12 };
  assert.equal(validateSave(bad).ok, false);
  bad.codex.evPick = { EV_zen_garden: 1 };
  assert.equal(validateSave(bad).ok, false);
  bad.codex.events = ['EV_coin_well', 'EV_coin_well'];
  bad.codex.evPick = {};
  assert.equal(validateSave(bad).ok, false);
});

test('합치기: 두 기기의 방문이 합집합, 같은 이벤트의 선택은 더 새 세이브 것', () => {
  const a = addCodex(fresh(1000), { events: ['EV_coin_well', 'EV_zen_garden'], evPick: { EV_coin_well: 0, EV_zen_garden: 1 } });
  const b = addCodex(fresh(2000), { events: ['EV_coin_well', 'EV_pawn_shop'], evPick: { EV_coin_well: 2 } });
  const m = mergeSaves(a, b);
  assert.deepEqual([...m.codex.events].sort(), ['EV_coin_well', 'EV_pawn_shop', 'EV_zen_garden']);
  assert.deepEqual(m.codex.evPick, { EV_coin_well: 2, EV_zen_garden: 1 });
  assert.equal(validateSave(m).ok, true);
  // 키가 없는 옛 세이브와도 합쳐진다
  const old = fresh(500); delete old.codex.events; delete old.codex.evPick;
  assert.deepEqual(mergeSaves(old, a).codex.events, a.codex.events);
});

test('왕복: JSON 직렬화·repairSave 후에도 그대로, 서버 단조성(방문 삭제 거부)', () => {
  const s = addCodex(fresh(), { events: ['EV_coin_well'], evPick: { EV_coin_well: 1 } });
  const back = repairSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.dropped, []);
  assert.deepEqual(back.save.codex.events, ['EV_coin_well']);
  assert.deepEqual(back.save.codex.evPick, { EV_coin_well: 1 });
  const removed = fresh();
  assert.equal(checkMonotonic(s, removed).ok, false);
  assert.equal(checkMonotonic(removed, s).ok, true);
});

test('recordCodex: eventStarted 로 방문 기록, eventChoice 는 선택 번호만 덧붙인다', () => {
  const got = [];
  const ctx = { content, state: { codex: (a) => got.push(a) } };
  recordCodex(ctx, [{ t: 'eventStarted', id: 'EV_coin_well' }]);
  assert.deepEqual(got[0].events, ['EV_coin_well']);
  recordCodex(ctx, [], { id: 'EV_coin_well', index: 2 });
  assert.deepEqual(got[1].events, ['EV_coin_well']);
  assert.deepEqual(got[1].evPick, { EV_coin_well: 2 });
});

test('eventRecap: 상황 한 줄 + 고른 선택지·결과, 기록 없으면 빈 문자열', () => {
  const ev = content.getEvent('EV_coin_well');
  const r = eventRecap(ev, 0);
  assert.equal(r.situation, ev.text[ev.text.length - 1]);
  assert.equal(r.pickLabel, ev.choices[0].label);
  assert.equal(r.result, ev.choices[0].resultText);
  const chance = eventRecap(ev, 1);
  const cz = ev.choices[1].chance;
  assert.equal(chance.result, `성공: ${cz.resultText} / 실패: ${cz.elseText}`);
  assert.deepEqual({ ...eventRecap(ev, null), situation: '' }, { situation: '', pickLabel: '', result: '' });
});
