// 전투 화면(K2): 던지기 연출 · 정산 · 적 턴을 battleEvents 로 재생한다. 입력은 포인터(드래그·클릭)·터치·키보드.
// 모델·연출은 src/client/battle/*.js(model 순수·테스트됨, director 시퀀서, session 행동·상태, hud/stage/handtable 그리기).
import { pouchCoinFilter } from '../battle/need_art.js';
import { cantTossLine } from '../battle/cant_toss.js';
import { createUi } from '../gfx/widgets.js';
import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../text.js';
import { createHoldMachine, avoid as setTipAvoid } from '../tooltip.js';
import { sceneForRunScreen } from '../nav.js';
import { bossRep } from '../story.js';
import { faceOddsPct } from '../../shared/toss.js';
import { createSession, tickSession } from '../battle/session.js';
import { drawTopBar, drawRelicCell, drawGauge, drawLuck, drawBottomLeft, drawCashout } from '../battle/hud.js';
import { tipFor, drawTip } from '../battle/tips.js';
import { handKeyIndex, dragState } from '../battle/model.js';
import { createRelicTray } from '../gfx/relictray.js';
import { HUD_H, RELIC, tableSlot, TABLE_HIT, CALL, CASHOUT, MENU, inRect, INFO_Y, PENDING_Y, touchRect } from '../battle/geom.js';
import { strokeRect } from '../battle/draw.js';
import { drawResBubbles, drawMojoFx, drawStreakNote } from '../battle/res_hud.js';
import { resLabelRect } from '../battle/resource_log.js';
import { installDebug } from '../battle/debug.js';
import { createExplainCard } from '../explain/card.js';
import { CONCEPT_BY_ID, conceptWithInfo } from '../explain/concepts.js';
import { battleTargets, resolveDeadSubject } from '../explain/targets.js';
import { createBattleTutorial } from '../tutorial/battle_tutorial.js';
import { makeTutorialCtx } from '../tutorial/sandbox.js';
import { createBattleSceneV2 } from './battle_v2.js';
import { Z, createLayers } from '../gfx/zlayers.js';
import { hasV2, pickRulesVersion } from '../rules.js';

const NEED_ART = (content, run, bosses) => {
  const ids = new Set([content.getSpecies(run.speciesId).sprite]);
  const addEnemy = (id) => {
    const d = content.getEnemy(id);
    ids.add(d.art);
    const rep = d.kind === 'boss' ? bossRep(bosses, id) : null; // 보스 대사 컷인 초상화
    if (rep && rep.portrait) ids.add(rep.portrait);
    for (const s of d.satellites || []) ids.add(s.art);
    for (const p of d.party || []) addEnemy(p);
    for (const m of Object.values(d.moves || {})) for (const e of m.effects || []) if (e.op === 'summon' && e.enemy) { try { addEnemy(e.enemy); } catch { /* 모르는 적 */ } }
  };
  for (const e of run.battle.enemies) addEnemy(e.id);
  return ids;
};

