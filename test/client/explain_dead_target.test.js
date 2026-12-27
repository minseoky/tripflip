// FX8: 사건이 일어난 적이 카드가 뜨기 전에 죽었을 때 — 카드가 "다음 적" 을 가리키지 않고 과거형 일반 설명(상태이상) 또는 폐기(그 외)가 된다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { mockSession, regionOf } from '../helpers/explain_subject.js';
import { setMeasure } from '../../src/client/text.js';
import { conceptsFromEvents } from '../../src/client/explain/detect.js';
import { CONCEPT_BY_ID, conceptWithInfo, bodyOf, statusConceptId, sentencesOf } from '../../src/client/explain/concepts.js';
import { battleTargets, resolveDeadSubject } from '../../src/client/explain/targets.js';
import { createExplainQueue } from '../../src/client/explain/logic.js';
import { createBattle, dispatch, legalActions } from '../../src/shared/battle.js';
import { makeSetup, makePouch } from '../helpers/battle_setup.js';

setMeasure((s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 11 : 6), 0));

const fakeState = (n, dead = []) => ({ hand: [], enemies: Array.from({ length: n }, (_, i) => ({ instId: `e${i}`, id: 'EN_x', alive: !dead.includes(`e${i}`), hp: 10, maxHp: 10, block: 0 })) });
const inter = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const markedOn = (target) => conceptsFromEvents([{ t: 'status', target, status: 'marked', delta: 2, value: 2 }])[0];
const noOtherEnemy = (S, rects, deadId) => S.disp.enemies.filter((e) => e.instId !== deadId).every((e) => !rects.some((r) => regionOf(S, 'enemy', e.instId).some((g) => inter(r, g))));

describe('대상이 죽은 뒤의 해설 카드', () => {
  test('(a) 죽은 적에게 건 표적 카드는 다음 적을 가리키지 않는다(사각형 없음)', () => {
    const S = mockSession(fakeState(3, ['e0']));
    const it = markedOn('e0');
    assert.deepEqual(battleTargets(S, CONCEPT_BY_ID[it.id].target, it), []);
    const r = resolveDeadSubject(S, it);
    assert.deepEqual(battleTargets(S, CONCEPT_BY_ID[r.id].target, r), []);
    assert.equal(r.instId, 'e0');
  });
  test('(b) 상태이상은 과거형 일반 설명으로 바뀐다(2~3문장·표적 정의 유지)', () => {
    const S = mockSession(fakeState(2, ['e0']));
    const r = resolveDeadSubject(S, markedOn('e0'));
    const c = conceptWithInfo(CONCEPT_BY_ID[r.id], r.info);
    assert.match(c.what, /표적.*처치/);
    assert.match(bodyOf(c), /쓰러지면서.*사라진/);
    assert.match(bodyOf(c), /받는 공격 1타마다/);
    const n = sentencesOf(c).length;
    assert.ok(n >= 2 && n <= 3, String(n));
  });
  test('살아 있는 대상·내 쪽·없는 instId 는 그대로, 적 방어·회복·확률 간섭·단계는 죽으면 폐기', () => {
    const S = mockSession(fakeState(2, ['e0']));
    const live = markedOn('e1');
    assert.equal(resolveDeadSubject(S, live), live);
    const mine = conceptsFromEvents([{ t: 'status', target: 'player', status: 'marked', delta: 1 }])[0];
    assert.equal(resolveDeadSubject(S, mine), mine);
    const ghost = { id: 'heal', at: 'enemy', subject: 'enemy', instId: 'zzz' };
    assert.equal(resolveDeadSubject(S, ghost), ghost);
    for (const evs of [[{ t: 'block', target: 'e0', delta: 4 }], [{ t: 'heal', target: 'e0', amount: 2 }], [{ t: 'intent', instId: 'e0', view: { vibe: true } }], [{ t: 'phase', instId: 'e0', phase: 1 }]]) {
      const [x] = conceptsFromEvents(evs);
      assert.equal(resolveDeadSubject(S, x), null, x.id);
    }
  });
  test('큐: 대기 중에 대상이 죽으면 폐기분은 장수·본 기록에 넣지 않고 다음 카드로 넘어간다', () => {
    const S = mockSession(fakeState(2, ['e0']));
    const q = createExplainQueue({ getSettings: () => ({}), max: 3 });
    q.offer([...conceptsFromEvents([{ t: 'block', target: 'e0', delta: 4 }]), markedOn('e0'), ...conceptsFromEvents([{ t: 'heal', target: 'e1', amount: 1 }])], 1);
    const got = [];
    for (let it; (it = q.next((x) => resolveDeadSubject(S, x))); ) got.push(it);
    assert.deepEqual(got.map((x) => x.id), [statusConceptId('marked'), 'heal'].sort((a, b) => CONCEPT_BY_ID[a].prio - CONCEPT_BY_ID[b].prio));
    assert.ok(got.find((x) => x.id === 'stMarked').info.dead);
    assert.equal(q.shown, 2);
  });
  test('보스+졸개·소환 적: 죽은 졸개의 카드가 보스나 다른 졸개를 가리키지 않는다', () => {
    for (const dead of [['e1'], ['e2'], ['e1', 'e2']]) {
      const S = mockSession(fakeState(4, dead));
      for (const id of dead) {
        const r = resolveDeadSubject(S, markedOn(id));
        const rects = battleTargets(S, CONCEPT_BY_ID[r.id].target, r);
        assert.ok(noOtherEnemy(S, rects, id) && rects.length === 0, `${dead}/${id}`);
      }
    }
  });
  test('전부 죽은 전투 끝(마지막 적 처치)에도 대상 없는 카드가 된다', () => {
    const S = mockSession(fakeState(1, ['e0']));
    const r = resolveDeadSubject(S, markedOn('e0'));
    assert.ok(r && r.dead);
    assert.deepEqual(battleTargets(S, CONCEPT_BY_ID[r.id].target, r), []);
  });
});

describe('(c) 전투 시나리오(시드 고정): 표적 걸고 처치', { skip: !hasRealContent() }, () => {
  test('첫 적을 처치한 뒤 표적 카드의 사각형이 살아 있는 다음 적과 겹치지 않는다', async () => {
    const content = await loadRealContent();
    let { state } = createBattle(content, makeSetup({ seed: 4242, player: { hp: 99999, maxHp: 99999 }, pouch: makePouch(Array(5).fill('BAS_jab')), enemies: ['EN_slime_slot', 'EN_slime_slot', 'EN_slime_slot'] }));
    let victim = null;
    for (let i = 0; i < 400 && state.phase !== 'over' && !victim; i++) {
      const acts = legalActions(content, state);
      const a = acts.find((x) => x.type === 'toss') || acts.find((x) => x.type === 'cashout') || acts[0];
      const r = dispatch(content, state, a);
      state = r.state;
      const d = r.events.find((e) => e.t === 'death');
      if (d && state.enemies.some((e) => e.alive !== false)) victim = d.target;
    }
    assert.ok(victim, '시드 4242 에서 도중 처치가 일어나야 한다');
    const S = mockSession(state);
    const it = markedOn(victim); // 표적을 걸어 둔 사건이 큐에서 기다리다 사망 뒤에 뜬 상황
    const r = resolveDeadSubject(S, it);
    const rects = battleTargets(S, CONCEPT_BY_ID[r.id].target, r);
    assert.ok(noOtherEnemy(S, rects, victim));
    assert.ok(S.disp.enemies.some((e) => e.alive));
  });
});
