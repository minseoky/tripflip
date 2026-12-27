// K2 전투 표시 모델(src/client/battle/model.js): 이벤트 로그를 한 개씩 반영하면 엔진의 최종 상태와 같아진다(재생 = reconcile 불필요),
// 모든 §8.12 이벤트 타입을 알고 있고, 순수 보조 함수(상태 목록·의도 아이콘·제스처·카운트업)가 약속대로 동작한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { createRun, dispatchRun } from '../../src/shared/run.js';
import { mulberry32 } from '../../src/client/gfx/dissolve.js';
import {
  KNOWN_EVENTS, applyEvent, makeDisp, makeDispAtStart, introEvents, coinIndex, statusList, intentIcons, intentNumber, describeEffects,
  tossTailLength, splitCashout, segmentTarget, handKeyIndex, dragState, flickAmount, countStep, luckText, STATUS_INFO,
} from '../../src/client/battle/model.js';

const real = hasRealContent();

// 표시 상태 → 비교용 투영
function project(d) {
  return {
    player: { hp: d.player.hp, block: d.player.block, mojo: d.player.mojo, luck: d.player.luck, trip: d.player.trip, calls: d.player.callsLeft, foresight: d.player.foresight, st: d.player.statuses },
    enemies: d.enemies.map((e) => ({ i: e.instId, hp: e.hp, block: e.block, st: e.statuses, alive: e.alive })),
    hand: d.hand.map((c) => c.inst), table: d.table.map((c) => `${c.inst}:${c.face}`), draw: d.drawN, discard: d.discardN, vanish: d.vanishN,
    items: d.items, outcome: d.outcome,
  };
}

function bot(content, run, rnd) {
  const acts = [];
  const b = run.battle;
  if (b.pending) return { type: 'choose', index: 0 };
  const hand = b.hand;
  const canToss = hand.filter((c) => {
    // 모조가 모자라면 푸시 조건이 맞을 때만 — 엔진의 legalActions 가 판단하므로 후보를 거기서 고른다.
    return true;
  });
  void canToss;
  void acts;
  return null;
}

describe('이벤트 타입 목록', () => {
  test('계약 §8.12 표의 모든 이벤트가 KNOWN_EVENTS 에 있다', () => {
    const table = ['battleStart', 'turnStart', 'turnEnd', 'shuffle', 'draw', 'drawStop', 'toss', 'bustCheck', 'bust', 'bustCancelled', 'streak', 'flip', 'retoss', 'clone',
      'vision', 'fizzle', 'mojo', 'luck', 'trip', 'calls', 'foresight', 'consume', 'cashoutStart', 'payout', 'cashoutEnd', 'damage', 'block', 'blockReset', 'heal', 'maxHp',
      'status', 'statusBlocked', 'coinMoved', 'coinAdded', 'choiceRequest', 'choiceMade', 'choiceSkipped', 'trigger', 'triggerDepth', 'itemUsed', 'itemGained', 'itemLost',
      'relicUsed', 'relicSealed', 'rewind', 'intent', 'enemyMove', 'stunned', 'phase', 'summon', 'summonFailed', 'death', 'gold', 'ignored', 'rejected', 'victory', 'defeat'];
    for (const t of table) assert.ok(KNOWN_EVENTS.has(t), t);
  });
  test('모르는 이벤트는 경고만 하고 상태는 그대로', () => {
    const warns = [];
    const d = { player: { hp: 1 }, enemies: [], hand: [], table: [] };
    applyEvent(d, { t: 'zzz' }, { warn: (m) => warns.push(m) });
    assert.equal(warns.length, 1);
    assert.deepEqual(d.player, { hp: 1 });
  });
});

