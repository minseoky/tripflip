// 전투 세션: 런 행동 디스패치(dispatchRun 만 사용) + 표시 상태·감독·비행 객체를 묶는다. 입력 제스처는 scenes/battle.js 가 맡고, 여기서는 "행동 → 이벤트 → 연출 큐"를 만든다.
import { cantTossLine } from './cant_toss.js';
import { dispatchRun } from '../../shared/run.js';
import { canToss, tossOdds, cashoutPreview, legalActions } from '../../shared/battle.js';
import { bossIntro, seenCut, seenCutPatch, bossKey, cutsMuted } from '../story.js';
import { bustOddsAfter, effectiveSafe, tripMult } from '../../shared/toss.js';
import { makeDisp, makeDispAtStart, coinIndex, countStep, flickAmount, introEvents } from './model.js';
import { createStage } from './stage.js';
import { createOverlay } from './overlay.js';
import { createHandTable } from './handtable.js';
import { Director } from './director.js';
import { attributeCauses } from './cause.js';
import { createTurnLog, summarizeEvents, settleLines, defeatCause, defeatTip, turnLine } from './turnlog.js';
import { createResState, tickResState } from './resource_log.js';
import { Flight } from './flight.js';
import { tableSlot, handSlots, actStyle } from './geom.js';
import { gaugeStage } from '../palettecycle.js';
import { BLUR_TICKS, nextTossStart } from '../tosscinema.js';

