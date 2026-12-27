// FX5: 해설 카드의 주체(누가 얻었나/맞았나) — 이벤트 target('player' | 적 instId, 계약 §8.12)에 맞는 개념·문구·스포트라이트 사각형.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { mockSession, regionOf, checkBatch } from '../helpers/explain_subject.js';
import { setMeasure } from '../../src/client/text.js';
import { conceptsFromEvents } from '../../src/client/explain/detect.js';
import { CONCEPT_BY_ID, conceptWithInfo, bodyOf, statusConceptId } from '../../src/client/explain/concepts.js';
import { battleTargets } from '../../src/client/explain/targets.js';
import { createExplainQueue } from '../../src/client/explain/logic.js';
import { createBattle, dispatch, legalActions } from '../../src/shared/battle.js';
import { makeSetup, makePouch } from '../helpers/battle_setup.js';

setMeasure((s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 11 : 6), 0));

const fakeState = (n = 1) => ({ hand: [], enemies: Array.from({ length: n }, (_, i) => ({ instId: `e${i}`, id: 'EN_x', alive: true, hp: 10, maxHp: 10, block: 0 })) });
const inter = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (rects, regions) => rects.length > 0 && rects.every((r) => regions.some((g) => inter(r, g)));
const bodyOfItem = (it) => bodyOf(conceptWithInfo(CONCEPT_BY_ID[it.id], it.info));

describe('주체 인식 감지(합성 이벤트)', () => {
  test('(a) 적 방어 → enemyBlock·subject enemy·instId, 내 방어 개념(block)은 뜨지 않는다', () => {
    const r = conceptsFromEvents([{ t: 'block', target: 'e1', delta: 6, value: 6 }]);
    assert.deepEqual(r, [{ id: 'enemyBlock', at: 'enemy', subject: 'enemy', instId: 'e1' }]);
  });
  test('(b) 내 방어 → block·subject player(instId 없음)', () => {
    assert.deepEqual(conceptsFromEvents([{ t: 'block', target: 'player', delta: 4, value: 4 }]), [{ id: 'block', at: 'player', subject: 'player' }]);
  });
  test('방어 소멸(delta<0)은 어느 쪽도 설명하지 않는다', () => {
    assert.deepEqual(conceptsFromEvents([{ t: 'block', target: 'e0', delta: -4, value: 0 }, { t: 'block', target: 'player', delta: -4, value: 0 }]), []);
  });
  test('방어 차단·회복도 쪽별로 구분한다', () => {
    const ids = (evs) => conceptsFromEvents(evs).map((x) => `${x.id}:${x.at}${x.instId ? `:${x.instId}` : ''}`);
    assert.deepEqual(ids([{ t: 'damage', target: 'player', blocked: 3, kind: 'attack' }]), ['blockHit:player']);
    assert.deepEqual(ids([{ t: 'damage', target: 'e2', blocked: 3, kind: 'attack' }]), [], '적이 막은 일은 별도 카드 없음(상대 방어도 카드가 설명)');
    assert.deepEqual(ids([{ t: 'heal', target: 'player', amount: 2 }]), ['heal:player']);
    assert.deepEqual(ids([{ t: 'heal', target: 'e0', amount: 2 }]), ['heal:enemy:e0']);
    const [h] = conceptsFromEvents([{ t: 'heal', target: 'e0', amount: 2 }]);
    assert.match(bodyOfItem(h), /상대의 회복.*상대가 잃은 체력/);
    assert.match(bodyOfItem(conceptsFromEvents([{ t: 'heal', target: 'player', amount: 2 }])[0]), /내 회복.*내가 잃은 체력/);
    assert.deepEqual(ids([{ t: 'heal', target: 'e0', amount: 0 }]), []);
  });
  test('(c) 상태이상 4방향: 문구 주어가 방향에 맞는다', () => {
    const one = (target, status) => { const [it] = conceptsFromEvents([{ t: 'status', target, status, delta: 2, value: 2 }]); return { it, body: bodyOfItem(it) }; };
    const a = one('player', 'vulnerable'); // 상대가 내게 건 디버프
    assert.equal(a.it.at, 'player');
    assert.match(a.body, /상대가 내게 건 취약/);
    const b = one('e0', 'vulnerable'); // 내가 상대에게 건 디버프
    assert.equal(b.it.at, 'enemy');
    assert.equal(b.it.instId, 'e0');
    assert.match(b.body, /내가 상대에게 건 취약/);
    assert.match(one('player', 'strength').body, /내가 얻은 힘/);
    assert.match(one('e0', 'strength').body, /상대가 얻은 힘/);
  });
  test('기절·단계 전환·확률 간섭은 적 instId 를 싣는다', () => {
    assert.equal(conceptsFromEvents([{ t: 'stunned', instId: 'e1' }])[0].instId, 'e1');
    assert.equal(conceptsFromEvents([{ t: 'phase', instId: 'e1', phase: 1 }])[0].instId, 'e1');
    assert.equal(conceptsFromEvents([{ t: 'intent', instId: 'e1', view: { vibe: true } }])[0].instId, 'e1');
  });
  test('큐는 subject·instId 를 보존한다', () => {
    const q = createExplainQueue({ getSettings: () => ({}) });
    q.offer(conceptsFromEvents([{ t: 'block', target: 'e1', delta: 3 }]), 5);
    assert.deepEqual(q.next(), { id: 'enemyBlock', at: 'enemy', ts: 5, subject: 'enemy', instId: 'e1' });
  });
  test('같은 사건에서 내 방어와 적 방어가 함께 나오면 두 카드가 각자 주체를 가진다', () => {
    const r = conceptsFromEvents([{ t: 'block', target: 'player', delta: 3 }, { t: 'block', target: 'e0', delta: 3 }]);
    assert.deepEqual(r.map((x) => [x.id, x.at]), [['block', 'player'], ['enemyBlock', 'enemy']]);
  });
});