describe('실제 전투 재생 = 최종 상태', { skip: !real }, () => {
  test('종족 6 × 시드 여러 개: 맵 전투·정예·보스를 UI 없이 끝까지 돌려 이벤트 재생 결과가 엔진 상태와 같다', async () => {
    const content = await loadRealContent();
    const species = content.listSpecies().map((s) => s.id);
    const seenTypes = new Set();
    let battles = 0;
    for (const [si, speciesId] of species.entries()) {
      for (const seed of [11 + si, 202 + si]) {
        const rnd = mulberry32(seed * 7 + 3);
        let { run } = createRun(content, { seed, speciesId, dose: 0 });
        let guard = 0;
        // 맵에서 전투 노드만 골라 3개 정도 진행
        while (run.outcome === null && battles < 400 && guard++ < 400) {
          if (run.screen === 'map') {
            const acts = [];
            for (const n of run.map.nodes) if (['combat', 'elite', 'boss'].includes(n.type)) acts.push(n);
            const reach = acts.find((n) => dispatchRun(content, run, { type: 'selectNode', node: n.id }).events[0]?.t !== 'rejected');
            if (!reach) break;
            const r = dispatchRun(content, run, { type: 'selectNode', node: reach.id });
            run = r.run;
            if (run.screen !== 'battle') continue;
            // 새 전투 재생
            battles++;
            const start = r.battleEvents.find((e) => e.t === 'battleStart');
            let d = makeDispAtStart(content, run.battle, start);
            const idx0 = coinIndex(run.battle);
            for (const ev of r.battleEvents) { seenTypes.add(ev.t); applyEvent(d, ev, { coin: (i) => idx0.get(i) || null, content }); }
            assert.deepEqual(project(d).hand, project(makeDisp(content, run.battle)).hand, 'start hand');
            assert.deepEqual(project(d).player, project(makeDisp(content, run.battle)).player, 'start player');
            // 전투 진행
            let turns = 0;
            while (run.screen === 'battle' && turns++ < 80) {
              const before = run.battle;
              const b = before;
              let action;
              if (b.pending) action = rnd() < 0.3 ? { type: 'choose', skip: true } : { type: 'choose', index: 0 };
              else {
                const tossable = b.hand.map((c) => ({ type: 'toss', inst: c.inst }));
                const pick = tossable.length && b.table.length < 4 + Math.floor(rnd() * 3) ? tossable[Math.floor(rnd() * tossable.length)] : null;
                action = pick ? (b.player.callsLeft > 0 && rnd() < 0.5 ? { ...pick, call: rnd() < 0.5 ? 'H' : 'T' } : pick) : { type: 'cashout' };
                if (b.enemies.filter((e) => e.alive).length >= 2 && action.type === 'toss') action.target = b.enemies.find((e) => e.alive).instId;
              }
              let r2 = dispatchRun(content, run, { type: 'battle', action });
              if (r2.events[0]?.t === 'rejected') r2 = dispatchRun(content, run, { type: 'battle', action: { type: 'cashout' } });
              if (r2.events[0]?.t === 'rejected') break;
              const idx = coinIndex(before, r2.run.battle);
              for (const ev of r2.battleEvents) { seenTypes.add(ev.t); applyEvent(d, ev, { coin: (i) => idx.get(i) || null, content }); }
              run = r2.run;
              if (run.screen === 'battle') {
                const want = project(makeDisp(content, run.battle));
                const got = project(d);
                assert.deepEqual(got.player, want.player, `player ${speciesId} seed ${seed} after ${JSON.stringify(action)}`);
                assert.deepEqual(got.enemies, want.enemies, 'enemies');
                assert.deepEqual(got.hand, want.hand, `hand ${JSON.stringify(action)}`);
                assert.deepEqual(got.table, want.table, 'table');
                assert.deepEqual([got.draw, got.discard, got.vanish], [want.draw, want.discard, want.vanish], `piles ${JSON.stringify(action)}`);
                assert.deepEqual(got.items, want.items, 'items');
              }
            }
            if (run.screen === 'reward') run = dispatchRun(content, run, { type: 'skipCoins' }).run;
            if (run.screen === 'reward') run = dispatchRun(content, run, { type: 'proceed' }).run;
            if (run.screen === 'reward') break;
            continue;
          }
          if (run.screen === 'reward') { run = dispatchRun(content, run, { type: 'skipCoins' }).run; run = dispatchRun(content, run, { type: 'proceed' }).run; continue; }
          break;
        }
      }
    }
    // (진단 출력 제거: TAP 파서가 '#' 줄을 오해하므로 로그를 남기지 않는다)
    assert.ok(battles >= 6, `전투 ${battles}개`);
    for (const t of ['toss', 'cashoutStart', 'payout', 'damage', 'draw', 'turnStart', 'intent', 'enemyMove']) assert.ok(seenTypes.has(t), `이벤트 ${t} 가 한 번도 안 나옴`);
    for (const t of seenTypes) assert.ok(KNOWN_EVENTS.has(t), `계약에 없는 이벤트 ${t}`);
  });
});

