// K2 연출 감독(src/client/battle/director.js): 가짜 환경(스텁)으로 실제 전투 이벤트를 재생해
// ① 한 틱씩 재생해도 ② skip() 해도 ③ 도중 어떤 이벤트에서도 예외 없이 엔진의 최종 상태와 같은 표시 상태가 되는지 확인한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/content_loader.js';
import { createRun, dispatchRun } from '../../src/shared/run.js';
import { generateMap } from '../../src/shared/runmap.js';
import { mulberry32 } from '../../src/client/gfx/dissolve.js';
import { makeDisp, makeDispAtStart, introEvents, coinIndex } from '../../src/client/battle/model.js';
import { Director } from '../../src/client/battle/director.js';

const real = hasRealContent();

// 어떤 메서드를 불러도 조용히 지나가는 스텁(반환값이 필요한 것만 덮어쓴다)
const quiet = () => new Proxy(function stub() { return undefined; }, { get: (_t, k) => (k === 'then' ? undefined : quiet()), apply: () => undefined });

function makeEnv(content, disp0) {
  const E = {
    content, disp: disp0, previewMap: new Map(), flights: new Map(),
    pulse: { mojo: 0, luck: 0, gauge: 0, calls: 0, pile: 0, cashout: 0, mult: 0, hp: 0, vibe: 0, relic: {}, item: {} },
    audio: { playSfx: () => ({ stop() {} }), playBgm: () => {}, setBgmStage: () => {} },
    ctx: { fx: quiet(), audio: { playBgm: () => {}, setBgmStage: () => {} } },
    overlay: quiet(), ht: { spawnAt() {}, handCenter: () => ({ x: 320, y: 312 }) },
    viewOf: (c) => ({ id: c.id, faces: {}, up: c.up }),
    reduce: () => false, tick: () => 0,
    stage: {
      center: () => ({ x: 500, y: 170 }), head: () => ({ x: 500, y: 110 }), relayout() {}, addUnit() { return unit(); },
      unit: () => unit(), player: quiet(),
    },
    onPlayerTurn() {}, onPending() {}, reconcile() {}, afterJob() { E.jobsDone++; }, afterSkip() {}, recover() { throw new Error('연출 예외'); },
    jobsDone: 0,
  };
  function unit() { return { actor: quiet(), sats: [], def: { size: 'normal' }, intentPop: 0, dying: false, gone: false }; }
  return E;
}

const project = (d) => ({
  p: [d.player.hp, d.player.block, d.player.mojo, d.player.luck, d.player.callsLeft, JSON.stringify(d.player.statuses)],
  e: d.enemies.map((e) => [e.instId, e.hp, e.block, e.alive, JSON.stringify(e.statuses)]),
  hand: d.hand.map((c) => c.inst), table: d.table.map((c) => `${c.inst}:${c.face}`), piles: [d.drawN, d.discardN, d.vanishN], items: d.items,
});

function drain(dir, limit = 6000) {
  let n = 0;
  while (dir.busy && n++ < limit) dir.update();
  return n;
}

describe('Director — 실제 전투 이벤트 재생', { skip: !real }, () => {
  for (const mode of ['step', 'skip']) {
    test(`${mode}: 종족 6 × 시드 2 — 매 행동 뒤 표시 상태 = 엔진 상태, 예외 없음`, async () => {
      const content = await loadRealContent();
      let battles = 0;
      let actions = 0;
      for (const [si, speciesId] of content.listSpecies().map((s) => s.id).entries()) {
        for (const [seed, act] of [[21 + si, 1 + (si % 4)], [77 + si, 1 + ((si + 2) % 4)]]) {
          const rnd = mulberry32(seed * 13 + 1);
          const { run: r00 } = createRun(content, { seed, speciesId, dose: 0 });
          let run = r00;
          if (act > 1) { const gm = generateMap(content, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
          for (const kind of ['combat', 'elite', 'boss']) {
            const n = run.map.nodes.find((x) => x.type === kind);
            if (!n) continue;
            run.map.start.push(n.id);
            const r = dispatchRun(content, run, { type: 'selectNode', node: n.id });
            if (r.run.screen !== 'battle') continue;
            run = r.run;
            battles++;
            // 도입(합성 이벤트)을 상태 없이 재생
            const st0 = run.battle;
            const disp = makeDispAtStart(content, st0, null);
            const E = makeEnv(content, disp);
            const dir = new Director(E);
            dir.enqueue({ events: introEvents(content, st0), coinIdx: coinIndex(st0), final: st0 });
            if (mode === 'skip') dir.skip(); else drain(dir);
            assert.deepEqual(project(E.disp).hand, project(makeDisp(content, st0)).hand, `${speciesId} ${kind} intro hand`);
            for (let turn = 0; turn < 60 && run.screen === 'battle'; turn++) {
              const before = run.battle;
              let action;
              if (before.pending) action = rnd() < 0.3 ? { type: 'choose', skip: true } : { type: 'choose', index: 0 };
              else {
                const hand = before.hand;
                action = hand.length && before.table.length < 3 + Math.floor(rnd() * 3) ? { type: 'toss', inst: hand[Math.floor(rnd() * hand.length)].inst } : { type: 'cashout' };
                if (action.type === 'toss' && before.enemies.filter((e) => e.alive).length >= 2) action.target = before.enemies.find((e) => e.alive).instId;
              }
              let rr = dispatchRun(content, run, { type: 'battle', action });
              if (rr.events[0] && rr.events[0].t === 'rejected') rr = dispatchRun(content, run, { type: 'battle', action: { type: 'cashout' } });
              if (rr.events[0] && rr.events[0].t === 'rejected') break;
              actions++;
              // 토스는 연출 쪽이 손패에서 미리 뺀다(씬의 throwCoin 과 같은 동작)
              if (action.type === 'toss') { const i = E.disp.hand.findIndex((c) => c.inst === action.inst); if (i >= 0) E.disp.hand.splice(i, 1); }
              dir.enqueue({ events: rr.battleEvents, coinIdx: coinIndex(before, rr.run.battle), final: rr.run.battle });
              if (mode === 'skip') dir.skip(); else drain(dir);
              assert.equal(dir.busy, false, '연출이 끝나야 한다');
              run = rr.run;
              if (run.screen === 'battle') {
                const want = project(makeDisp(content, run.battle));
                const got = project(E.disp);
                assert.deepEqual(got.p, want.p, `${mode} ${speciesId} ${kind} player after ${JSON.stringify(action)}`);
                assert.deepEqual(got.e, want.e, `${mode} enemies`);
                assert.deepEqual(got.hand, want.hand, `${mode} hand`);
                assert.deepEqual(got.table, want.table, `${mode} table`);
                assert.deepEqual(got.piles, want.piles, `${mode} piles`);
              }
            }
            if (run.screen === 'reward') { run = dispatchRun(content, run, { type: 'skipCoins' }).run; run = dispatchRun(content, run, { type: 'proceed' }).run; }
            if (run.screen !== 'map') break;
          }
        }
      }
      assert.ok(battles >= 12, `전투 ${battles}`);
      assert.ok(actions >= 60, `행동 ${actions}`);
    });
  }
});