describe('(d) 대상 사각형이 주체와 일치', () => {
  test('내 방어도 → 내 방어 배지(적 영역과 겹치지 않음), 적 방어도 → 그 적의 체력·방어 줄', () => {
    const S = mockSession(fakeState(3));
    const mine = battleTargets(S, CONCEPT_BY_ID.block.target, { at: 'player' });
    assert.ok(within(mine, regionOf(S, 'player')));
    for (const e of S.disp.enemies) assert.ok(!mine.some((r) => regionOf(S, 'enemy', e.instId).some((g) => inter(r, g))));
    for (const e of S.disp.enemies) {
      const rects = battleTargets(S, CONCEPT_BY_ID.enemyBlock.target, { at: 'enemy', instId: e.instId });
      assert.ok(within(rects, regionOf(S, 'enemy', e.instId)), e.instId);
      for (const o of S.disp.enemies.filter((x) => x.instId !== e.instId)) assert.ok(!rects.some((r) => regionOf(S, 'enemy', o.instId).some((g) => inter(r, g))), `${e.instId} 가 ${o.instId} 를 가리킴`);
      assert.ok(!rects.some((r) => regionOf(S, 'player').some((g) => inter(r, g))));
    }
  });
  test('상태이상: 내 쪽은 내 발밑, 적 쪽은 그 적 발밑', () => {
    const S = mockSession(fakeState(2));
    const st = CONCEPT_BY_ID[statusConceptId('weak')].target;
    assert.ok(within(battleTargets(S, st, { at: 'player' }), regionOf(S, 'player')));
    assert.ok(within(battleTargets(S, st, { at: 'enemy', instId: 'e1' }), regionOf(S, 'enemy', 'e1')));
    assert.ok(!within(battleTargets(S, st, { at: 'enemy', instId: 'e1' }), regionOf(S, 'enemy', 'e0')));
  });
  test('대상 적이 이미 사라졌으면 살아 있는 다른 적 영역으로 대체한다', () => {
    const S = mockSession(fakeState(2));
    S.disp.enemies[0].alive = false;
    const rects = battleTargets(S, CONCEPT_BY_ID.heal.target, { at: 'enemy', instId: 'zzz' });
    assert.ok(within(rects, regionOf(S, 'enemy', 'e1')));
    assert.ok(within(battleTargets(S, CONCEPT_BY_ID.heal.target, { at: 'player' }), regionOf(S, 'player')), '내 회복은 내 체력 막대');
  });
  test('개념별 대상 이름은 모두 targets.js 가 사각형으로 바꾼다(빈 목록 없음)', () => {
    const S = mockSession(fakeState(1));
    for (const c of Object.values(CONCEPT_BY_ID)) if (c.group !== 'run') assert.ok(battleTargets(S, c.target, { at: c.status ? 'player' : null }).length > 0, c.id);
  });
});

describe('실제 전투: 적이 방어·치유·상태이상을 쓰는 이벤트 → 카드 → 사각형', { skip: !hasRealContent() }, () => {
  const data = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}.json`, import.meta.url), 'utf8'));
  const usesOp = (e, op) => JSON.stringify(e).includes(`"op":"${op}"`);
  const run = async (enemyIds, want, maxTurns = 8) => {
    const content = await loadRealContent();
    let { state } = createBattle(content, makeSetup({ player: { hp: 9999, maxHp: 9999 }, pouch: makePouch(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), enemies: enemyIds }));
    const found = [];
    for (let i = 0; i < maxTurns * 3 && state.phase !== 'over'; i++) {
      const acts = legalActions(content, state);
      const a = acts.find((x) => x.type === 'toss') || acts.find((x) => x.type === 'cashout') || acts[0];
      const r = dispatch(content, state, a);
      state = r.state;
      const S = mockSession(state);
      const bad = checkBatch(S, r.events, content);
      assert.deepEqual(bad, [], `위반: ${bad.join(' / ')}`);
      for (const it of conceptsFromEvents(r.events, { content })) if (want(it)) found.push(it);
      if (found.length) break;
    }
    return found;
  };
  test('방어하는 적 → enemyBlock(적 영역)·내 block 카드 없음', async () => {
    const e = data('enemies').enemies.find((x) => usesOp(x, 'block') && !usesOp(x, 'summon'));
    assert.ok(e, '방어 적 데이터');
    const found = await run([e.id], (it) => it.id === 'enemyBlock' || it.id === 'block', 12);
    assert.ok(found.length > 0 && found.every((x) => x.id === 'enemyBlock'), JSON.stringify(found));
  });
  test('여러 적 중 방어하는 적의 instId 가 카드에 실린다', async () => {
    const d = data('enemies');
    const e = d.enemies.find((x) => usesOp(x, 'block') && !usesOp(x, 'summon'));
    const idle = d.enemies.find((x) => !usesOp(x, 'block') && !usesOp(x, 'summon') && !usesOp(x, 'heal'));
    const found = await run([idle.id, e.id, idle.id], (it) => it.id === 'enemyBlock', 14);
    assert.ok(found.length > 0, '적 방어 사건 없음');
    for (const it of found) assert.equal(it.instId, 'e1', JSON.stringify(it));
  });
});