describe('도입 연출 합성 이벤트', { skip: !real }, () => {
  test('introEvents 를 makeDispAtStart 에 재생하면 첫 턴 상태(손패·모조·의도·더미)와 같다 — 종족 6 × 막 1·3 첫 전투', async () => {
    const content = await loadRealContent();
    let checked = 0;
    for (const speciesId of content.listSpecies().map((s) => s.id)) {
      for (const seed of [3, 4]) {
        let { run } = createRun(content, { seed, speciesId, dose: 0 });
        const n = run.map.nodes.find((x) => ['combat', 'elite'].includes(x.type));
        run.map.start.push(n.id);
        const r = dispatchRun(content, run, { type: 'selectNode', node: n.id });
        if (r.run.screen !== 'battle') continue;
        const st = r.run.battle;
        const d = makeDispAtStart(content, st, null);
        const idx = coinIndex(st);
        for (const ev of introEvents(content, st)) applyEvent(d, ev, { coin: (i) => idx.get(i) || null, content });
        const want = makeDisp(content, st);
        assert.deepEqual(project(d).player, project(want).player, `${speciesId} player`);
        assert.deepEqual(project(d).hand, project(want).hand, `${speciesId} hand`);
        assert.deepEqual([d.drawN, d.discardN, d.vanishN], [want.drawN, want.discardN, want.vanishN], `${speciesId} piles`);
        assert.deepEqual(d.enemies.map((e) => [e.instId, e.hp, e.block, e.move, e.view && e.view.icon]), want.enemies.map((e) => [e.instId, e.hp, e.block, e.move, e.view && e.view.icon]), 'enemies');
        checked++;
      }
    }
    assert.ok(checked >= 10, `검사 ${checked}`);
  });

  test('HW-01: 가진 소모품은 전투 첫 화면부터 칸에 보인다(첫 정산 전에도 빈 칸 아님)', async () => {
    const content = await loadRealContent();
    let { run } = createRun(content, { seed: 5, speciesId: content.listSpecies()[0].id, dose: 0 });
    run.items = ['ITM_trip_candy', 'ITM_luck_drop', null];
    const n = run.map.nodes.find((x) => x.type === 'combat');
    run.map.start.push(n.id);
    const r = dispatchRun(content, run, { type: 'selectNode', node: n.id });
    const d = makeDispAtStart(content, r.run.battle, null);
    assert.deepEqual(d.items, ['ITM_trip_candy', 'ITM_luck_drop', null]);
  });
});

