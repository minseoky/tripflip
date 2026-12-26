// ?debug=1 전용 훅(window.__tf.k2 · window.__tf.autoWin): 스모크 봇이 UI 좌표를 알아내고, RNG 를 고정해 가장자리·배드 트립을 재현한다.
import { dispatchRun } from '../../shared/run.js';
import { tossOdds, legalActions } from '../../shared/battle.js';
import { peekFaces } from '../../shared/toss.js';
import { peekValues } from '../../shared/rng.js';
import { sceneForRunScreen } from '../nav.js';
import { tableSlot, CASHOUT, CALL, MENU, itemRect, relicRect } from './geom.js';

/** toss 스트림 상태를 바꿔 다음 토스가 원하는 면이 나오게 한다(상태 정수 탐색). */
export function seedFor(pH, pE, face, { from = 1 } = {}) {
  for (let n = from; n < 400000; n++) {
    const s = (Math.imul(n, 2654435761) >>> 0) || 1;
    if (peekFaces(s, pH, pE, 1)[0].face === face) return s;
  }
  return null;
}
/** bust 스트림 상태: 다음 판정이 배드 트립(true)/안전(false). */
export function bustSeedFor(pBust, wantBust) {
  for (let n = 1; n < 400000; n++) {
    const s = (Math.imul(n, 2246822519) >>> 0) || 1;
    const r = Math.floor(peekValues(s, 1)[0] * 100);
    if ((r < pBust) === wantBust) return s;
  }
  return null;
}

export function installDebug(ctx, S, scene) {
  const tf = typeof window !== 'undefined' ? window.__tf : null;
  if (!tf) return;
  const finish = () => {
    const run = ctx.state.run;
    ctx.scenes.go(sceneForRunScreen(run.screen));
    return run.screen;
  };

  /** UI 봇용 좌표(논리 640×360). */
  const rects = () => ({
    hand: S.disp.hand.map((c, i) => { const p = S.ht.handCenter(c.inst, i, S.disp.hand.length); return { inst: c.inst, id: c.id, cx: p.x, cy: p.y }; }),
    table: S.disp.table.map((c, i) => ({ inst: c.inst, face: c.face, ...tableSlot(i) })),
    cashout: { cx: CASHOUT.x + (CASHOUT.w >> 1), cy: CASHOUT.y + (CASHOUT.h >> 1) },
    callH: { cx: CALL.H.x + 16, cy: CALL.H.y + 10 },
    callT: { cx: CALL.T.x + 16, cy: CALL.T.y + 10 },
    menu: { cx: MENU.x + 16, cy: MENU.y + 11 },
    items: S.disp.items.map((id, i) => ({ id, cx: itemRect(i).x + 14, cy: itemRect(i).y + 14 })),
    relics: S.disp.relics.map((id, i) => ({ id, cx: relicRect(i).x + 13, cy: relicRect(i).y + 13 })),
    enemies: S.disp.enemies.filter((e) => e.alive).map((e) => { const u = S.stage.unit(e.instId); return { instId: e.instId, cx: u ? Math.round(u.actor.x) : 500, cy: 170 }; }),
    pendingSkip: { cx: 485, cy: 258 },
    pending: S.disp.pending,
  });

  const state = () => {
    const b = S.real;
    return {
      tick: S.tick, screen: S.run.screen, resolving: S.resolving, busy: S.dir.busy, jobs: S.dir.jobs.length, flights: S.flights.size,
      canThrow: S.canThrow(), canAct: S.canAct(), pending: !!S.disp.pending, ending: !!S.ending,
      hp: S.run.hp, trip: S.disp.player.trip, turn: S.disp.turn, hand: S.disp.hand.length, table: S.disp.table.length,
      realHand: b ? b.hand.length : 0, realPhase: b ? b.phase : null,
      enemies: S.disp.enemies.map((e) => ({ id: e.id, hp: e.hp, alive: e.alive, phase: e.phase })),
      kind: b ? b.kind : null, act: S.run.act, stats: b ? b.stats : null, outcome: S.run.outcome,
    };
  };

  /** 다음 토스의 면·배드 트립 결과를 고정. face = 'H'|'T'|'E', bust = true|false|null. 반환 = 적용 여부. */
  const force = ({ inst = null, face = null, bust = null } = {}) => {
    const run = ctx.state.run;
    const b = run.battle;
    const id = inst || S.sel || (b.hand[0] && b.hand[0].inst);
    if (!id) return { ok: false, why: 'noCoin' };
    const od = tossOdds(ctx.content, b, id);
    const out = { ok: true, inst: id, pH: od.pH, pE: od.pE, bustPct: od.bustPct };
    if (face) {
      const s = seedFor(od.pH, od.pE, face);
      if (s === null) return { ok: false, why: 'noSeed' };
      b.rng.toss = s;
      run.rng.toss = s;
    }
    if (bust !== null && od.bustPct > 0) {
      const sb = bustSeedFor(od.bustPct, !!bust);
      b.rng.bust = sb;
      run.rng.bust = sb;
    }
    S.infoCache.clear();
    return out;
  };

  /** 전투 한 판을 즉시 이기게(봇): 합법 행동만으로 끝까지 진행하고 다음 화면으로 이동. K3 스모크가 쓴다. */
  const autoWin = () => {
    let run = ctx.state.run;
    if (!run || run.screen !== 'battle') return false;
    for (let n = 0; n < 600 && run.screen === 'battle'; n++) {
      const b = run.battle;
      let action = null;
      if (b.pending) action = { type: 'choose', index: 0 };
      else {
        const acts = legalActions(ctx.content, b);
        const tosses = acts.filter((a) => a.type === 'toss' && !a.call);
        const safe = b.player.trip < Math.max(2, b.player.tripSafe - 1);
        action = tosses.length && b.table.length < 6 && safe ? tosses[0] : { type: 'cashout' };
      }
      const r = dispatchRun(ctx.content, run, { type: 'battle', action });
      if (r.events[0] && r.events[0].t === 'rejected') {
        const r2 = dispatchRun(ctx.content, run, { type: 'battle', action: { type: 'cashout' } });
        if (r2.events[0] && r2.events[0].t === 'rejected') break;
        run = r2.run;
      } else run = r.run;
    }
    ctx.state.commitRun(run);
    ctx.state.run = run;
    ctx.scenes.go(sceneForRunScreen(run.screen));
    return run.screen;
  };

  // 시간 정지·한 틱씩 진행·프레임 캡처(틱 단위 검수용)
  let origUpdate = null;
  const freeze = () => { if (!origUpdate) { origUpdate = ctx.scenes.update; ctx.scenes.update = () => 0; } };
  const thaw = () => { if (origUpdate) { ctx.scenes.update = origUpdate; origUpdate = null; } };
  const step = (n = 1) => { const f = origUpdate || ctx.scenes.update; for (let i = 0; i < n; i++) f.call(ctx.scenes, 1 / 60); };
  const render = () => {
    const g = ctx.renderer.g;
    g.fillStyle = '#05030f';
    g.fillRect(0, 0, 640, 360);
    ctx.scenes.render(g);
    ctx.fx.render(g);
    return g.canvas;
  };
  /** 코인을 즉시 던진다(제스처 없이). */
  const throwCoin = (inst, opts = {}) => S.throwCoin(inst || (S.disp.hand[0] && S.disp.hand[0].inst), opts);

  tf.k2 = { S, scene, rects, state, force, skip: () => S.dir.skip(), finish, freeze, thaw, step, render, throwCoin };
  if (window.__k2FreezeOnEnter) freeze();
  tf.autoWin = autoWin;
}