export function createSession(ctx, params = {}) {
  const content = ctx.content;
  const run0 = ctx.state.run;
  const S = {
    ctx, content, run: run0, real: run0.battle, tick: 0,
    flights: new Map(), previewMap: new Map(), preview: { damage: 0, block: 0, heal: 0 }, previewShown: { damage: 0, block: 0, heal: 0 },
    pulse: { mojo: 0, luck: 0, gauge: 0, calls: 0, pile: 0, cashout: 0, mult: 0, hp: 0, vibe: 0, relic: {}, item: {} },
    sel: null, callSel: null, targetId: null, buffered: null, resolving: false, ending: null,
    lastTossStart: -999, lastLand: 47, nextTossAt: 0, infoCache: new Map(), infoTick: -1,
    gaugeShown: 0, hpShown: 0, hpGhost: 1, luckShown: 0, itemTarget: null,
    tossFlick: 0, res: createResState(), mojoShown: 0, mojoFx: [],
    note: null, // 정산 직후 요약(HW-04): { lines:[{text,tone}], t }
  };
  const nameOfEnemy = (instId) => { const e = (S.real && S.real.enemies || []).find((x) => x.instId === instId); return e ? content.getEnemy(e.id).name : instId; };
  S.turnLog = createTurnLog(nameOfEnemy);
  S.species = content.getSpecies(run0.speciesId);
  S.style = actStyle(run0, run0.battle.kind);
  S.reduce = () => !!ctx.cycle.reduceFx;
  S.settings = () => ctx.state.settings || {};
  S.speed = () => { const s = S.settings(); return s.fastAnim ? (s.animSpeed || 1) : 1; };

  // 코인 뷰 캐시(inst+강화 상태 기준)
  const viewCache = new Map();
  S.viewOf = (c) => {
    const key = `${c.id}|${c.up ? c.up.H : 0}${c.up ? c.up.T : 0}|${c.merged ? 1 : 0}|${c.swapped ? 1 : 0}|${c.faceFrom ? `${c.faceFrom.H || ''}${c.faceFrom.T || ''}` : ''}`;
    let v = viewCache.get(key);
    if (!v) {
      v = { ...content.coinView(c, { swapAll: !!(S.real && S.real.modifiers && S.real.modifiers.swapAllFaces) }), up: c.up };
      viewCache.set(key, v);
    }
    return v;
  };

  // ── 표시 상태 ──
  const fresh = !params.resume && run0.battle.turn === 1 && run0.battle.stats.tosses === 0 && run0.battle.table.length === 0;
  S.fresh = fresh;
  if (fresh) {
    S.disp = makeDispAtStart(content, run0.battle, null, { gold: run0.gold });
  } else S.disp = makeDisp(content, run0.battle, { gold: run0.gold });
  S.hpShown = S.disp.player.hp;
  S.hpGhost = S.disp.player.hp / Math.max(1, S.disp.player.maxHp);
  S.luckShown = S.disp.player.luck;
  S.mojoShown = S.disp.player.mojo;

  S.overlay = createOverlay({ reduceFx: S.reduce });
  S.stage = createStage({ ctx, content, species: S.species, reduceFx: S.reduce });
  S.ht = createHandTable({ ctx, content, viewOf: S.viewOf });
  S.audio = ctx.audio;
  S.reduce = S.reduce;

  const env = {
    ctx, content, audio: ctx.audio, stage: S.stage, overlay: S.overlay, ht: S.ht, flights: S.flights, pulse: S.pulse, res: S.res,
    get disp() { return S.disp; },
    get previewMap() { return S.previewMap; },
    viewOf: S.viewOf, reduce: S.reduce, tick: () => S.tick, speed: () => S.speed(),
    /** 히트스톱: 타격 순간 연출 시계를 n(≤3)틱 멈춘다(효과 줄이기에서는 무시). */
    hitStop: (n) => { if (!S.reduce()) S.freeze = Math.min(3, Math.max(S.freeze || 0, n)); },
    onPlayerTurn: () => { S.refreshInfo(); },
    onPending: () => {},
    reconcile: (job) => { S.reconcile(job); },
    afterJob: (job) => { S.afterJob(job); },
    afterSkip: () => { S.afterSkip(); },
    recover: () => { S.recover(); },
  };
  S.dir = new Director(env);

  S.stage.sync(S.disp, { appear: false });
  if (fresh) {
    const events = introEvents(content, run0.battle);
    S.introEv = events; // 상황 해설(explain/)이 시작 연출 이벤트(적 의도 등)도 읽는다
    const coinIdx0 = coinIndex(run0.battle);
    S.dir.enqueue({ events, coinIdx: coinIdx0, final: run0.battle, intro: true, causes: attributeCauses(events, content, { coinIdx: coinIdx0 }) });
    S.resolving = true;
    const boss = S.disp.enemies.find((e) => e.size === 'boss' && e.kind === 'boss');
    if (boss) {
      const bi = params.tutorial ? null : bossIntro(ctx.raw && ctx.raw.bosses && ctx.raw.bosses.bosses, boss.id);
      const first = bi && !cutsMuted(ctx) && !seenCut(S.settings(), bossKey(bi.id));
      S.overlay.intro(boss.name, (bi && bi.scene) || (S.run.act >= 4 ? '최종 보스' : `${S.run.act}막 보스`), first ? 150 : 80);
      if (first) {
        S.overlay.say({ name: bi.name, portrait: bi.portrait, text: bi.quote }, 150);
        try { ctx.state.patchSettings(seenCutPatch(S.settings(), bossKey(bi.id))); } catch { /* 저장 실패는 연출을 막지 않는다 */ }
      }
    }
    for (const u of S.stage.units.values()) { u.actor.summon({}); }
  }

  // ── 질의 ──
  S.real0 = () => S.real;
  S.pending = () => (S.disp.pending ? S.disp.pending : null);
  S.alive = () => S.disp.enemies.filter((e) => e.alive);
  S.targetOrFirst = () => {
    const live = S.alive();
    const t = live.find((e) => e.instId === S.targetId);
    return (t || live[0] || {}).instId || null;
  };

  S.refreshInfo = () => { S.infoCache.clear(); S.refreshPreview(); };
  // [FX9] 배드 트립 미리보기는 콜 선택에 따라 달라진다(빗나간 면은 즉시 효과 없음) → 캐시 키에 콜 포함
  const callNow = () => (S.callSel && S.real && S.real.player.callsLeft > 0 ? S.callSel : null);
  S.handInfo = (inst) => {
    const key = `${inst}|${callNow() || ''}`;
    let v = S.infoCache.get(key);
    if (v) return v;
    v = { ok: false, reason: 'unknown', mode: null, cost: null, pH: null, pE: null, bustPct: 0, tripGain: 1, bust: null };
    try {
      if (S.real && S.real.phase !== 'over' && S.real.hand.some((c) => c.inst === inst)) {
        const chk = canToss(content, S.real, inst);
        const od = tossOdds(content, S.real, inst, { call: callNow() });
        const bust = { pct: od.bustPct, min: od.bustMin, exact: od.bustExact, uncertain: od.bustUncertain, base: od.bustBase, byFace: od.bustByFace, detail: od.bustDetail };
        v = { ok: chk.ok, reason: chk.reason, mode: chk.mode, cost: chk.cost, pH: od.pH, pE: od.pE, bustPct: od.bustPct, tripGain: od.tripGain, bust };
      }
    } catch { /* 손패 밖 코인 */ }
    S.infoCache.set(key, v);
    return v;
  };

  S.refreshPreview = () => {
    S.previewMap.clear();
    let sum = { damage: 0, block: 0, heal: 0 };
    try {
      if (S.real && S.real.phase !== 'over' && !S.real.pending) {
        for (const p of cashoutPreview(content, S.real)) S.previewMap.set(p.inst, p);
      }
    } catch { /* 상태가 over */ }
    for (const e of S.disp.table) {
      const p = S.previewMap.get(e.inst);
      if (!p || e.miss) continue;
      sum.damage += p.damage; sum.block += p.block; sum.heal += p.heal;
    }
    S.preview = sum;
  };

  S.mult = () => {
    const p = S.disp.player;
    const m = S.real ? S.real.modifiers : {};
    return tripMult({ trip: p.trip, hype: p.statuses.hype || 0, tripMulBonus: m.tripMulBonus || 0, noTrip: m.noTrip || false }) / 10;
  };
  S.effSafe = () => effectiveSafe(S.disp.player.tripSafe, S.disp.player.statuses.tilt || 0);
  S.bustPct = (inst) => S.bustView(inst).pct;
  /**
   * [FX9] HUD·툴팁용 배드 트립 미리보기 { pct(최대), min, exact, detail(면별 판정 트립·안전선), inst }.
   * 코인을 골랐으면 그 코인의 드라이런, 아니면 던질 수 있는 손 코인 전체 범위(bustOutlook). 판정 9단계 직전 최종 트립 기준.
   */
  S.bustView = (inst) => {
    if (inst) { const i = S.handInfo(inst); if (i.pH != null && i.bust) return { ...i.bust, inst }; }
    // 손 코인별 handInfo(캐시)를 모은다 — bustOutlook 과 같은 정의, 매 프레임 드라이런을 피하려고 캐시 재사용
    const key = `__outlook|${callNow() || ''}`;
    const hit = S.infoCache.get(key);
    if (hit) return hit;
    let o = null;
    if (S.real && S.real.phase === 'toss' && !S.real.pending) {
      for (const c of S.real.hand) {
        const i = S.handInfo(c.inst);
        if (!i.ok || !i.bust) continue;
        if (!o) o = { pct: -1, min: 101, exact: true, detail: null, inst: null };
        o.pct = Math.max(o.pct, i.bust.pct);
        o.min = Math.min(o.min, i.bust.min);
        if (!i.bust.exact) o.exact = false;
      }
      if (o) { o.exact = o.exact && o.min === o.pct; S.infoCache.set(key, o); return o; }
    }
    const p = S.disp.player;
    const pct = bustOddsAfter({ trip: p.trip, coinTrip: 1, pushed: false, chill: p.statuses.chill || 0, noTrip: !!(S.real && S.real.modifiers.noTrip), tripSafe: p.tripSafe, tilt: p.statuses.tilt || 0 }, content.constants);
    return { pct, min: pct, exact: true, detail: null, inst: null };
  };

  // ── 상태 흐름 ──
  S.locked = () => S.resolving || !!S.ending;
  S.flightsIdle = () => { for (const f of S.flights.values()) if (f.visible) return false; return true; };
  /** 행동(정산·소모품·유물·선택)을 낼 수 있는가 — 연출이 따라잡은 뒤. */
  S.canAct = () => !S.dir.busy && S.flightsIdle() && !S.overlay.melting && !S.ending && !S.resolving && !S.overlay.speaking;
  S.canThrow = () => {
    if (S.resolving || S.ending || S.disp.pending || (S.real && S.real.pending)) return false;
    if (S.real.phase !== 'toss') return false;
    if (S.overlay.speaking) return false; // 보스 대사 컷인 동안(탭으로 넘길 수 있다)
    if (S.tick < S.nextTossAt) return false; // 파이프라인: 앞 코인의 비행이 끝나는 틱(nextTossStart)부터
    return !S.overlay.melting;
  };

  S.reconcile = (job) => {
    const st = S.run.battle || (job && job.final) || S.real;
    if (st && S.run.screen === 'battle') {
      const hand = S.disp.hand.map((c) => c.inst);
      S.disp = makeDisp(content, S.run.battle, { gold: S.run.gold });
      void hand;
      S.disp.goldDelta = 0;
      S.disp.gold = S.run.gold;
    }
  };

  S.afterJob = (job) => {
    if (job && job.events && job.events.some((e) => e.t === 'cashoutEnd')) {
      const lines = settleLines(summarizeEvents(job.events, nameOfEnemy), { multi: S.disp.enemies.length >= 2 });
      S.note = lines.length ? { lines, t: 0 } : null;
    }
    if (S.dir.jobs.length === 0) {
      if (S.run.screen !== 'battle') {
        S.ending = { t: 0, screen: S.run.screen };
        S.resolving = true;
      } else {
        if (S.flightsIdle() || true) S.finishResolve();
      }
    }
    void job;
  };

  S.finishResolve = () => {
    if (S.dir.jobs.length) return;
    S.resolving = false;
    S.reconcileLight();
    S.refreshInfo();
    if (S.targetId && !S.alive().some((e) => e.instId === S.targetId)) S.targetId = null;
  };

  /** 이벤트 재생이 끝났을 때 사소한 어긋남만 바로잡는다(비행 중인 코인은 건드리지 않음). */
  S.reconcileLight = () => {
    if (S.run.screen !== 'battle' || S.flights.size && !S.flightsIdle()) return;
    const want = makeDisp(content, S.run.battle, { gold: S.run.gold });
    const d = S.disp;
    d.player = { ...want.player };
    for (const e of want.enemies) {
      const m = d.enemies.find((x) => x.instId === e.instId);
      if (m) { m.hp = e.hp; m.block = e.block; m.statuses = e.statuses; m.move = e.move; m.view = e.view; m.alive = e.alive; }
    }
    if (!S.dir.busy) {
      d.hand = want.hand;
      d.table = want.table.map((t, i) => ({ ...t, resOn: d.table[i] && d.table[i].inst === t.inst ? d.table[i].resOn : t.streakAt >= 2, callShown: true, labelShow: true }));
      d.drawN = want.drawN; d.discardN = want.discardN; d.vanishN = want.vanishN; d.items = want.items; d.sealed = want.sealed;
      d.pending = want.pending;
      d.turn = want.turn;
    }
  };

  /** 연출 예외 복구: 표시 상태를 엔진 상태로 다시 만든다. */
  S.recover = () => {
    S.flights.clear();
    S.overlay.clear();
    S.ctx.fx.clear();
    if (S.run.screen === 'battle') {
      S.disp = makeDisp(content, S.run.battle, { gold: S.run.gold });
      S.stage.sync(S.disp);
      S.stage.relayout(S.disp, true);
      for (const u of S.stage.units.values()) if (!S.disp.enemies.some((e) => e.instId === u.instId && e.alive)) { u.gone = true; u.actor.dead = true; }
    }
    S.afterSkip();
  };

  S.afterSkip = () => {
    for (const f of S.flights.values()) if (f.spin && f.spin.stop) f.spin.stop();
    S.flights.clear();
    S.overlay.clear();
    S.ctx.fx.clear();
    S.stage.relayout(S.disp, true);
    for (const u of S.stage.units.values()) { if (u.dying) { u.gone = true; u.actor.dead = true; } }
    if (S.run.screen === 'battle') S.finishResolve();
    else { S.ending = { t: 0, screen: S.run.screen }; S.resolving = true; }
  };

  // ── 행동 ──
  /** 런 행동 한 번. 성공하면 { events, run } 반환, 거부면 null. */
  S.act = (action) => {
    // 튜토리얼 전투(S.hooks): 안내 단계가 허용한 행동만 통과시키고, 토스 직전에 시나리오 결과로 RNG 를 맞춘다.
    if (S.hooks) {
      if (S.hooks.allowAct && !S.hooks.allowAct(action)) { S.ctx.audio.playSfx('sfx_ui_cancel'); if (S.hooks.denied) S.hooks.denied(action); return null; }
      if (S.hooks.beforeAct) S.hooks.beforeAct(action);
    }
    const before = S.run.battle;
    const r = dispatchRun(content, S.run, { type: 'battle', action });
    if (r.events[0] && r.events[0].t === 'rejected') {
      S.reject(r.events[0].detail || r.events[0].reason);
      return null;
    }
    S.run = r.run;
    // 선택 대기(battle.pending)가 있는 상태는 저장하지 않는다(계약 §8.5: 새로고침하면 선택 전 상태로 복원)
    if (r.run.battle && r.run.battle.pending) ctx.state.run = r.run;
    else ctx.state.commitRun(r.run);
    S.real = r.run.battle || before;
    S.turnLog.feed(r.battleEvents, before.turn);
    if (r.run.outcome === 'defeat' && !(r.run.x && r.run.x.abandoned)) { // JA-07: 패배 화면용 원인·마지막 3턴
      const cause = defeatCause(S.turnLog);
      ctx.state.defeatLog = { cause, tip: defeatTip(cause, S.turnLog), turns: S.turnLog.last(3).map(turnLine) };
    }
    if (S.onEvents) S.onEvents(r.battleEvents); // 상황 해설 후보 수집(연출이 끝난 뒤 scenes/battle.js 가 띄운다)
    S.infoCache.clear();
    const idx = coinIndex(before, r.run.battle);
    const job = { events: r.battleEvents, coinIdx: idx, final: r.run.battle, causes: attributeCauses(r.battleEvents, content, { coinIdx: idx }) };
    return { job, run: r.run, events: r.battleEvents };
  };

  S.reject = (reason) => {
    S.ctx.audio.playSfx('sfx_ui_cancel');
    const msg = ['noPush', 'tableFull', 'pendingChoice', 'noCalls', 'notInHand'].includes(reason) ? cantTossLine(reason, { noTrip: !!(S.real && S.real.modifiers.noTrip) }) : null;
    if (msg) ctx.ui.toast(msg, { tone: 'warn', frames: 60 });
  };

  /** 코인 던지기. from = 코인 중심 좌표(드래그 중이면 손가락 위치), flick 0~16. */
  S.throwCoin = (inst, { from = null, flick = 0, targetId = null } = {}) => {
    if (!S.canThrow()) return false;
    const idx = S.disp.hand.findIndex((c) => c.inst === inst);
    if (idx < 0) return false;
    const info = S.handInfo(inst);
    if (!info.ok) { S.reject(info.reason); return false; }
    const coin = S.disp.hand[idx];
    const handFrom = S.ht.handCenter(inst, idx, S.disp.hand.length);
    const multi = S.alive().length >= 2;
    const action = { type: 'toss', inst };
    if (S.callSel && S.real.player.callsLeft > 0) action.call = S.callSel;
    if (multi) action.target = targetId || S.targetOrFirst();
    const res = S.act(action);
    if (!res) return false;
    const ev = res.events.find((e) => e.t === 'toss' && e.inst === inst);
    S.disp.hand.splice(idx, 1);
    S.ht.leaveGhost(handFrom.x, handFrom.y);
    const bustEv = res.events.find((e) => e.t === 'bustCheck' && e.inst === inst) || null;
    const speed = S.speed();
    const slot = tableSlot(ev.tableIndex);
    const fl = new Flight({ ev, coin, view: S.viewOf(coin), from: from || handFrom, to: { x: slot.cx, y: slot.cy }, speed, reduceFx: S.reduce(), flick, bust: bustEv });
    fl.bustEv = bustEv;
    fl.N = BLUR_TICKS[speed] ?? 20;
    S.flights.set(inst, fl);
    S.lastTossStart = S.tick;
    S.lastLand = fl.land;
    S.nextTossAt = nextTossStart(S.tick, fl.tl);
    S.dir.enqueue(res.job);
    S.callSel = null;
    S.sel = null;
    S.refreshPreview();
    return true;
  };

  S.cashout = () => {
    if (!S.canAct()) { S.buffered = 'cashout'; return false; }
    if (S.disp.pending) return false;
    const res = S.act({ type: 'cashout' });
    if (!res) return false;
    S.resolving = true;
    S.callSel = null;
    S.dir.enqueue(res.job);
    return true;
  };

  S.useItem = (slot, target = null) => {
    if (!S.canAct()) return false;
    const action = { type: 'useItem', slot };
    if (target) action.target = target;
    const res = S.act(action);
    if (!res) return false;
    S.resolving = true;
    S.dir.enqueue(res.job);
    return true;
  };

  S.useRelic = (relicId) => {
    if (!S.canAct()) return false;
    const res = S.act({ type: 'useRelic', relicId });
    if (!res) return false;
    S.resolving = true;
    S.dir.enqueue(res.job);
    return true;
  };

  S.choose = (index, skip = false) => {
    if (!S.disp.pending || S.dir.busy) return false;
    const res = S.act(skip ? { type: 'choose', skip: true } : { type: 'choose', index });
    if (!res) return false;
    S.resolving = true;
    S.dir.enqueue(res.job);
    return true;
  };

  /** 소모품 슬롯에 대한 합법 행동 목록(대상 변형 포함). */
  S.itemActions = (slot) => legalActions(content, S.real).filter((a) => a.type === 'useItem' && a.slot === slot);

  S.abandon = () => {
    const r = dispatchRun(content, S.run, { type: 'abandon' });
    if (r.events[0] && r.events[0].t === 'rejected') return false;
    S.run = r.run;
    ctx.state.commitRun(r.run);
    return true;
  };

  S.flickOf = (vy) => flickAmount(vy);
  S.gaugeStageNow = () => gaugeStage(S.disp.player.trip, S.effSafe(), content.constants);
  S.handSlots = handSlots;

  return S;
}

