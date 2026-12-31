// 전투 세션 v2: 런 행동 디스패치(v2 엔진) + 표시 상태·감독·비행 객체를 묶는다. 입력 제스처는 scenes/battle_v2.js 가 맡고,
// 여기서는 "행동 → 이벤트 → 연출 큐"를 만든다. v1 session.js 와 같은 모양(S.act·throwCoin·cashout…)에서 모조·콜·푸시·트립을 걷어내고
// 열기·정산 미리보기(cashoutPreview)·던지기 직전 막대(tossOdds)를 넣었다.
import { dispatchRun, canToss, tossOdds, coinChances, cashoutPreview, heatView, legalActions } from '../../../shared/v2/index.js';
import { bossIntro, bossesOf, seenCut, seenCutPatch, bossKey, cutsMuted } from '../../story.js';
import { isFreshBattle } from '../model.js';
import { cantTossLine, isAutoCurseReason } from '../cant_toss.js';
import { makeDisp, makeDispAtStart, coinIndex, countStep, flickAmount, introEvents, bustStage } from './model.js';
import { createStage } from './stage.js';
import { createOverlay } from '../overlay.js';
import { createHandTable } from './handtable.js';
import { DirectorV2 } from './director.js';
import { FlightV2 } from './flight.js';
import { cfgOf, createTempo, tossTier, skipsMotion } from './emphasis.js';
import { ambienceFor } from './ambience.js';
import { handBadges } from './bustbadge.js';
import { bustReportFrom } from './bustresult.js';
import { attributeCausesV2 } from './cause.js';
import { createTurnLog, summarizeEvents, settleLines, defeatCause, defeatTip, turnLine } from './turnlog.js';
import { createCamera } from './fx.js';
import { tableSlot, handSlots, actStyle } from '../geom.js';
import { BLUR_TICKS, nextTossStart } from '../../tosscinema.js';