function createBattleSceneV1(baseCtx) {
  let ctx = baseCtx; // 튜토리얼 전투(params.tutorial)에서는 메모리 전용 샌드박스 ctx 로 바뀐다
  let S = null;
  let ui = null;
  let hold = null;
  let hot = [];
  let press = null;
  let drag = null;
  let mouse = { x: 0, y: 0, type: 'mouse' };
  let hover = null;
  let lastHoverKey = null;
  let pin = null;
  let loading = true;
  let t = 0;
  let leaving = false;
  let V = null;
  let tut = null; // 튜토리얼 전투의 스포트라이트 컨트롤러
  let isTutorial = false;
  let exCard = null; // 상황 해설 카드("방금 일어난 일")
  let exCalm = 0;
  let tray = null; // 유물 트레이(+N)
  const layers = createLayers();
  let tipUp = false; // 이번 프레임에 툴팁이 그려지는가 — 안내 줄이 비켜 준다(FX20)

  const keyOf = (p) => {
    if (!p) return null;
    switch (p.kind) {
      case 'handCoin': return `hc:${S.disp.hand[p.index] && S.disp.hand[p.index].inst}`;
      case 'tableCoin': return `tc:${S.disp.table[p.index] && S.disp.table[p.index].inst}`;
      case 'enemy': case 'intent': return `${p.kind}:${p.id}`;
      case 'status': return `st:${p.owner}:${p.status}`;
      case 'relic': return `rl:${p.id}`;
      case 'item': return `it:${p.slot}`;
      case 'call': return `call:${p.face}`;
      case 'pile': return `pile:${p.pile}`;
      case 'resLabel': return `rs:${p.inst}`;
      default: return p.kind;
    }
  };

  // ── 선택·히트 ──
  function pick(x, y) {
    const hi = S.ht.hitHand(V, x, y);
    if (hi >= 0) return { kind: 'handCoin', index: hi, rect: handRect(hi) };
    for (let i = S.disp.table.length - 1; i >= 0; i--) { // 테이블 위 「공명 ×n」 라벨(호버·길게 누르기 → 단계표)
      const e = S.disp.table[i];
      if (!(e.streakAt >= 2 && e.resOn) || e.hidden) continue;
      const rr = resLabelRect(tableSlot(i), e.streakAt);
      if (inRect(rr, x, y)) return { kind: 'resLabel', inst: e.inst, n: e.streakAt, rect: rr };
    }
    const ti = S.ht.hitTable(V, x, y);
    if (ti >= 0) { const s = tableSlot(ti); return { kind: 'tableCoin', index: ti, rect: { x: s.x, y: s.y, w: 32, h: 32 } }; }
    for (let i = hot.length - 1; i >= 0; i--) if (inRect(hot[i], x, y)) return hot[i];
    return null;
  }
  function handRect(i) {
    const c = S.disp.hand[i];
    const p = S.ht.handCenter(c.inst, i, S.disp.hand.length);
    return { x: p.x - 16, y: p.y - 16, w: 32, h: 32 };
  }
  const enemyAt = (x, y) => {
    for (const u of S.stage.units.values()) {
      if (u.dying || u.gone) continue;
      const cx = Math.round(u.actor.x);
      if (x >= cx - 44 && x < cx + 44 && y >= 90 && y < 250) return u.instId;
    }
    return null;
  };

  // ── 입력 동작 ──
  function selectCoin(inst) {
    S.sel = S.sel === inst ? null : inst;
    S.callSel = S.callSel && S.real.player.callsLeft > 0 ? S.callSel : null;
    ctx.audio.playSfx('sfx_ui_click');
  }
  function throwSelected(from = null) {
    if (!S.sel) return;
    const ok = S.throwCoin(S.sel, { from });
    if (!ok) { const i = S.disp.hand.findIndex((c) => c.inst === S.sel); void i; }
  }
  function toggleCall(face) {
    if (S.real.player.callsLeft <= 0) { ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast('콜을 다 썼어요', { tone: 'warn', frames: 50 }); return; }
    S.callSel = S.callSel === face ? null : face;
    ctx.audio.playSfx('sfx_ui_click');
  }
  let lastSettleKey = 0;
  let tipKey = ''; // 마지막으로 "본 개념"에 기록한 툴팁 대상
  function cycleSpeed() {
    const next = { 1: 1.5, 1.5: 2, 2: 1 }[S.speed()] || 1;
    ctx.state.patchSettings({ fastAnim: next > 1, animSpeed: next });
    ctx.audio.playSfx('sfx_ui_click');
    ctx.ui.toast(`연출 속도 ${next}×`, { frames: 50 });
  }
  function openMenu() {
    if (ui.hasModal()) return;
    ui.modal({
      title: '일시 정지',
      width: ctx.touch ? 300 : 400,
      body: ctx.touch ? '전투는 자동 저장돼요.' : '전투는 자동 저장돼요. 키보드: 1~5 코인 선택 · Enter 던지기 · Space 정산(테이블이 비면 턴 종료) · H/T 콜 · A/S/D 소모품 · P 더미 · V 연출 속도',
      buttons: [
        { label: '설정', onClick: () => ctx.scenes.push('settings', { returnTo: 'battle' }) },
        { label: '런 포기', variant: 'danger', onClick: () => ui.modal({ title: '런을 포기할까요?', body: '이번 런이 여기서 끝나고 결과 화면으로 가요. 점수는 보이지만 최고 기록에는 들어가지 않아요.', buttons: [{ label: '포기', variant: 'danger', onClick: abandon }, { label: '취소' }] }) },
        { label: '계속하기' },
      ],
    });
  }
  function abandon() { if (S.abandon()) leave(); }
  function openPile(pile) {
    const b = S.real;
    const list = (arr) => arr.map((c) => ({ ...c }));
    ctx.scenes.push('pouchView', { mode: 'battle', from: 'battle', pile, piles: { draw: list(b.drawPile), discard: list(b.discardPile), vanish: list(b.vanishPile), hand: list(b.hand), table: list(b.table) } });
  }
  function clickHot(p, ev) {
    switch (p.kind) {
      case 'menu': openMenu(); break;
      case 'speed': cycleSpeed(); break;
      case 'cashout': {
        if (S.disp.pending) break;
        // 터치는 오터치가 쉬워서, 던질 수 있는 코인이 손에 남은 채 턴을 끝내려 하면 한 번 묻는다(JA-11)
        const left = S.disp.hand.filter((c) => S.handInfo(c.inst).ok).length;
        if (ctx.touch && !isTutorial && S.disp.table.length === 0 && left > 0 && S.canAct() && !ui.hasModal()) {
          ui.modal({ title: '턴을 끝낼까요?', body: `아직 던질 수 있는 코인이 ${left}장 남았어요.`, buttons: [{ label: '턴 종료', onClick: () => S.cashout() }, { label: '돌아가기' }] });
          break;
        }
        S.cashout();
        break;
      }
      case 'call': toggleCall(p.face); break;
      case 'pile': openPile(p.pile); break;
      case 'relic':
        if (p.manual) S.useRelic(p.id);
        break;
      case 'item': useItemSlot(p.slot); break;
      case 'enemy': case 'intent': case 'player': {
        if (S.itemTarget && p.id) { finishItemTarget(p.id); break; }
        if (p.id && S.alive().length >= 2) { S.targetId = p.id; ctx.audio.playSfx('sfx_ui_click'); }
        break;
      }
      case 'pendingSkip': S.choose(0, true); break;
      default: break;
    }
    void ev;
  }
  function useItemSlot(slot) {
    if (S.disp.items[slot] == null) return;
    if (!S.canAct()) { ctx.ui.toast('연출이 끝나면 쓸 수 있어요', { tone: 'info', frames: 40 }); return; }
    const acts = S.itemActions(slot);
    if (!acts.length) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    if (acts.length === 1) S.useItem(slot, acts[0].target || null);
    else { S.itemTarget = { slot, targets: acts.map((a) => a.target) }; ctx.ui.toast('대상을 고르세요 (Esc 취소)', { frames: 90 }); }
  }
  function finishItemTarget(id) {
    const it = S.itemTarget;
    if (!it || !it.targets.includes(id)) return;
    S.itemTarget = null;
    S.useItem(it.slot, id);
  }

  function onDown(ev) {
    if (loading || S.ending) return;
    pin = null;
    const p = pick(ev.x, ev.y);
    press = { x: ev.x, y: ev.y, p, type: ev.pointerType, moved: false, wasResolving: S.resolving };
    if (ev.pointerType && ev.pointerType !== 'mouse') hover = p;
    hold.down(ev.x, ev.y, keyOf(p), ev.pointerType || 'mouse');
    if (p && p.kind === 'cashout') V.pressKind = 'cashout';
    if (p && p.kind === 'handCoin') {
      const c = S.disp.hand[p.index];
      const ctr = S.ht.handCenter(c.inst, p.index, S.disp.hand.length);
      drag = { inst: c.inst, sx: ev.x, sy: ev.y, cx: ctr.x, cy: ctr.y, x: ctr.x, y: ctr.y, active: false, armed: false, vy: 0 };
    }
  }
  function onDrag(ev) {
    if (!drag) return;
    const ds = dragState(drag.sx, drag.sy, ev.x, ev.y);
    if (!drag.active && Math.hypot(ev.x - drag.sx, ev.y - drag.sy) > 4) { drag.active = true; hold.cancel(); S.sel = drag.inst; }
    if (!drag.active) return;
    drag.x = Math.max(8, Math.min(632, drag.cx + ds.dx));
    drag.y = Math.max(40, Math.min(352, drag.cy + ds.dy));
    drag.vy = ev.dy;
    const was = drag.armed;
    drag.armed = ds.armed && S.canThrow();
    if (drag.armed && !was) ctx.audio.playSfx('sfx_ui_hover');
    ctx.cursorFrame = drag.armed ? 1 : 0;
  }
  function onUp(ev) {
    hold.up();
    V.pressKind = null;
    ctx.cursorFrame = 0;
    if (ev.pointerType && ev.pointerType !== 'mouse') { hover = null; lastHoverKey = null; }
    const d = drag;
    drag = null;
    const pr = press;
    press = null;
    if (loading || !pr) return;
    if (ev.afterLongPress) return;
    if (d && d.active) {
      const dy = ev.y - d.sy;
      if (dy <= -24 && S.canThrow()) {
        const tgt = S.alive().length >= 2 ? enemyAt(ev.x, ev.y) : null;
        S.sel = d.inst;
        S.throwCoin(d.inst, { from: { x: d.x, y: d.y }, flick: S.flickOf(d.vy), targetId: tgt });
      }
      return;
    }
    // 연출 중 빈 곳을 탭하면 건너뛰기
    const up = pick(ev.x, ev.y);
    if (S.overlay.speaking && !S.ending && (!up || up.kind === 'enemy' || up.kind === 'player')) { S.overlay.endSpeech(); return; } // 보스 대사 컷인 넘기기
    if (S.resolving && S.dir.busy && !S.ending && (!up || up.kind === 'enemy' || up.kind === 'player')) { S.dir.skip(); return; }
    // 선택 대기: 테이블/손패 코인 고르기
    const pend = S.disp.pending;
    if (pend && up) {
      if (up.kind === 'tableCoin') { const e = S.disp.table[up.index]; const i = pend.options.indexOf(e.inst); if (i >= 0) { S.choose(i); return; } }
      if (up.kind === 'handCoin') { const e = S.disp.hand[up.index]; const i = pend.options.indexOf(e.inst); if (i >= 0) { S.choose(i); return; } }
    }
    if (up && up.kind === 'handCoin') {
      if (pend) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
      selectCoin(S.disp.hand[up.index].inst);
      return;
    }
    if (up && up.kind === 'tableCoin') {
      if (S.sel && !pend) throwSelected();
      return;
    }
    if (up) { clickHot(up, ev); return; }
    const en = enemyAt(ev.x, ev.y);
    if (en) { clickHot({ kind: 'enemy', id: en }, ev); return; }
    if (inRect(TABLE_HIT, ev.x, ev.y) && S.sel && !pend) { throwSelected(); return; }
    if (S.sel) S.sel = null;
    if (S.itemTarget) S.itemTarget = null;
  }
  function onKey(ev) {
    if (loading) return;
    const k = ev.key;
    if (ui.hasModal()) { ui.onInput(ev); return; }
    if (S.ending) return;
    if (k === 'Escape') {
      if (S.overlay.speaking) { S.overlay.endSpeech(); return; }
      if (S.itemTarget) { S.itemTarget = null; return; }
      if (S.sel) { S.sel = null; return; }
      if (S.resolving && S.dir.busy) { S.dir.skip(); return; }
      openMenu();
      return;
    }
    if (S.resolving && S.dir.busy && (k === ' ' || k === 'Enter' || k === 'e')) { S.dir.skip(); return; }
    const hi = handKeyIndex(k);
    if (hi >= 0 && hi < S.disp.hand.length) {
      const c = S.disp.hand[hi];
      const pend = S.disp.pending;
      if (pend) { const i = pend.options.indexOf(c.inst); if (i >= 0) S.choose(i); return; }
      selectCoin(c.inst);
      return;
    }
    switch (k) {
      case 'Enter': throwSelected(); break;
      case ' ': case 'e': {
        if (S.disp.pending) { S.choose(0, true); break; }
        // Space 한 번 = 정산, 테이블이 빈 뒤의 Space = 턴 종료 — 정산 직후 연타로 턴이 날아가지 않게 잠깐 막는다
        const emptyTable = S.disp.table.length === 0;
        if (emptyTable && ctx.now() - lastSettleKey < 900) break;
        if (!emptyTable) lastSettleKey = ctx.now();
        S.cashout();
        break;
      }
      case 'v': cycleSpeed(); break;
      case 'h': toggleCall('H'); break;
      case 't': toggleCall('T'); break;
      case 'Tab': { const live = S.alive(); if (live.length >= 2) { const i = live.findIndex((e) => e.instId === S.targetOrFirst()); S.targetId = live[(i + (ev.shift ? live.length - 1 : 1)) % live.length].instId; } break; }
      case 'p': openPile('draw'); break;
      case 'a': useItemSlot(0); break;
      case 's': useItemSlot(1); break;
      case 'd': useItemSlot(2); break;
      default: break;
    }
  }
  // C 키는 앞 → 뒤 → 해제 순환
  function cycleCall() {
    if (S.callSel === null) toggleCall('H');
    else if (S.callSel === 'H') { S.callSel = 'T'; ctx.audio.playSfx('sfx_ui_click'); } else { S.callSel = null; ctx.audio.playSfx('sfx_ui_click'); }
  }

  /** 상황 해설 카드 표시. auto 면 본 기록에 남기고(한 번만), 디버그 force 는 기록하지 않는다. */
  function showExplain(item, auto = true) {
    const c0 = CONCEPT_BY_ID[item.id];
    if (!c0 || !c0.target || !S) return false;
    const c = conceptWithInfo(c0, item.info); // 이번 원인을 본문에 넣은 사본(K11)
    hold.cancel(); hover = null; pin = null;
    exCard.show({
      concept: c, rects: () => battleTargets(S, c.target, item),
      onDone: ({ off }) => { if (off) { try { ctx.state.patchSettings({ tutorialHints: false }); ctx.explain.clearQueue(); } catch { /* 무시 */ } } },
    });
    if (auto) ctx.explain.mark(c.id);
    return true;
  }
  /** 연출이 모두 끝나 입력 가능한 조용한 순간(큐가 비었을 때)에만, 한 전투 최대 3장. */
  function explainTick() {
    if (!exCard || exCard.active || isTutorial || ui.hasModal() || (tut && tut.active)) return;
    const calm = S.canAct() && !S.dir.busy && S.dir.jobs.length === 0 && !S.disp.pending && !S.ending && !S.buffered && !(drag && drag.active);
    if (!calm) { exCalm = 0; return; }
    if (++exCalm < 12) return; // 사건 연출이 끝난 직후(≤0.5초)
    const it = ctx.explain.nextBattle((q) => resolveDeadSubject(S, q)); // 그새 죽은 대상은 다음 적이 아니라 과거형 카드로(FX8)
    if (it) showExplain(it);
  }

  /** 전투를 끝낸 사건의 해설: 승패 연출이 끝난 뒤 화면을 넘기기 전에 띄운다(true = 카드를 띄웠다). */
  function endingExplain() {
    if (isTutorial || !exCard || ui.hasModal() || !ctx.explain.enabled() || !ctx.explain.queued().length) return false;
    if (++S.ending.quiet < 12) return true; // 연출 직후 0.2초 숨 고르기(그 사이 이동 금지)
    const it = ctx.explain.nextBattle((q) => resolveDeadSubject(S, q));
    return it ? showExplain(it) || false : false;
  }
  function leave() {
    if (leaving) return;
    leaving = true;
    if (!isTutorial) ctx.explain.clearQueue(); // 이월 금지
    if (isTutorial) { endTutorial(S.run.screen !== 'battle' && S.run.screen !== 'over' ? 'finished' : 'skipped'); return; }
    if (S.run.screen === 'over') { // 사망 카드(결과 화면)가 누가 쓰러뜨렸는지 알 수 있게 직전 전투 메모를 남긴다
      try {
        const list = S.disp.enemies.filter((e) => e.alive);
        const e0 = (list[0] || S.disp.enemies[0]) || null;
        const kind = e0 ? ctx.content.getEnemy(e0.id).kind : null;
        ctx.storyMemo = { bossId: kind === 'boss' ? e0.id : null, kind, act: S.run.act };
      } catch { ctx.storyMemo = null; }
    }
    ctx.scenes.go(sceneForRunScreen(S.run.screen));
  }
  /** 튜토리얼 전투 종료: 완료·건너뛰기 모두 tutorialDone 을 기록하고 허브로(세이브의 런은 건드리지 않는다). */
  function endTutorial(result) {
    leaving = true;
    try { baseCtx.state.patchSettings({ tutorialDone: true }); } catch { /* 저장 실패해도 진행 */ }
    baseCtx.scenes.go('hub', { tutorial: result });
  }

  // ── 렌더 보조 ──
  function buildView() {
    const d = S.disp;
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const pend = d.pending;
    const opts = pend ? new Set(pend.options) : null;
    V = V || {};
    Object.assign(V, {
      disp: d, content: ctx.content, run: S.run, real: S.real, t, pulse: S.pulse, res: S.res, mojoShown: S.mojoShown, mojoFx: S.mojoFx, clock: ctx.cycle.clock, reduceFx: S.reduce(), speed: S.speed(), hover,
      hpShown: S.hpShown, hpGhost: S.hpGhost, luckShown: S.luckShown, luckPulse: S.pulse.luck, mojoPulse: S.pulse.mojo,
      gaugeShown: S.gaugeShown, effSafe: S.effSafe(), locked: S.locked(), callSel: S.callSel, previewShown: S.previewShown, previewMap: S.previewMap,
      mult: S.mult(), pendingUi: !!pend, itemTargetSlot: S.itemTarget ? S.itemTarget.slot : -1, flights: S.flights, selInst: S.sel, hoverInst: hh ? hh.inst : null,
      dragInst: drag && drag.active ? drag.inst : null, dragPos: drag && drag.active ? { x: drag.x, y: drag.y } : null, dragArmed: drag ? drag.armed : false,
      handInfo: S.handInfo, viewOf: S.viewOf, melting: S.overlay.meltActive, pendingOpts: opts && d.table.some((c) => opts.has(c.inst)) ? opts : null,
      pendingHand: opts && d.hand.some((c) => opts.has(c.inst)) ? opts : null, showProb: S.settings().showProb !== false, colorAssist: !!S.settings().colorAssist,
      targetId: S.targetOrFirst(), selReady: !!(S.sel && S.handInfo(S.sel).ok && !pend), hasCallPending: false,
    });
    const si = S.sel || (hh && hh.inst);
    V.bust = S.bustView(si); // [FX9] { pct(최대), min, exact, detail } — 판정 직전 최종 트립 기준
    V.bustPct = V.bust.pct;
    V.lastRoll = S.overlay.lastRoll;
    const det = si && V.bust.detail ? Object.values(V.bust.detail) : null;
    V.nextTrip = si ? (det && det.length ? Math.max(...det.map((f) => f.trip)) : d.player.trip + (S.handInfo(si).tripGain || 1)) : null;
    return V;
  }

  /** 정산 직후 1.5초 요약: "피해 21 → 방어 15 흡수 → 6"(HW-04). */
  function drawSettleNote(g) {
    const n = S.note;
    if (!n) return;
    const fade = n.t > 110 ? (130 - n.t) / 20 : Math.min(1, (n.t + 1) / 6);
    const w = 232;
    const h = 8 + n.lines.length * 12;
    const x = 320 - (w >> 1);
    const y = 112;
    g.globalAlpha = 0.86 * fade;
    g.fillStyle = PAL[0];
    g.fillRect(x, y, w, h);
    g.globalAlpha = fade;
    g.fillStyle = PAL[3];
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y + h - 1, w, 1);
    n.lines.forEach((l, i) => drawText(g, l.text, 320, y + 5 + i * 12, { font: 'sm', align: 'center', color: l.tone === 'bad' ? C.orange_3 : l.tone === 'warn' ? C.yellow_3 : C.cyan_3 }));
    g.globalAlpha = 1;
  }

  function drawInfoLine(g) {
    const d = S.disp;
    const pend = d.pending;
    if (pend) {
      const txt = { flip: '뒤집을 테이블 코인을 고르세요', retoss: '다시 던질 테이블 코인을 고르세요', discard: '버릴 손패 코인을 고르세요', vanish: '소멸시킬 코인을 고르세요' }[pend.kind] || '코인을 고르세요';
      drawPanel(g, 'ui_frame_neon', 112, PENDING_Y, 416, 24);
      drawText(g, txt, 300, PENDING_Y + 6, { font: 'md', align: 'center', color: C.yellow_4, shadow: true });
      const r = { x: 448, y: PENDING_Y + 3, w: 74, h: 18 };
      const hv = hover && hover.kind === 'pendingSkip';
      drawPanel(g, 'ui_button', r.x, r.y, r.w, r.h, { frame: hv ? 1 : 0 });
      drawText(g, '건너뛰기', r.x + 37, r.y + 4, { font: 'sm', align: 'center', color: C.white, shadow: true });
      hot.push({ ...touchRect(r, 40), x: r.x - 2, w: r.w + 4, kind: 'pendingSkip' });
      return;
    }
    if (S.itemTarget) {
      drawText(g, '소모품을 쓸 적을 고르세요  (Esc 취소)', 320, INFO_Y, { font: 'md', align: 'center', color: C.lime_3, outline: PAL[0] });
      return;
    }
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const cid = S.sel || (hh && hh.inst);
    const c = cid ? d.hand.find((x) => x.inst === cid) : null;
    if (c && !S.locked()) {
      const info = S.handInfo(c.inst);
      const view = S.viewOf(c);
      const fo = info.pH != null ? faceOddsPct(info.pH, info.pE) : null;
      const odds = fo ? `앞 ${fo.H}% · 뒤 ${fo.T}% · 가장자리 ${fo.E}%` : '';
      const mode = info.ok ? (info.mode === 'push' ? '푸시(트립 +2)' : `모조 ${info.cost}`) : cantTossLine(info.reason, { noTrip: !!S.real.modifiers.noTrip });
      const line = info.ok ? `${view.name}  ·  ${mode}  ·  ${odds}` : mode; // S1: 던질 수 없을 땐 이유+해결 한 줄만
      drawText(g, line, 320, INFO_Y, { font: 'sm', align: 'center', color: info.ok ? C.white : C.mauve_2, outline: PAL[0] });
      if (S.callSel) drawText(g, `콜: ${S.callSel === 'H' ? '앞면' : '뒷면'} — 맞으면 ×1.5, 틀리면 무효`, 320, INFO_Y + 11, { font: 'sm', align: 'center', color: S.callSel === 'H' ? C.orange_3 : C.cyan_3, outline: PAL[0] });
      else if (S.sel) drawText(g, '위로 끌어 던지거나, 테이블을 눌러 던지세요', 320, INFO_Y + 11, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] });
    } else if (tipUp) {
      // 툴팁이 떠 있는 동안 안내 줄은 쉰다(FX20).
    } else if (S.resolving && S.dir.busy && !S.ending) {
      drawText(g, `${ctx.touch ? '탭' : '클릭'}하면 연출을 건너뛰어요`, 320, INFO_Y + 4, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] });
    } else if (d.hand.length && !S.locked() && d.table.length === 0) {
      drawText(g, '코인을 위로 끌어 던지세요', 320, INFO_Y + 4, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] });
    }
  }

  function drawEnemyMarks(g) {
    const live = S.alive();
    if (live.length < 2) return;
    const tid = S.targetOrFirst();
    for (const e of live) {
      const u = S.stage.unit(e.instId);
      if (!u || u.dying) continue;
      const cx = Math.round(u.actor.x);
      const isT = e.instId === tid;
      if (S.itemTarget && S.itemTarget.targets.includes(e.instId)) {
        if (S.reduce() || Math.floor(t / 10) % 2 === 0) strokeRect(g, cx - 36, 70, 72, 168, PAL[17]);
      } else if (isT) {
        const bob = S.reduce() ? 0 : Math.round(Math.sin(t / 8));
        const y = Math.max(36, S.stage.head(e.instId).y - 46) + bob;
        g.fillStyle = PAL[27];
        for (let k = 0; k < 4; k++) g.fillRect(cx - 4 + k, y + k, 9 - k * 2, 1);
      }
    }
  }

  function drawBg(g) {
    drawBackground(g, S.style.bg, ctx.cycle.clock, { reduceFx: S.reduce(), dim: 0.12 });
    // 하단(손패) 영역: 가독성 띠
    g.globalAlpha = 0.58;
    g.fillStyle = PAL[1];
    g.fillRect(0, 240, 640, 120);
    g.globalAlpha = 1;
    g.fillStyle = PAL[3];
    g.fillRect(0, 240, 640, 1);
    g.fillStyle = PAL[20];
    g.globalAlpha = 0.5;
    g.fillRect(0, 241, 640, 1);
    g.globalAlpha = 1;
  }

  // ── 씬 인터페이스 ──
  const scene = {
    enter(_c, params) {
      t = 0;
      leaving = false;
      loading = true;
      ui = createUi(ctx);
      hold = createHoldMachine({ hoverMs: 140 });
      isTutorial = !!(params && params.tutorial);
      ctx = isTutorial ? makeTutorialCtx(baseCtx) : baseCtx;
      const run = ctx.state.run;
      if (!run || run.screen !== 'battle' || !run.battle) { ctx.scenes.go(run ? sceneForRunScreen(run.screen) : 'hub'); return; }
      const ids = NEED_ART(ctx.content, run, ctx.raw && ctx.raw.bosses && ctx.raw.bosses.bosses);
      const coinNow = pouchCoinFilter(run);
      const need = ctx.manifest.assets.filter((a) => (ids.has(a.id) && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'coin' && ctx.assets.status(a.id) !== 'loaded' && coinNow(a.id)) || (a.id.startsWith('bg_act') && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'relic' && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'consum' && ctx.assets.status(a.id) !== 'loaded'));
      ctx.assets.load((a) => a.kind === 'coin' && ctx.assets.status(a.id) !== 'loaded', { priority: 5 }); // 이번 주머니 밖 코인은 기다리지 않고 뒤에서(ART1)
      const go = () => {
        if (ctx.scenes.current() && ctx.scenes.current().scene !== scene) return;
        S = createSession(ctx, params || {});
        V = null;
        buildView();
        ctx.fx.resetCounters();
        ctx.audio.playBgm(S.style.bgm, { stage: 0 });
        tray = createRelicTray({
          getIds: () => S.disp.relics, artOf: (id) => ctx.content.getRelic(id).art, top: HUD_H, anchorX: RELIC.x - 4,
          drawCell: (g, id, x, y, hov) => drawRelicCell(g, V, id, { x: x + 1, y: y + 1 }, hov),
          drawTip: (g, id, rect) => drawTip(g, tipFor(V, { kind: 'relic', id }), rect, 'right'),
          onCell: (id) => { if (ctx.content.getRelic(id).manual) S.useRelic(id); },
        });
        loading = false;
        exCard = createExplainCard(ctx);
        exCalm = 0;
        ctx.explain.host = { scene: 'battle', show: (id, at, instId = null, info = null) => showExplain({ id, at, ...(at ? { subject: at } : {}), ...(instId ? { instId } : {}), ...(info ? { info } : {}) }, false), card: () => exCard.debug() };
        if (!isTutorial) {
          ctx.explain.startBattle();
          S.onEvents = (evs) => ctx.explain.offerEvents(evs, t);
          if (S.introEv) ctx.explain.offerEvents(S.introEv, t);
        }
        tut = isTutorial ? createBattleTutorial(ctx, S, { onSkip: () => endTutorial('skipped') }) : null;
        if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.tutorial = () => (tut && tut.active ? tut.debug() : null);
        if (ctx.debug) installDebug(ctx, S, scene, { pick: () => hot, hand: () => S.disp.hand.map((c, i) => handRect(i)) });
      };
      if (need.length) { const ids2 = new Set(need.map((a) => a.id)); Promise.race([ctx.assets.load((a) => ids2.has(a.id), { priority: 8 }), new Promise((r) => setTimeout(r, 5000))]).then(go) /* 5초 상한: 늦는 에셋은 폴백 실루엣으로 시작하고 도착하면 바뀐다(ART1) */; } else go();
    },
    update() {
      t++;
      if (loading) return;
      if (exCard && exCard.active) { exCard.update(); return; } // 해설 카드가 떠 있는 동안 게임 시계(자동 진행·타이머)를 멈춘다
      if (S.freeze > 0) { S.freeze--; return; } // 히트스톱(DY-24)
      tickSession(S);
      buildView();
      S.dir.update();
      S.overlay.update();
      S.stage.update(S.disp);
      S.ht.update(V);
      ui.update();
      hold.update(1000 / 60);
      S.hoverKey = hold.state();
      S.res.hold = !!((hover && hover.kind === 'notice') || (S.hoverKey && S.hoverKey.active && S.hoverKey.key === 'notice')); // FX7: 하단 문구에 올려 두거나 길게 누르면 사라지지 않는다
      ctx.cycle.stage = S.reduce() ? 0 : Math.max(S.gaugeStageNow(), S.overlay.boosting() ? 3 : 0);
      if (S.style.bgm === 'bgm_house') ctx.audio.setBgmStage(ctx.cycle.stage);
      if (S.buffered === 'cashout' && S.canAct()) { S.buffered = null; if (!S.disp.pending) S.cashout(); }
      if (S.sel && !S.disp.hand.some((c) => c.inst === S.sel)) S.sel = null;
      if (S.ending) { S.ending.t++; if (S.ending.t >= 16 && !S.dir.busy && !(tut && tut.active)) { if (S.ending.quiet === undefined) S.ending.quiet = 0; if (!endingExplain()) leave(); } } // 튜토리얼은 마지막 안내가 끝난 뒤 퇴장
      if (tut && !ui.hasModal()) tut.update();
      explainTick();
    },
    render(g) {
      if (loading || !S) {
        g.fillStyle = PAL[1];
        g.fillRect(0, 0, 640, 360);
        drawText(g, '전투 준비 중…', 320, 170, { font: 'lg', align: 'center', color: C.mauve_2, shadow: true });
        return;
      }
      buildView();
      hot = [];
      drawBg(g);
      S.ht.drawTable(g, V);
      S.overlay.drawTable(g, t);
      S.overlay.drawMelt(g, ctx.cycle.clock);
      // 적 몸체 영역(클릭 대상)
      for (const u of S.stage.units.values()) if (!u.dying && !u.gone) hot.push({ x: Math.round(u.actor.x) - 44, y: 90, w: 88, h: 150, kind: 'enemy', id: u.instId });
      S.stage.drawActors(g, S.disp, S.gaugeStageNow());
      drawEnemyMarks(g);
      // 비행 중인 코인
      for (const fl of S.flights.values()) if (fl.visible) fl.draw(g, ctx.cycle.clock);
      S.stage.drawOverhead(g, S.disp, hot);
      S.dir.efx.draw(g);
      S.stage.drawPlayerOverhead(g, S.disp, hot, { shown: S.hpShown, ghost: S.hpGhost });
      S.dir.drawFlies(g, ctx.cycle.clock);
      drawGauge(g, V, hot);
      drawLuck(g, V, hot);
      drawBottomLeft(g, V, hot);
      drawMojoFx(g, V);
      drawCashout(g, V, hot);
      drawInfoLine(g);
      drawSettleNote(g);
      S.ht.drawHand(g, V);
      V.relicTrayOpen = tray.isOpen();
      tray.sync(drawTopBar(g, V, hot), RELIC.x - 4);
      tray.render(g);
      drawResBubbles(g, V);
      drawStreakNote(g, V, 256, 234, hot);
      layers.add(Z.BANNER, (gg) => S.overlay.draw(gg), { id: 'overlay' });
      if (tut && tut.active && !ui.hasModal()) layers.add(Z.TUTORIAL_SPOT, (gg) => tut.render(gg), { id: 'tutorial' });
      // 드래그 안내(던질 수 있는 거리)
      if (drag && drag.active) layers.add(Z.HINT_LINE, (g) => {
        if (!S.reduce()) {
          g.fillStyle = drag.armed ? PAL[27] : PAL[29];
          for (let y = drag.y - 20; y > 152; y -= 8) g.fillRect(drag.x, y, 1, 3);
        }
        drawText(g, drag.armed ? '놓으면 던져요!' : '위로 더 끌어요', drag.x, drag.y - 34, { font: 'sm', align: 'center', color: drag.armed ? C.yellow_4 : C.mauve_2, outline: PAL[0] });
      }, { id: 'dragHint' });
      const hs = hold.state();
      tipUp = false;
      // 툴팁이 덮으면 안 되는 조작 버튼(정산·콜·메뉴·건너뛰기)을 배치기에 알린다
      // (주머니·유물 보기 같은 오버레이가 맨 위면 아래 전투 버튼은 눌리지 않으므로 등록하지 않는다 — 위 화면의 키워드 패널이 쓸데없이 밀려난다)
      const cur = ctx.scenes.current();
      setTipAvoid(cur && cur.scene !== scene ? [] : [CASHOUT, CALL.H, CALL.T, MENU, ...(S.disp.pending ? [{ x: 446, y: PENDING_Y + 1, w: 78, h: 22 }] : [])], 'battle');
      if (!ui.hasModal() && !tray.isOpen()) {
        const target = pin || (hs.active && hs.key ? hotByKey(hs.key) : null);
        if (target) {
          const tip = tipFor(V, target);
          if (tipKey !== (target.key || target.kind + target.id)) { tipKey = target.key || target.kind + target.id; if (ctx.explain) ctx.explain.noteTip(tip); }
          if (tip) tipUp = true;
          layers.add(Z.TOOLTIP, (gg) => drawTip(gg, tip, target.rect || target, hs.touch ? 'above' : 'right'), { id: 'tooltip' });
        } else tipKey = '';
      }
      if (exCard && exCard.active) layers.add(Z.EXPLAIN_CARD, (gg) => exCard.render(gg), { id: 'explain' });
      layers.add(Z.MODAL, (gg) => ui.render(gg), { id: 'ui' });
      layers.flush(g);
    },
    onInput(ev) {
      if (loading) return;
      if (exCard && exCard.active) { exCard.onInput(ev); return; }
      if (ui.hasModal()) { ui.onInput(ev); return; }
      if (tut && tut.active && tut.onInput(ev)) {
        if (ev.type === 'pointermove') { hover = null; lastHoverKey = null; hold.cancel(); }
        return;
      }
      if (tray && tray.onInput(ev)) {
        if (ev.type === 'pointermove') { hover = null; lastHoverKey = null; hold.cancel(); }
        return;
      }
      switch (ev.type) {
        case 'pointermove':
          mouse = { x: ev.x, y: ev.y, type: ev.pointerType };
          hover = pick(ev.x, ev.y);
          if (hover && hover.kind === 'player') hover = null;
          if (ev.pointerType === 'mouse' && hover && (hover.kind === 'handCoin' || hover.kind === 'cashout' || hover.kind === 'call') && keyOf(hover) !== lastHoverKey) ctx.audio.playSfx('sfx_ui_hover');
          lastHoverKey = keyOf(hover);
          hold.move(ev.x, ev.y, lastHoverKey, ev.pointerType || 'mouse');
          break;
        case 'pointerdown': if (ev.button === 0 || ev.pointerType !== 'mouse') onDown(ev); break;
        case 'drag': onDrag(ev); break;
        case 'pointerup': if (ev.button === 0 || ev.pointerType !== 'mouse') onUp(ev); break;
        case 'contextmenu': { const p = pick(ev.x, ev.y); if (p && (p.kind === 'handCoin' || p.kind === 'tableCoin')) { pin = { ...p, pinned: true }; ctx.audio.playSfx('sfx_ui_click'); } break; }
        case 'keydown': if (ev.key === 'c') cycleCall(); else onKey(ev); break;
        default: break;
      }
    },
    onResume() { if (S) { S.infoCache.clear(); S.refreshInfo(); } },
    exit() {
      if (S) { for (const f of S.flights.values()) if (f.spin && f.spin.stop) f.spin.stop(); }
      ctx.fx.clear();
      ctx.cycle.stage = 0;
      ctx.cursorFrame = 0;
      ctx.tweens.clear();
      ctx.audio.setBgmStage(0);
    },
  };

  function hotByKey(key) {
    for (let i = hot.length - 1; i >= 0; i--) if (keyOf(hot[i]) === key) return hot[i];
    if (key.startsWith('hc:')) { const i = S.disp.hand.findIndex((c) => `hc:${c.inst}` === key); if (i >= 0) return { kind: 'handCoin', index: i, rect: handRect(i) }; }
    if (key.startsWith('rs:')) { const i = S.disp.table.findIndex((c) => `rs:${c.inst}` === key); if (i >= 0) { const e = S.disp.table[i]; const rr = resLabelRect(tableSlot(i), e.streakAt); return { kind: 'resLabel', inst: e.inst, n: e.streakAt, rect: rr }; } }
    if (key.startsWith('tc:')) { const i = S.disp.table.findIndex((c) => `tc:${c.inst}` === key); if (i >= 0) { const s = tableSlot(i); return { kind: 'tableCoin', index: i, rect: { x: s.x, y: s.y, w: 32, h: 32 } }; } }
    return null;
  }

  // 한 프레임의 예외가 게임 루프 전체를 멈추지 않게(같은 오류는 한 번만 로그)
  const reported = new Set();
  for (const name of ['update', 'render', 'onInput']) {
    const fn = scene[name].bind(scene);
    scene[name] = (...a) => {
      try { return fn(...a); } catch (e) {
        const k = `${name}:${e && e.message}`;
        if (!reported.has(k)) { reported.add(k); console.error(`[battle] ${name} 오류`, e); }
        return undefined;
      }
    };
  }

  void drawAsset; void drawIcon; void measureText; void CASHOUT; void CALL; void MENU;
  return scene;
}