describe('순수 보조 함수', () => {
  test('statusList: buff 먼저, 그다음 debuff, 0 은 제외', () => {
    const l = statusList({ weak: 2, strength: 3, jinx: 1, regen: 0 });
    assert.deepEqual(l.map((s) => s.key), ['strength', 'weak', 'jinx']);
  });
  test('모든 상태 키에 설명이 있다', () => {
    for (const k of ['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked', 'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']) {
      assert.ok(STATUS_INFO[k] && STATUS_INFO[k].name && STATUS_INFO[k].desc, k);
    }
  });
  test('intentIcons: 공격·강공격·징크스·행운 감소·숨김', () => {
    assert.equal(intentIcons({ icon: 'attack', total: 7, vibe: false }, null).main, 'icon_intent_attack');
    assert.equal(intentIcons({ icon: 'attack', total: 21, vibe: false }, null).main, 'icon_intent_attack_heavy');
    assert.equal(intentIcons({ icon: 'debuff', vibe: true }, { effects: [{ op: 'apply', status: 'jinx', n: 1, target: 'player' }] }).main, 'icon_intent_jinx');
    assert.equal(intentIcons({ icon: 'vibe', vibe: true }, { effects: [{ op: 'luck', n: -10 }] }).main, 'icon_intent_luck_down');
    assert.equal(intentIcons({ icon: 'unknown', hidden: true }, null).main, 'icon_intent_unknown');
    assert.equal(intentIcons({ icon: 'attack', total: 6, vibe: true }, null).badge, 'icon_intent_vibe');
  });
  test('intentNumber', () => {
    assert.equal(intentNumber({ damage: 7, times: 1 }), '7');
    assert.equal(intentNumber({ damage: 7, times: 3 }), '7×3');
    assert.equal(intentNumber({ hidden: true }), '?');
    assert.equal(intentNumber({ damage: null }), '');
  });
  test('describeEffects', () => {
    assert.equal(describeEffects([{ op: 'damage', n: 7, times: 3 }, { op: 'apply', status: 'jinx', n: 2, target: 'player' }, { op: 'luck', n: -10 }]), '피해 7×3, 징크스 +2, 행운 −10');
  });
  test('tossTailLength: 기록성 이벤트만 묶고 hex 외 status 에서 멈춘다', () => {
    const evs = [{ t: 'toss' }, { t: 'mojo' }, { t: 'calls' }, { t: 'luck' }, { t: 'trip' }, { t: 'streak' }, { t: 'draw' }, { t: 'mojo' }];
    assert.equal(tossTailLength(evs, 0), 5);
    const e2 = [{ t: 'toss' }, { t: 'status', target: 'player', status: 'hex' }, { t: 'trip' }, { t: 'status', target: 'e0', status: 'weak' }];
    assert.equal(tossTailLength(e2, 0), 2);
  });
  test('splitCashout: 코인별 조각·정산 후 정리 이벤트', () => {
    const evs = [
      { t: 'cashoutStart' }, { t: 'trigger' },
      { t: 'payout', inst: 'a' }, { t: 'damage', target: 'e0', kind: 'attack' }, { t: 'block', target: 'player', delta: 3 },
      { t: 'payout', inst: 'b' }, { t: 'block', target: 'player', delta: 5 },
      { t: 'coinMoved', inst: 'a', reason: 'cashout' }, { t: 'coinMoved', inst: 'b', reason: 'cashout' }, { t: 'cashoutEnd' }, { t: 'turnEnd', side: 'player' },
    ];
    const s = splitCashout(evs, 0);
    assert.equal(s.pre.length, 1);
    assert.equal(s.segments.length, 2);
    assert.equal(s.post.length, 2);
    assert.equal(s.end, 10);
    assert.equal(segmentTarget(s.segments[0]), 'e0');
    assert.equal(segmentTarget(s.segments[1]), 'player');
    assert.equal(segmentTarget({ effects: [] }), null);
  });
  test('handKeyIndex / luckText', () => {
    assert.equal(handKeyIndex('1'), 0);
    assert.equal(handKeyIndex('9'), 8);
    assert.equal(handKeyIndex('0'), 9);
    assert.equal(handKeyIndex('a'), -1);
    assert.equal(handKeyIndex('Enter'), -1);
    assert.equal(luckText(15), '+15');
    assert.equal(luckText(-5), '−5');
    assert.equal(luckText(0), '0');
  });
  test('dragState·flickAmount: 24px 위로 끌면 armed, 속도에 비례(0~16)', () => {
    assert.equal(dragState(100, 300, 100, 277).armed, false);
    assert.equal(dragState(100, 300, 100, 276).armed, true);
    assert.equal(flickAmount(0), 0);
    assert.equal(flickAmount(5), 0);
    assert.equal(flickAmount(-5), 8);
    assert.equal(flickAmount(-100), 16);
  });
  test('countStep: 정확히 목표에 닿고 넘치지 않는다', () => {
    let v = 0;
    for (let t = 8; t > 0; t--) v = countStep(v, 25, t);
    assert.equal(v, 25);
    assert.equal(countStep(10, 4, 3), 8);
    assert.equal(countStep(5, 5, 4), 5);
  });
});
