// CHAR2: 글림의 전투 시작 축복 1 은 첫 실전 전투 첫 턴에 개념 힌트 「축복」 한 줄로 반드시 알려진다.
// 튜토리얼은 유물 없이(relics: []) 돌아 축복이 없으므로, 첫 실전 전투가 첫 기회다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { battleRun } from '../helpers/c1_v2.js';
import { createSchedule, triggersFromEvents, hintSeen } from '../../src/client/explain/schedule.js';
import { createHintQueue, startEventsOf, seenPatchAll, hintLine, battleNoOf } from '../../src/client/battle/v2/hints.js';
import { TUT_SPECIES } from '../../src/client/tutorial/v2/scenario.js';

const doc = JSON.parse(readFileSync(new URL('../../data/v2/concepts_schedule.json', import.meta.url), 'utf8'));
const kws = JSON.parse(readFileSync(new URL('../../data/v2/keywords.json', import.meta.url), 'utf8'));
const kwList = Array.isArray(kws) ? kws : kws.keywords;
const sc = createSchedule(doc);
const mkQueue = (settings = {}) => createHintQueue({ schedule: sc, getSettings: () => settings, kwOf: (id) => kwList.find((k) => k.id === id), onSeen: () => {} });

describe('글림 첫 실전 전투: 축복 힌트', () => {
  test('엔진: 글림은 전투 시작에 축복 1(시작 유물), 다른 종족은 없다', () => {
    const g = battleRun({ species: 'SP_glim' });
    assert.equal(g.battle.player.statuses.blessed, 1);
    assert.equal(g.battle.turn, 1);
    for (const sp of ['SP_moog', 'SP_carapace', 'SP_zizi']) assert.ok(!battleRun({ species: sp }).battle.player.statuses.blessed, sp);
  });

  test('startEventsOf: 시작 상태에서 status 사건을 만든다 → trigger status:blessed', () => {
    const { battle } = battleRun({ species: 'SP_glim' });
    const evs = startEventsOf(battle);
    assert.ok(triggersFromEvents(evs).includes('status:blessed'));
    assert.deepEqual(startEventsOf({ player: { statuses: {} } }), []);
    assert.deepEqual(startEventsOf(null), []);
  });

  test('새 프로필의 첫 실전 전투: 첫 턴에 「축복」 힌트가 큐 머리에 오른다(1회)', () => {
    const { battle } = battleRun({ species: 'SP_glim' });
    const q = mkQueue({});
    assert.ok(q.offer(startEventsOf(battle)) >= 1);
    const head = q.head();
    assert.equal(head.id, 'blessed');
    assert.equal(head.text, hintLine(kwList.find((k) => k.id === 'blessed')));
    assert.match(head.text, /^「축복」 /);
    // 같은 전투에서 같은 사건을 또 받아도 중복 없음
    assert.equal(q.offer(startEventsOf(battle)), 0);
  });

  test('본 뒤에는 다시 안 뜬다 · 다른 종족의 첫 전투에는 안 뜬다', () => {
    const { battle } = battleRun({ species: 'SP_glim' });
    const seen = seenPatchAll({}, ['blessed']);
    assert.ok(hintSeen(seen, 'blessed'));
    assert.equal(mkQueue(seen).offer(startEventsOf(battle)), 0);
    const moog = battleRun({ species: 'SP_moog' }).battle;
    assert.equal(mkQueue({}).offer(startEventsOf(moog)), 0);
  });

  test('튜토리얼(글림)은 축복 없이 돌고 힌트를 소비하지 않는다', async () => {
    assert.equal(TUT_SPECIES, 'SP_glim');
    const { buildTutorialRun } = await import('../../src/client/tutorial/v2/scenario.js').catch(() => ({}));
    if (typeof buildTutorialRun === 'function') {
      const r = buildTutorialRun();
      assert.deepEqual(r.relics || r.run?.relics || [], []);
    }
    const scen = readFileSync(new URL('../../src/client/tutorial/v2/scenario.js', import.meta.url), 'utf8');
    assert.match(scen, /relics:\s*\[\]/);
  });

  test('키워드 「축복」: 힌트가 한 번 그려지면(봄 기록) 첫 전투 키워드 게이트가 열린다', () => {
    const gate = (settings) => (id) => { const c = sc.get(id); return !c || c.stage === 'core' || hintSeen(settings, id); };
    assert.equal(gate({})('blessed'), false, '아직 안 봄 — 첫 전투 설명 패널은 핵심 개념만');
    const after = seenPatchAll({}, ['blessed']);
    assert.equal(gate(after)('blessed'), true);
    assert.equal(battleNoOf({}), 1);
    const kw = kwList.find((k) => k.id === 'blessed');
    assert.ok(kw && kw.short && /축복/.test(kw.name));
  });
});