/**
 * 전투 씬 진입점 — 규칙 버전 분기는 여기 한 곳(Rules v2 · C1). run.rulesVersion === 2 이면(튜토리얼 제외) 같은 씬 객체의
 * 메서드를 v2 씬(battle_v2.js · src/client/battle/v2/*)의 것으로 바꿔 끼운다. 그 밖(v1 런·튜토리얼)은 위의 v1 씬이 그대로 돈다.
 * 씬 객체의 정체성(scenes.current().scene)이 변하지 않으므로 두 구현 모두 기존 비교 코드를 그대로 쓴다.
 */
export function createBattleScene(baseCtx) {
  const scene = createBattleSceneV1(baseCtx);
  const enterV1 = scene.enter;
  const METHODS = ['update', 'render', 'onInput', 'onResume', 'exit'];
  const v1Methods = Object.fromEntries(METHODS.map((k) => [k, scene[k]]));
  scene.enter = (c, params) => {
    const run = baseCtx.state && baseCtx.state.run;
    // 튜토리얼은 새 런이 v2 규칙일 때(?rules=2·설정·기본값) v2 5단계, 아니면 v1 8단계(분기 한 곳).
    const tutorialV2 = !!(params && params.tutorial) && hasV2() && pickRulesVersion(baseCtx) === 2;
    if (tutorialV2 || (!(params && params.tutorial) && run && run.rulesVersion === 2)) {
      const v2 = createBattleSceneV2(baseCtx, scene);
      for (const k of METHODS) scene[k] = v2[k];
      return v2.enter(c, params);
    }
    for (const k of METHODS) scene[k] = v1Methods[k]; // 앞서 v2 전투를 한 뒤에도 v1 메서드로 되돌린다
    return enterV1.call(scene, c, params);
  };
  return scene;
}