export function createSessionV2(ctx, params = {}) {
  const content = ctx.content;
  const run0 = ctx.state.run;
  const S = {
    ctx, content, run: run0, real: run0.battle, tick: 0, rules: 2,
    flights: new Map(), previewMap: new Map(), preview: { damage: 0, block: 0, heal: 0 }, previewShown: { damage: 0, block: 0, heal: 0 }, previewMult: 100,
    pulse: { gauge: 0, pile: 0, cashout: 0, mult: 0, hp: 0, relic: {}, item: {} },
    sel: null, targetId: null, buffered: null, resolving: false, ending: null,
    lastTossStart: -999, lastLand: 47, nextTossAt: 0, infoCache: new Map(), infoTick: -1,
    heatShown: 0, hpShown: 0, hpGhost: 1, itemTarget: null, suspenseUntil: 0,
    res: { hl: { coin: {}, relic: {} }, hold: false }, // v1 res_hud 호환(유물 칸 원인 테두리) — v2 는 원인 문구를 director 가 띄운다
    note: null, hv: null,
  };
  const nameOfEnemy = (instId) => { const e = (S.real && S.real.enemies || []).find((x) => x.instId === instId); return e ? content.getEnemy(e.id).name : instId; };
  S.turnLog = createTurnLog(nameOfEnemy);
  S.species = content.getSpecies(run0.speciesId);
  S.style = actStyle(run0, run0.battle.kind);
  S.reduce = () => !!ctx.cycle.reduceFx;
  S.settings = () => ctx.state.settings || {};
  S.speed = () => { const s = S.settings(); return s.fastAnim ? (s.animSpeed || 1) : 1; };
  S.camera = createCamera({ reduceFx: S.reduce });
  S.cfg = cfgOf(ctx.raw2); // FX25 연출 강약 상수(tuning.json emphasis)
  S.tempo = createTempo(S.cfg); // 반복 압축 카운터(전투마다 새로)
  S.enemyTempo = createTempo(S.cfg, S.cfg.enemyRepeat);

  // 코인 뷰 캐시(코인·강화 상태 기준)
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
  const fresh = !params.resume && isFreshBattle(content, run0.battle);
  S.fresh = fresh;
  S.disp = fresh ? makeDispAtStart(content, run0.battle, { gold: run0.gold }) : makeDisp(content, run0.battle, { gold: run0.gold });
  S.hpShown = S.disp.player.hp;
  S.hpGhost = S.disp.player.hp / Math.max(1, S.disp.player.maxHp);
  S.heatShown = S.disp.player.heat;

  S.overlay = createOverlay({ reduceFx: S.reduce });
  S.stage = createStage({ ctx, content, species: S.species, reduceFx: S.reduce });
  S.ht = createHandTable({ ctx, content, viewOf: S.viewOf });
  S.audio = ctx.audio;

  S.refreshHeat = () => { try { S.hv = heatView(content, S.real); } catch { /* over */ } };
  S.refreshHeat();
  S.heatBust = (h) => { const t = S.hv && S.hv.table; return t ? t[Math.max(0, Math.min(10, Math.round(h)))].bust : 0; };

  const env = {
    ctx, content, audio: ctx.audio, stage: S.stage, overlay: S.overlay, ht: S.ht, flights: S.flights, pulse: S.pulse, res: S.res, camera: S.camera,
    get disp() { return S.disp; },
    get previewMap() { return S.previewMap; },
    viewOf: S.viewOf, reduce: S.reduce, tick: () => S.tick, speed: () => S.speed(),
    heatBust: (h) => S.heatBust(h),
    cfg: S.cfg, tempo: S.tempo, enemyTempo: S.enemyTempo,
    setSuspense: (until) => { S.suspenseUntil = Math.max(S.suspenseUntil, until); },
    clearSuspense: () => { S.suspenseUntil = 0; },
    p2Block: () => !!(S.p2Block && S.p2Block()), // FX26: 튜토리얼·해설 카드가 떠 있나
    bustPanelShow: (report) => { S.bustPanel = { report, at: S.tick + (S.reduce() ? 8 : 72), dismissed: false }; }, // FX29a
    noteCause: (rect, ticks) => { S.causeRect = rect; S.causeUntil = S.tick + ticks; },
    slowmo: (n) => { if (!S.reduce()) S.slowLeft = Math.max(S.slowLeft || 0, n); }, // 보스 처치: 틱 하나 걸러 하나만 진행(FX25)
    hitStop: (n) => { if (!S.reduce()) S.freeze = Math.min(3, Math.max(S.freeze || 0, n)); },
    onPlayerTurn: () => { S.refreshInfo(); },
    onPending: () => {},
    reconcile: (job) => { S.reconcile(job); },
    afterJob: (job) => { S.afterJob(job); },
    afterSkip: () => { S.afterSkip(); },
    recover: () => { S.recover(); },
  };
  S.dir = new DirectorV2(env);

  S.stage.sync(S.disp, { appear: false });
  if (fresh) {
    const events = introEvents(content, run0.battle);
    S.introEv = events;
    const coinIdx0 = coinIndex(run0.battle);
    S.dir.enqueue({ events, coinIdx: coinIdx0, final: run0.battle, intro: true, causes: attributeCausesV2(events, content, { coinIdx: coinIdx0 }) });
    S.resolving = true;
    const boss = S.disp.enemies.find((e) => e.size === 'boss' && e.kind === 'boss');
    if (boss) {
      const bi = bossIntro(bossesOf(ctx), boss.id);
      const first = bi && !cutsMuted(ctx) && !seenCut(S.settings(), bossKey(bi.id));
      // FX25: 보스 입장 = 화면 어두워짐 + 타이틀 카드 1.2초(대사 컷인은 그 위에 따로). 효과 줄이기에서도 같은 카드(암전만 정적).
      S.overlay.intro(boss.name, (bi && bi.scene) || (S.run.act >= 4 ? '최종 보스' : `${S.run.act}막 보스`), 72, 'boss');
      ctx.audio.playSfx('sfx_boss_phase', { semitones: -5 });
      if (first) {
        S.overlay.say({ name: bi.name, portrait: bi.portrait, text: bi.quote }, 150);
        try { ctx.state.patchSettings(seenCutPatch(S.settings(), bossKey(bi.id))); } catch { /* 저장 실패는 연출을 막지 않는다 */ }
      }
    } else if (run0.battle.kind === 'elite') {
      const el = S.disp.enemies.find((e) => e.kind === 'elite') || S.disp.enemies[0];
      if (el) {
        // TXT3: 정예 입장 대사(data/v2/enemies.json lines.intro) 를 타이틀 카드 부제로 — 대사가 있으면 읽을 시간을 조금 더 준다
        const def = content.getEnemy(el.id);
        const line = (def && def.lines && def.lines.intro) || null;
        S.overlay.intro(`정예 — ${el.name}`, line, line ? 64 : 44, 'elite');
        ctx.audio.playSfx('sfx_summon', { semitones: -4 });
      }
    }
    for (const u of S.stage.units.values()) { u.actor.summon({}); }
  }

  // ── 질의 ──
  S.pending = () => (S.disp.pending ? S.disp.pending : null);
  S.alive = () => S.disp.enemies.filter((e) => e.alive);
  S.targetOrFirst = () => {
    const live = S.alive();
    const t = live.find((e) => e.instId === S.targetId);
    return (t || live[0] || {}).instId || null;
  };

  S.refreshInfo = () => { S.infoCache.clear(); S.refreshHeat(); S.refreshPreview(); };

  /** 손 코인의 던질 수 있음: v2 는 판이 가득 차지 않으면 항상 던질 수 있다(비용·푸시·콜 없음). */
  S.handInfo = (inst) => {
    const key = `info|${inst}`;
    let v = S.infoCache.get(key);
    if (v) return v;
    v = { ok: false, reason: 'notInHand' };
    try {
      if (S.real && S.real.phase !== 'over' && S.real.hand.some((c) => c.inst === inst)) { const r = canToss(content, S.real, inst); v = { ok: r.ok, reason: r.reason }; }
    } catch { /* 손 밖 코인 */ }
    S.infoCache.set(key, v);
    return v;
  };

  /** 표기용(FX79): 코인의 지금 앞면·잭팟 확률 { pH, pJ } — 토스가 쓰는 값 그대로(던질 수 없는 상태여도 구한다). 손 밖이면 null. */
  S.chancesOf = (c) => {
    try { return S.real && c ? coinChances(content, S.real, S.real.hand.find((x) => x.inst === c.inst) || S.real.table.find((x) => x.inst === c.inst) || c) : null; } catch { return null; }
  };

  /** 던지기 직전 막대용 tossOdds(드라이런). 던질 수 없으면 null. 대상이 둘 이상이면 지금 겨냥한 적. */
  S.oddsOf = (inst) => {
    const target = S.alive().length >= 2 ? S.targetOrFirst() : null;
    const key = `odds|${inst}|${target || ''}`;
    if (S.infoCache.has(key)) return S.infoCache.get(key);
    let od = null;
    try { if (S.real && S.real.phase === 'toss' && !S.real.pending && S.real.hand.some((c) => c.inst === inst)) od = tossOdds(content, S.real, target ? { inst, target } : { inst }); } catch { od = null; }
    S.infoCache.set(key, od);
    return od;
  };

  /** 손패 위험 배지(FX26): inst → { pct, kind, byFace }. 값은 oddsOf(드라이런)와 같다. */
  S.badges = () => {
    const target = S.alive().length >= 2 ? S.targetOrFirst() : null;
    const key = `badges|${target || ''}`;
    if (S.infoCache.has(key)) return S.infoCache.get(key);
    const m = S.real ? handBadges(S.real.hand.map((c) => c.inst), S.oddsOf) : new Map();
    S.infoCache.set(key, m);
    return m;
  };

  /** 선택(또는 호버)한 코인의 최종 열기 범위 { min, max } — 게이지 점선용. */
  S.nextHeat = (inst) => {
    const od = inst ? S.oddsOf(inst) : null;
    if (!od) return null;
    const hs = Object.values(od.faces).filter(Boolean).map((f) => f.heatFinal);
    return hs.length ? { min: Math.min(...hs), max: Math.max(...hs) } : null;
  };

  S.refreshPreview = () => {
    S.previewMap.clear();
    let sum = { damage: 0, block: 0, heal: 0 };
    let phaseShift = [];
    S.previewMult = S.hv ? S.hv.table[Math.max(0, Math.min(10, S.real.player.heat))].mult : 100;
    try {
      if (S.real && S.real.phase !== 'over' && !S.real.pending) {
        const pv = cashoutPreview(content, S.real);
        for (const p of pv.coins) S.previewMap.set(p.inst, p);
        sum = { ...pv.total };
        S.previewMult = pv.mult;
        S.previewLethal = pv.lethal;
        phaseShift = pv.phaseShift || [];
      }
    } catch { /* 상태가 over */ }
    if (S.disp) for (const m of S.disp.enemies) m.shift = phaseShift.includes(m.instId); // FX28: 이번 정산으로 전환될 적
    S.preview = sum;
  };

  S.tossedThisTurn = () => !!(S.real && S.real.turnStats && S.real.turnStats.tosses > 0);

  // ── 상태 흐름 ──
  S.locked = () => S.resolving || !!S.ending;
  // 착지해서 판에 올라간 코인의 바운스 여운(≈0.13s)은 기다리지 않는다 — 정산을 누르면 그 비행은 바로 접는다(FX25)
  S.flightsIdle = () => { for (const f of S.flights.values()) if (f.visible && !(f.applied && f.t >= f.land + f.w(8))) return false; return true; };
  S.canAct = () => !S.dir.busy && S.flightsIdle() && !S.overlay.melting && !S.ending && !S.resolving && !S.overlay.speaking;
  S.canThrow = () => {
    if (S.resolving || S.ending || S.disp.pending || (S.real && S.real.pending)) return false;
    if (S.real.phase !== 'toss') return false;
    if (S.overlay.speaking) return false;
    if (S.tick < S.nextTossAt) return false;
    return !S.overlay.melting;
  };

  S.reconcile = (job) => {
    const st = S.run.battle || (job && job.final) || S.real;
    if (st && S.run.screen === 'battle') {
      S.disp = makeDisp(content, S.run.battle, { gold: S.run.gold });
      S.disp.goldDelta = 0;
      S.disp.gold = S.run.gold;
    }
  };

  S.afterJob = (job) => {
    if (job && job.events && job.events.some((e) => e.t === 'cashoutEnd')) {
      const lines = settleLines(summarizeEvents(job.events, nameOfEnemy), { multi: S.disp.enemies.length >= 2 });
      S.note = lines.length ? { lines, t: 0 } : null;
    }
    if (job && job.events && S.cashoutOver > 0 && job.events.some((e) => e.t === 'cashoutEnd' || e.t === 'victory')) {
      S.note = { lines: [...(S.note ? S.note.lines : []), { text: `초과 ${S.cashoutOver} — 적이 먼저 쓰러져서 남은 코인은 쓰이지 않았어요`, tone: 'warn' }], t: 0 };
      S.cashoutOver = 0;
    }
    if (S.dir.jobs.length === 0) {
      if (S.run.screen !== 'battle') { S.ending = { t: 0, screen: S.run.screen }; S.resolving = true; } else S.finishResolve();
    }
  };

  S.finishResolve = () => {
    if (S.dir.jobs.length) return;
    S.resolving = false;
    S.reconcileLight();
    S.refreshInfo();
    if (S.targetId && !S.alive().some((e) => e.instId === S.targetId)) S.targetId = null;
  };

  S.reconcileLight = () => {
    if (S.run.screen !== 'battle' || (S.flights.size && !S.flightsIdle())) return;
    const want = makeDisp(content, S.run.battle, { gold: S.run.gold });
    const d = S.disp;
    d.player = { ...want.player, heatBase: Math.min(want.player.heat, d.player.heatBase ?? want.player.heatBase) };
    for (const e of want.enemies) {
      const m = d.enemies.find((x) => x.instId === e.instId);
      if (m) { m.hp = e.hp; m.block = e.block; m.statuses = e.statuses; m.move = e.move; m.view = e.view; m.alive = e.alive; }
    }
    if (!S.dir.busy) {
      d.hand = want.hand;
      d.table = want.table.map((t) => ({ ...t, labelShow: true }));
      d.drawN = want.drawN; d.discardN = want.discardN; d.vanishN = want.vanishN; d.items = want.items; d.sealed = want.sealed;
      d.pending = want.pending;
      d.turn = want.turn;
    }
  };

  S.recover = () => {
    S.slowLeft = 0;
    S.flights.clear();
    S.overlay.clear();
    S.ctx.fx.clear();
    S.suspenseUntil = 0;
    S.camera.clear();
    if (S.run.screen === 'battle') {
      S.disp = makeDisp(content, S.run.battle, { gold: S.run.gold });
      S.stage.sync(S.disp);
      S.stage.relayout(S.disp, true);
      for (const u of S.stage.units.values()) if (!S.disp.enemies.some((e) => e.instId === u.instId && e.alive)) { u.gone = true; u.actor.dead = true; }
    }
    S.afterSkip();
  };

  S.afterSkip = () => {
    S.slowLeft = 0;
    for (const f of S.flights.values()) if (f.spin && f.spin.stop) f.spin.stop();
    S.flights.clear();
    S.overlay.clear();
    S.ctx.fx.clear();
    S.suspenseUntil = 0;
    S.camera.clear();
    S.stage.relayout(S.disp, true);
    for (const u of S.stage.units.values()) { if (u.dying) { u.gone = true; u.actor.dead = true; } }
    if (S.run.screen === 'battle') S.finishResolve();
    else { S.ending = { t: 0, screen: S.run.screen }; S.resolving = true; }
  };

  // ── 행동 ──
  S.act = (action) => {
    // 튜토리얼 전투(S.hooks): 안내 단계가 허용한 행동만 통과시키고, 토스 직전에 시나리오 결과로 RNG 를 맞춘다.
    if (S.hooks) {
      if (S.hooks.allowAct && !S.hooks.allowAct(action)) { S.ctx.audio.playSfx('sfx_ui_cancel'); if (S.hooks.denied) S.hooks.denied(action); return null; }
      if (S.hooks.beforeAct) S.hooks.beforeAct(action);
    }
    const before = S.run.battle;
    const r = dispatchRun(content, S.run, { type: 'battle', action });
    if (r.events[0] && r.events[0].t === 'rejected') { S.reject(r.events[0].detail || r.events[0].reason); return null; }
    S.run = r.run;
    ctx.state.commitRun(r.run); // SV1: 선택 대기 중에도 저장 — 새로고침해도 같은 선택창(엿보고 되돌리기 차단)
    S.real = r.run.battle || before;
    const bustEv = r.battleEvents.find((e) => e.t === 'bust');
    if (bustEv) { // FX29a: 터짐 결과 패널 데이터 — 토스 직전 판(before)의 정산 예상을 "소실"로
      let pv = null;
      try { pv = cashoutPreview(content, before); } catch { /* 미리보기 실패는 0 으로 */ }
      bustEv.report = bustReportFrom({ events: r.battleEvents, preview: pv, species: S.species, content });
    }
    S.turnLog.feed(r.battleEvents, before.turn);
    if (r.run.outcome === 'defeat' && !(r.run.x && r.run.x.abandoned)) {
      const cause = defeatCause(S.turnLog);
      ctx.state.defeatLog = { cause, tip: defeatTip(cause, S.turnLog), turns: S.turnLog.last(3).map(turnLine) };
    }
    if (S.onEvents) S.onEvents(r.battleEvents);
    S.infoCache.clear();
    const idx = coinIndex(before, r.run.battle);
    const job = { events: r.battleEvents, coinIdx: idx, final: r.run.battle, causes: attributeCausesV2(r.battleEvents, content, { coinIdx: idx }) };
    return { job, run: r.run, events: r.battleEvents };
  };

  S.reject = (reason, inst = null) => {
    S.ctx.audio.playSfx('sfx_ui_cancel');
    if (reason === 'tableFull') ctx.ui.toast('판이 가득 찼어요. 정산해서 비워요', { tone: 'warn', frames: 60 });
    else if (isAutoCurseReason(reason)) {
      const c = inst && S.real ? S.real.hand.find((h) => h.inst === inst) : null;
      ctx.ui.toast(cantTossLine('curseAuto', { timing: c ? content.getCoin(c.id).curse?.timing : null }), { tone: 'warn', frames: 80 });
    }
    else if (reason === 'pendingChoice') ctx.ui.toast('먼저 선택을 끝내요', { tone: 'warn', frames: 60 });
  };

  /** 코인 던지기. from = 코인 중심(드래그 중이면 손가락 위치), flick 0~16. */
  S.throwCoin = (inst, { from = null, flick = 0, targetId = null } = {}) => {
    if (!S.canThrow()) return false;
    const idx = S.disp.hand.findIndex((c) => c.inst === inst);
    if (idx < 0) return false;
    const info = S.handInfo(inst);
    if (!info.ok) { S.reject(info.reason, inst); return false; }
    const coin = S.disp.hand[idx];
    const handFrom = S.ht.handCenter(inst, idx, S.disp.hand.length);
    const action = { type: 'toss', inst };
    if (S.alive().length >= 2) action.target = targetId || S.targetOrFirst();
    const res = S.act(action);
    if (!res) return false;
    const ev = res.events.find((e) => e.t === 'toss' && e.inst === inst);
    S.disp.hand.splice(idx, 1);
    S.ht.leaveGhost(handFrom.x, handFrom.y);
    const bustEv = res.events.find((e) => e.t === 'bustCheck' && e.inst === inst) || null;
    const slot = tableSlot(ev.tableIndex);
    // FX25: 사건의 tier 로 연출 길이를 정한다 — 반복되는 약한 토스는 압축, 서스펜스·특별한 사건은 100%.
    const maxHp = Math.max(1, S.disp.player.maxHp);
    const tier = tossTier({ pBust: bustEv ? bustEv.pBust : 0, bust: !!(bustEv && bustEv.bust), jackpot: ev.face === 'J', heat: ev.heatAfter, hpPct: (S.disp.player.hp / maxHp) * 100 }, S.cfg);
    const instant = skipsMotion(tier, S.speed());
    let k = S.tempo.note('toss', tier);
    if (tier === 2) k = Math.max(k, 0.7);
    if (instant) k = 0.2;
    const fl = new FlightV2({ ev, coin, view: S.viewOf(coin), from: from || handFrom, to: { x: slot.cx, y: slot.cy }, speed: S.speed(), reduceFx: S.reduce(), flick, bust: bustEv, k, noSuspense: instant });
    fl.bustEv = bustEv;
    fl.tier = tier;
    fl.N = BLUR_TICKS[S.speed()] ?? 20;
    S.flights.set(inst, fl);
    S.lastTossStart = S.tick;
    S.lastLand = fl.land;
    // 입력 잠금: 위험이 낮은 토스(tier ≤ 1)는 착지 전에 다음 코인을 던질 수 있다(결과는 이미 확정, 판정 공개만 늦다)
    S.nextTossAt = tier <= 1 ? S.tick + Math.max(6, Math.round((fl.land - 1) * (S.cfg.releasePct / 100))) : nextTossStart(S.tick, fl.tl);
    S.dir.enqueue(res.job);
    S.sel = null;
    S.refreshPreview();
    return true;
  };

  S.cashout = () => {
    if (!S.canAct()) { S.buffered = 'cashout'; return false; }
    if (S.disp.pending) return false;
    S.cashoutOver = [...S.previewMap.values()].reduce((a, x) => a + (x.over ? x.wouldDamage : 0), 0);
    const res = S.act({ type: 'cashout' });
    if (!res) return false;
    for (const [k, f] of S.flights) if (f.applied) { if (f.spin && f.spin.stop) f.spin.stop(); S.flights.delete(k); } // 바운스 여운 접기
    S.resolving = true;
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

  S.itemActions = (slot) => legalActions(content, S.real).filter((a) => a.type === 'useItem' && a.slot === slot);

  S.abandon = () => {
    const r = dispatchRun(content, S.run, { type: 'abandon' });
    if (r.events[0] && r.events[0].t === 'rejected') return false;
    S.run = r.run;
    ctx.state.commitRun(r.run);
    return true;
  };

  S.flickOf = (vy) => flickAmount(vy);
  /** 배경 변형 기술자(FX25): 막 안의 층·엘리트/보스·보스 단계·열기. 입력이 같으면 같은 객체를 돌려준다. */
  S.ambience = () => {
    const node = S.run.map && S.run.nodeId ? S.run.map.nodes.find((n) => n.id === S.run.nodeId) : null;
    const boss = S.disp.enemies.find((e) => e.kind === 'boss' && e.size === 'boss');
    const heat = Math.round(S.heatShown);
    const key = `${S.run.act}|${node ? node.row : 1}|${S.run.map ? S.run.map.rows : 8}|${S.real ? S.real.kind : 'combat'}|${boss ? boss.phase : 0}|${heat >= 9 ? 9 : heat >= 7 ? 7 : 0}`;
    if (!S._amb || S._amb.key !== key) S._amb = { key, a: ambienceFor({ act: S.run.act, row: node ? node.row : 1, rows: S.run.map ? S.run.map.rows : 8, kind: S.real ? S.real.kind : 'combat', phase: boss ? boss.phase : 0, heat }) };
    return S._amb.a;
  };
  /** 배경 사이클·오라 단계: 현재 열기의 터질 확률(0..3). */
  S.heatStage = () => bustStage(S.heatBust(S.heatShown));
  S.handSlots = handSlots;

  return S;
}

/** 틱마다: 표시 보조값(게이지·체력·미리보기) 갱신 + 비행 진행. */
export function tickSession(S) {
  S.tick++;
  if (S.note && ++S.note.t > 170) S.note = null;
  const d = S.disp;
  const p = d.player;
  if (S.heatShown < p.heat) { if (S.reduce() || S.tick % 2 === 0) S.heatShown += 1; } else if (S.heatShown > p.heat) S.heatShown = Math.max(p.heat, S.heatShown - 1);
  S.hpShown = S.hpShown > p.hp ? Math.max(p.hp, S.hpShown - Math.max(1, Math.ceil((S.hpShown - p.hp) / 6))) : Math.min(p.hp, S.hpShown + Math.max(1, Math.ceil((p.hp - S.hpShown) / 6)));
  const f = p.hp / Math.max(1, p.maxHp);
  S.hpGhost = S.hpGhost > f ? Math.max(f, S.hpGhost - 0.01) : f;
  S.previewShown.damage = countStep(S.previewShown.damage, S.preview.damage, 8);
  S.previewShown.block = countStep(S.previewShown.block, S.preview.block, 8);
  S.previewShown.heal = countStep(S.previewShown.heal, S.preview.heal, 8);
  for (const k of Object.keys(S.res.hl.relic)) if (--S.res.hl.relic[k] <= 0) delete S.res.hl.relic[k];
  for (const k of Object.keys(S.res.hl.coin)) if (--S.res.hl.coin[k] <= 0) delete S.res.hl.coin[k];
  const pu = S.pulse;
  for (const k of ['gauge', 'pile', 'cashout', 'mult', 'hp']) if (pu[k] > 0) pu[k]--;
  for (const k of Object.keys(pu.relic)) if (pu.relic[k] > 0) pu.relic[k]--;
  for (const k of Object.keys(pu.item)) if (pu.item[k] > 0) pu.item[k]--;
  for (const e of d.table) {
    if (e.anim) e.anim.t = Math.min(e.anim.frames.length - 1, e.anim.t + 1);
    if (e.appear > 0) e.appear--;
    if (e.pulse > 0) e.pulse--;
  }
  for (const [inst, fl] of S.flights) {
    for (const cue of fl.step()) S.dir.cue(fl, cue);
    if (fl.spin && fl.t >= fl.spinStop) { if (fl.spin.stop) fl.spin.stop(); fl.spin = null; }
    if (fl.finished && fl.applied) S.flights.delete(inst);
    else if (fl.t > fl.tl.length + 200) S.flights.delete(inst);
  }
  S.camera.update();
}