/** 틱마다: 표시 보조값(게이지·체력·행운·미리보기) 갱신 + 비행 진행. */
export function tickSession(S) {
  S.tick++;
  if (S.note && ++S.note.t > 130) S.note = null;
  const d = S.disp;
  const p = d.player;
  // 게이지: 올라갈 땐 2틱에 1칸, 내려갈 땐 빠르게
  if (S.gaugeShown < p.trip) { if (S.tick % 2 === 0) S.gaugeShown += 1; } else if (S.gaugeShown > p.trip) S.gaugeShown = Math.max(p.trip, S.gaugeShown - 1);
  S.hpShown = S.hpShown > p.hp ? Math.max(p.hp, S.hpShown - Math.max(1, Math.ceil((S.hpShown - p.hp) / 6))) : Math.min(p.hp, S.hpShown + Math.max(1, Math.ceil((p.hp - S.hpShown) / 6)));
  const f = p.hp / Math.max(1, p.maxHp);
  S.hpGhost = S.hpGhost > f ? Math.max(f, S.hpGhost - 0.01) : f;
  S.luckShown = S.luckShown < p.luck ? Math.min(p.luck, S.luckShown + Math.max(1, Math.ceil((p.luck - S.luckShown) / 6))) : Math.max(p.luck, S.luckShown - Math.max(1, Math.ceil((S.luckShown - p.luck) / 6)));
  S.previewShown.damage = countStep(S.previewShown.damage, S.preview.damage, 8);
  S.previewShown.block = countStep(S.previewShown.block, S.preview.block, 8);
  S.previewShown.heal = countStep(S.previewShown.heal, S.preview.heal, 8);
  // 모조 구슬: 늘 땐 한 알씩 점등(4틱 간격 + 반짝임), 줄 땐 한꺼번에 소모(효과 줄이기면 즉시)
  if (S.mojoShown < p.mojo) {
    if (S.reduce()) S.mojoShown = p.mojo;
    else if (S.tick % 4 === 0) { S.mojoShown++; S.mojoFx.push({ i: S.mojoShown - 1, t: 0, kind: 'on' }); }
  } else if (S.mojoShown > p.mojo) {
    if (!S.reduce()) for (let i = p.mojo; i < S.mojoShown; i++) S.mojoFx.push({ i, t: 0, kind: 'off' });
    S.mojoShown = p.mojo;
  }
  for (const f of S.mojoFx) f.t++;
  S.mojoFx = S.mojoFx.filter((f) => f.t < 14);
  tickResState(S.res);
  const pu = S.pulse;
  for (const k of ['mojo', 'luck', 'gauge', 'calls', 'pile', 'cashout', 'mult', 'hp', 'vibe']) if (pu[k] > 0) pu[k]--;
  for (const k of Object.keys(pu.relic)) if (pu.relic[k] > 0) pu.relic[k]--;
  for (const k of Object.keys(pu.item)) if (pu.item[k] > 0) pu.item[k]--;
  // 표 위 코인 애니메이션 틱
  for (const e of d.table) {
    if (e.anim) e.anim.t = Math.min(e.anim.frames.length - 1, e.anim.t + 1);
    if (e.appear > 0) e.appear--;
    if (e.pulse > 0) e.pulse--;
  }
  // 비행 큐
  for (const [inst, fl] of S.flights) {
    for (const cue of fl.step()) S.dir.cue(fl, cue);
    if (fl.spin && fl.t >= fl.spinStop) { if (fl.spin.stop) fl.spin.stop(); fl.spin = null; }
    if (fl.finished && fl.applied) S.flights.delete(inst);
    else if (fl.t > fl.tl.length + 200) S.flights.delete(inst); // 안전장치
  }
}
