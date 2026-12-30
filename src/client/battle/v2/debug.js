// ?debug=1 전용 훅(window.__tf.c1): 스모크 봇이 UI 좌표를 알아내고, RNG·열기를 고정해 서스펜스·터짐을 재현한다.
import { dispatchRun, legalActions, tossOdds, peekFaces } from '../../../shared/v2/index.js';
import { bustSeedFor } from '../../tutorial/force.js';
import { sceneForRunScreen } from '../../nav.js';
import { winBattle } from '../../runscreens/debug.js';
import { tableSlot, MENU, itemRect, relicRect } from '../geom.js';
import { heatStripRect } from './hud.js';
import { THROW_BTN, CASHOUT_BTN } from './buttons.js';

/** toss 스트림 상태: 다음 토스가 원하는 면(H/T/J)이 나오게 하는 정수 상태. */
export function seedForV2(pH, pJ, face, { from = 1 } = {}) {
  for (let n = from; n < 400000; n++) {
    const s = (Math.imul(n, 2654435761) >>> 0) || 1;
    if (peekFaces(s, pH, pJ, 1)[0].face === face) return s;
  }
  return null;
}

export function installDebugV2(ctx, S, scene, hooks = {}) {
  const tf = typeof window !== 'undefined' ? window.__tf : null;
  if (!tf) return;
  const mid = (r) => ({ cx: r.x + (r.w >> 1), cy: r.y + (r.h >> 1) });
  const rects = () => ({
    hand: S.disp.hand.map((c, i) => { const p = S.ht.handCenter(c.inst, i, S.disp.hand.length); return { inst: c.inst, id: c.id, cx: p.x, cy: p.y }; }),
    table: S.disp.table.map((c, i) => ({ inst: c.inst, face: c.face, ...tableSlot(i) })),
    throw: mid(THROW_BTN),
    cashout: mid(CASHOUT_BTN),
    menu: { cx: MENU.x + 16, cy: MENU.y + 11 },
    gauge: heatStripRect(),
    items: S.disp.items.map((id, i) => ({ id, cx: itemRect(i, S.disp.items.length).x + 14, cy: itemRect(i, S.disp.items.length).y + 14 })),
    relics: S.disp.relics.map((id, i) => ({ id, cx: relicRect(i).x + 13, cy: relicRect(i).y + 13 })),
    enemies: S.disp.enemies.filter((e) => e.alive).map((e) => { const u = S.stage.unit(e.instId); return { instId: e.instId, cx: u ? Math.round(u.actor.x) : 500, cy: 170 }; }),
    pendingSkip: { cx: 485, cy: 258 },
    pending: S.disp.pending,
    oddsBar: hooks.oddsBar ? hooks.oddsBar() : null,
    hot: hooks.hot ? hooks.hot() : [],
  });

  const state = () => {
    const b = S.real;
    return {
      rules: 2, tick: S.tick, screen: S.run.screen, resolving: S.resolving, busy: S.dir.busy, jobs: S.dir.jobs.length, flights: S.flights.size,
      canThrow: S.canThrow(), canAct: S.canAct(), pending: !!S.disp.pending, ending: !!S.ending,
      hp: S.run.hp, heat: S.disp.player.heat, heatShown: S.heatShown, realHeat: b ? b.player.heat : 0, turn: S.disp.turn, hand: S.disp.hand.length, table: S.disp.table.length,
      realHand: b ? b.hand.length : 0, realPhase: b ? b.phase : null, sel: S.sel, suspense: S.suspenseUntil > S.tick, zoom: S.camera.zoom,
      enemies: S.disp.enemies.map((e) => ({ id: e.id, hp: e.hp, alive: e.alive, phase: e.phase, view: e.view })),
      kind: b ? b.kind : null, act: S.run.act, stats: b ? b.stats : null, outcome: S.run.outcome,
      mult: S.previewMult, preview: S.preview, bustNow: S.hv ? S.hv.table[Math.min(10, S.disp.player.heat)].bust : 0,
    };
  };

  /** 다음 토스의 면·터짐 판정을 고정. face = 'H'|'T'|'J', bust = true|false|null. */
  const force = ({ inst = null, face = null, bust = null } = {}) => {
    const run = ctx.state.run;
    const b = run.battle;
    const id = inst || S.sel || (b.hand[0] && b.hand[0].inst);
    if (!id) return { ok: false, why: 'noCoin' };
    const od = tossOdds(ctx.content, b, { inst: id });
    if (!od) return { ok: false, why: 'cannotToss' };
    const out = { ok: true, inst: id, pH: od.pH, pJ: od.pJ, bustTotal: od.bustTotal, faces: od.faces };
    if (face) {
      const s = seedForV2(od.pH, od.pJ, face);
      if (s === null) return { ok: false, why: 'noSeed' };
      b.rng.toss = s;
      run.rng.toss = s;
    }
    const pB = face && od.bustByFace && od.bustByFace[face] != null ? od.bustByFace[face] : od.bustMax;
    if (bust !== null && pB > 0) {
      const sb = bustSeedFor(pB, !!bust);
      b.rng.bust = sb;
      run.rng.bust = sb;
    }
    S.infoCache.clear();
    return out;
  };

  /** 열기를 즉시 바꾼다(검수용 — 엔진 상태와 표시를 같이). */
  const setHeat = (n) => {
    const run = ctx.state.run;
    run.battle.player.heat = n;
    S.disp.player.heat = n;
    S.disp.player.heatBase = Math.min(S.disp.player.heatBase || 0, n);
    S.heatShown = n;
    S.refreshInfo();
    return n;
  };

  const finish = () => { const run = ctx.state.run; ctx.scenes.go(sceneForRunScreen(run.screen)); return run.screen; };

  /** 전투 한 판을 즉시 이기게(봇): 합법 행동만으로 끝까지 진행하고 다음 화면으로 이동. */
  const autoWin = () => {
    let run = ctx.state.run;
    if (!run || run.screen !== 'battle') return false;
    const start = run;
    for (let n = 0; n < 800 && run.screen === 'battle'; n++) {
      const b = run.battle;
      let action = null;
      if (b.pending) action = { type: 'choose', index: 0 };
      else {
        const acts = legalActions(ctx.content, b);
        const tosses = acts.filter((a) => a.type === 'toss');
        action = tosses.length && b.table.length < 6 && b.player.heat < 4 ? tosses[0] : { type: 'cashout' };
      }
      const r = dispatchRun(ctx.content, run, { type: 'battle', action });
      if (r.events[0] && r.events[0].t === 'rejected') {
        const r2 = dispatchRun(ctx.content, run, { type: 'battle', action: { type: 'cashout' } });
        if (r2.events[0] && r2.events[0].t === 'rejected') break;
        run = r2.run;
      } else run = r.run;
    }
    if (run.screen === 'over') { // VER1: 정책 봇이 정예·보스에게 지면(DIFF1 난이도 상향) 런이 끝나 보상 화면 스모크가 깨진다 — QA 훅이니 치트 봇(적 HP 1·내 HP 9999)으로 이긴다
      const cheat = winBattle(ctx.content, start);
      if (cheat && cheat.run) run = cheat.run;
    }
    ctx.state.commitRun(run);
    ctx.state.run = run;
    ctx.scenes.go(sceneForRunScreen(run.screen));
    return run.screen;
  };

  let origUpdate = null;
  const freeze = () => { if (!origUpdate) { origUpdate = ctx.scenes.update; ctx.scenes.update = () => 0; } };
  const thaw = () => { if (origUpdate) { ctx.scenes.update = origUpdate; origUpdate = null; } };
  const step = (n = 1) => { const f = origUpdate || ctx.scenes.update; for (let i = 0; i < n; i++) f.call(ctx.scenes, 1 / 60); };
  const throwCoin = (inst, opts = {}) => S.throwCoin(inst || (S.disp.hand[0] && S.disp.hand[0].inst), opts);

  tf.c1 = { S, scene, rects, state, force, setHeat, skip: () => S.dir.skip(), finish, freeze, thaw, step, throwCoin };
  tf.autoWinV2 = autoWin;
}
