// 전투 화면 v2(Rules v2 · C1): 열기 게이지·두 버튼(던지기/정산)·던지기 직전 막대·서스펜스 연출.
// scenes/battle.js 가 run.rulesVersion === 2 일 때 이 씬으로 위임한다. 모델·연출은 src/client/battle/v2/*.
// 입력: 포인터(드래그로 던지기·클릭)·터치·키보드. 연출 시퀀서·적 턴 연출(FX7)·스테이지는 v1 구조를 그대로 상속한다.
import { pouchCoinFilter } from '../battle/need_art.js';
import { josa } from '../josa.js';
import { createUi } from '../gfx/widgets.js';
import { drawBackground, drawPanel } from '../gfx/sprites.js';
import { drawButtonChrome } from '../gfx/chrome.js';
import { drawText, measureText, PAL, C } from '../text.js';
import { createHoldMachine, avoid as setTipAvoid } from '../tooltip.js';
import { sceneForRunScreen } from '../nav.js';
import { bossRep } from '../story.js';
import { createSessionV2, tickSession } from '../battle/v2/session.js';
import { handKeyIndex, dragState, nextGoalLine } from '../battle/v2/model.js';
import { drawTopBar, drawRelicCell, drawHeatGauge, drawSettleLine, drawPouchButton } from '../battle/v2/hud.js';
import { drawButtons, THROW_BTN, CASHOUT_BTN } from '../battle/v2/buttons.js';
import { drawOddsBar } from '../battle/v2/oddsbar.js';
import { tipForV2, drawTip } from '../battle/v2/tips.js';
import { drawEdgePulse } from '../battle/v2/fx.js';
import { drawAmbience, drawRidge, heatVibe } from '../battle/v2/ambience.js';
import { installDebugV2 } from '../battle/v2/debug.js';
import { createRelicTray } from '../gfx/relictray.js';
import { HUD_H, RELIC, TABLE_PANEL, tableSlot, TABLE_HIT, MENU, inRect, PENDING_Y, touchRect } from '../battle/geom.js';
import { strokeRect } from '../battle/draw.js';
import { createExplainCardV2 } from '../battle/v2/explain.js';
import { createBattleTutorialV2 } from '../tutorial/v2/controller.js';
import { makeTutorialCtxV2 } from '../tutorial/v2/sandbox.js';
import { markTaught } from '../tutorial/v2/taught.js';
import { Z, createLayers } from '../gfx/zlayers.js';
import { isAutoCurseReason } from '../battle/cant_toss.js';
import { heldCurseCount } from '../gfx/cursechip.js';
import { COPY_V2 } from '../tutorial/v2/copy.js';
import { needsV2Prompt, tutorialSuppressed } from '../tutorial/progress.js';
import { createP2Arbiter, holdsP2, pickHintRow } from '../gfx/infohier.js';
import { actPalette } from '../gfx/actpalette.js';
import { hintSeen, hintSeenPatch } from '../explain/schedule.js';
import { createTipPolicy, coreAvoidRects, coinTipSpots, lumpAvoidSets } from '../battle/v2/tipmode.js';
import { createCardTap, isTouchLike } from '../tapgate.js';
import { tipState } from '../tipstate.js';
import { TIP_COACH } from '../tipcoach.js';
import { drawBustPanel, PANEL_HOLD, PANEL_RECT, bustPanelLayout } from '../battle/v2/bustresult.js';
import { setupProgressive as setupProg, clearProgressive, markBattleDone, startEventsOf } from '../battle/v2/hints.js';
import { dlog } from '../diag.js';
import { createWatchdog } from '../watchdog.js';

/** 튜토리얼 전투용 해설 카드 자리표(해설 없음). */
const NO_EXPLAIN = Object.freeze({ active: false, update: () => false, render() {}, onInput() {}, tick() {}, endingTick: () => false, debug: () => null });

const NEED_ART = (content, run, bosses) => {
  const ids = new Set([content.getSpecies(run.speciesId).sprite]);
  const addEnemy = (id) => {
    const d = content.getEnemy(id);
    ids.add(d.art);
    const rep = d.kind === 'boss' ? bossRep(bosses, id) : null;
    if (rep && rep.portrait) ids.add(rep.portrait);
    for (const s of d.satellites || []) ids.add(s.art);
    for (const p of d.party || []) addEnemy(p);
    for (const m of Object.values(d.moves || {})) for (const e of m.effects || []) if (e.op === 'summon' && e.enemy) { try { addEnemy(e.enemy); } catch { /* 모르는 적 */ } }
  };
  for (const e of run.battle.enemies) addEnemy(e.id);
  return ids;
};

/** 적 호버 툴팁이 가리지 않을 영역: 손 위 안내 줄 + 손패(FX16-4). */
const HAND_ZONE = Object.freeze({ x: 130, y: 246, w: 400, h: 114 });
let manualBattlesSeen = 0; // 사용형 유물이 있는 전투를 몇 번 치렀나(안내 한도 2, FX19)
const buttonTipsShown = Object.create(null); // 던지기·정산 버튼 툴팁을 보인 횟수(전투를 넘어 유지, FX29a)
let multiBattlesSeen = 0; // 두 마리 이상 전투를 이 세션에서 몇 번 치렀나(대상 안내 한도)

export function createBattleSceneV2(baseCtx, self = null) {
  let ctx = baseCtx; // 튜토리얼 전투(params.tutorial)에서는 메모리 전용 샌드박스 ctx 로 바뀐다
  let isTutorial = false;
  let tut = null; // 튜토리얼 전투의 스포트라이트 컨트롤러(tutorial/v2)
  let S = null;
  let ui = null;
  let hold = null;
  let hot = [];
  let press = null;
  let drag = null;
  let hover = null;
  let lastHoverKey = null;
  let pin = null;
  let loading = true;
  let t = 0;
  let leaving = false;
  let multiTargetHint = false;
  let manualHint = null; // 사용형 유물 이름(첫 두 전투, 첫 토스 전)
  let V = null;
  let tray = null;
  const layers = createLayers();
  let tipUp = false; // 이번 프레임에 툴팁이 그려지는가 — 안내 줄이 비켜 준다(FX20)
  let ex = null; // 해설 카드 컨트롤러(battle/v2/explain.js)
  let oddsRect = null; // 마지막으로 그린 막대 영역(검수·스모크용)
  const p2 = createP2Arbiter(); // FX26: 동시에 보이는 학습·맥락(P2) 정보는 1개 — 튜토리얼 > 해설 카드 > 원인 말풍선 > 툴팁 > 한 줄 힌트
  let hintQ = null; // 처음 일어난 사건의 한 줄 힌트 큐(battle/v2/hints.js)
  let battleNo = 2; // 이 프로필의 몇 번째 전투인가(1 = 첫 전투: 핵심 UI 만, 2 = 안내 줄 허용, 3+ = 이후)
  let hintRect = null; // 이번 프레임 한 줄 힌트 영역(layer_audit 용)
  let tipPol = createTipPolicy({ shown: buttonTipsShown }); // FX29a: 일반/상세 단계·토스 직후 억제·버튼 툴팁 횟수
  let shiftDown = false;
  const ct = createCardTap(); // FX41: 터치 — 한 번 탭 = 기본 툴팁 고정, 더블탭 = 선택, 길게 누르기 = 상세
  const pickCard = (p) => !!p && (p.kind === 'handCoin' || p.kind === 'tableCoin' || p.kind === 'item');
  let lastPtr = null; // 마지막 포인터 논리 좌표(마우스)
  let wasBusy = false;
  let coach = null; // UIQ1: 조작 안내(Shift·더블탭)는 상단 토스트 상자 대신 하단 안내 줄 한 줄로 { text, until }
  let bustRect = null; // 터짐 결과 패널의 마지막 사각형
  const me = () => self || scene; // 씬 매니저에 등록된 객체(battle.js 가 메서드만 바꿔 끼운다)

  const keyOf = (p) => {
    if (!p) return null;
    switch (p.kind) {
      case 'handCoin': return `hc:${S.disp.hand[p.index] && S.disp.hand[p.index].inst}`;
      case 'tableCoin': return `tc:${S.disp.table[p.index] && S.disp.table[p.index].inst}`;
      case 'enemy': case 'intent': return `${p.kind}:${p.id}`;
      case 'status': return `st:${p.owner}:${p.status}`;
      case 'relic': return `rl:${p.id}`;
      case 'item': return `it:${p.slot}`;
      case 'pile': return `pile:${p.pile}`;
      default: return p.kind;
    }
  };

  // ── 선택·히트 ──
  function handRect(i) {
    const c = S.disp.hand[i];
    const p = S.ht.handCenter(c.inst, i, S.disp.hand.length);
    return { x: p.x - 16, y: p.y - 16, w: 32, h: 32 };
  }
  function pick(x, y) {
    for (let i = hot.length - 1; i >= 0; i--) if ((hot[i].kind === 'throw' || hot[i].kind === 'cashout') && inRect(hot[i], x, y)) return hot[i];
    const hi = S.ht.hitHand(V, x, y);
    if (hi >= 0) return { kind: 'handCoin', index: hi, rect: handRect(hi) };
    const ti = S.ht.hitTable(V, x, y);
    if (ti >= 0) { const s = tableSlot(ti); return { kind: 'tableCoin', index: ti, rect: { x: s.x, y: s.y, w: 32, h: 32 } }; }
    for (let i = hot.length - 1; i >= 0; i--) if (inRect(hot[i], x, y)) return hot[i];
    return null;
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
    if (isAutoCurseReason(S.handInfo(inst).reason)) { S.reject('curseAuto', inst); return; } // FX22: 저주는 고를 수 없다(이유를 토스트로)
    S.sel = S.sel === inst ? null : inst;
    ctx.audio.playSfx('sfx_ui_click');
  }
  function throwSelected(from = null) {
    if (!S.sel) { ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast('손에서 코인을 먼저 골라요', { tone: 'info', frames: 50 }); return; }
    S.throwCoin(S.sel, { from });
  }
  function cycleSpeed() {
    const next = { 1: 1.5, 1.5: 2, 2: 3, 3: 1 }[S.speed()] || 1; // 3 = 즉시(tier ≤ 2 모션 생략, FX25)
    ctx.state.patchSettings({ fastAnim: next > 1, animSpeed: next });
    ctx.audio.playSfx('sfx_ui_click');
    ctx.ui.toast(next >= 3 ? '연출 속도 즉시' : `연출 속도 ${next}×`, { frames: 50 });
  }
  function openMenu() {
    if (ui.hasModal()) return;
    ui.modal({
      title: '일시 정지',
      width: ctx.touch ? 300 : 400,
      body: ctx.touch ? '전투는 자동 저장돼요.' : '전투는 자동 저장돼요. 키보드 1~9 코인 선택 · Enter 던지기 · Space 정산. A/S/D 소모품 · P 주머니 · V 연출 속도.',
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
  /** 정산 버튼: 터치에서 판이 비었는데 던질 코인이 남았으면 한 번 묻는다(오터치 방지). */
  function doCashout() {
    if (S.disp.pending) return;
    const left = S.disp.hand.length;
    if (ctx.touch && S.disp.table.length === 0 && left > 0 && S.canAct() && !ui.hasModal()) {
      ui.modal({ title: '정산할까요?', body: `판이 비어 있어요. 정산하면 턴이 끝나요 (코인 ${left}장 남음).`, buttons: [{ label: '정산', onClick: () => S.cashout() }, { label: '돌아가기' }] });
      return;
    }
    S.cashout();
  }
  function clickHot(p) {
    switch (p.kind) {
      case 'menu': openMenu(); break;
      case 'speed': cycleSpeed(); break;
      case 'throw': throwSelected(); break;
      case 'cashout': doCashout(); break;
      case 'pile': openPile(p.pile); break;
      case 'relic': if (p.manual) S.useRelic(p.id); break;
      case 'item': useItemSlot(p.slot); break;
      case 'enemy': case 'intent': case 'player': {
        if (S.itemTarget && p.id) { finishItemTarget(p.id); break; }
        if (p.id && S.alive().length >= 2) { S.targetId = p.id; ctx.audio.playSfx('sfx_ui_click'); }
        break;
      }
      case 'pendingSkip': S.choose(0, true); break;
      default: break;
    }
  }
  function useItemSlot(slot) {
    if (S.disp.items[slot] == null) return;
    if (!S.canAct()) { ctx.ui.toast('연출이 끝나면 쓸 수 있어요', { tone: 'info', frames: 40 }); return; }
    const acts = S.itemActions(slot);
    if (!acts.length) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    if (acts.length === 1) S.useItem(slot, acts[0].target || null);
    else { S.itemTarget = { slot, targets: acts.map((a) => a.target) }; ctx.ui.toast('대상을 골라요 (Esc 취소)', { frames: 90 }); }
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
    press = { x: ev.x, y: ev.y, p, type: ev.pointerType, moved: false };
    if (ev.pointerType && ev.pointerType !== 'mouse') hover = p;
    hold.down(ev.x, ev.y, keyOf(p), ev.pointerType || 'mouse');
    if (p && (p.kind === 'cashout' || p.kind === 'throw')) V.pressKind = p.kind;
    if (p && p.kind === 'handCoin' && S.ht.settling(V)) { press = null; return; } // 손 재정렬 중(≈0.25s)에는 코인을 못 집는다(FX16-2)
    if (p && p.kind === 'handCoin') {
      const c = S.disp.hand[p.index];
      const ctr = S.ht.handCenter(c.inst, p.index, S.disp.hand.length);
      drag = { inst: c.inst, sx: ev.x, sy: ev.y, cx: ctr.x, cy: ctr.y, x: ctr.x, y: ctr.y, active: false, armed: false, vy: 0 };
    }
  }
  function onDrag(ev) {
    if (!drag) return;
    const ds = dragState(drag.sx, drag.sy, ev.x, ev.y);
    if (!drag.active && Math.hypot(ev.x - drag.sx, ev.y - drag.sy) > 4 && !isAutoCurseReason(S.handInfo(drag.inst).reason)) { drag.active = true; hold.cancel(); ct.clear(); S.sel = drag.inst; }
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
    const up = pick(ev.x, ev.y);
    if (isTouchLike(ev.pointerType)) { // FX41: 코인·소모품 카드는 한 번 탭 = 기본 툴팁 고정, 더블탭 = 선택. 빈 곳·버튼·적을 탭하면 고정을 푼다.
      const r = ct.tap(pickCard(up) ? keyOf(up) : null, ev.x, ev.y, ev.pointerType);
      if (r === 'preview' || r === 'close') { ctx.audio.playSfx('sfx_ui_click'); if (r === 'preview' && up.kind !== 'item') coachOnce('ui_double_tap'); return; }
    }
    if (S.overlay.speaking && !S.ending && (!up || up.kind === 'enemy' || up.kind === 'player')) { S.overlay.endSpeech(); return; }
    if (S.resolving && S.dir.busy && !S.ending && (!up || up.kind === 'enemy' || up.kind === 'player')) { S.dir.skip(); return; }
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
    if (up && up.kind === 'tableCoin') { if (S.sel && !pend) throwSelected(); return; }
    if (up) { clickHot(up); return; }
    const en = enemyAt(ev.x, ev.y);
    if (en) { clickHot({ kind: 'enemy', id: en }); return; }
    if (inRect(TABLE_HIT, ev.x, ev.y) && S.sel && !pend) { throwSelected(); return; }
    if (S.sel) S.sel = null;
    if (S.itemTarget) S.itemTarget = null;
  }
  let lastSettleKey = 0;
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
    if (hi >= 0 && hi < S.disp.hand.length + 10) {
      const inst = S.ht.instAtSlot(V, hi); // 숫자 = 화면의 칸 번호
      const c = inst ? S.disp.hand.find((x) => x.inst === inst) : null;
      if (!c) return;
      if (S.ht.settling(V)) return;
      const pend = S.disp.pending;
      if (pend) { const i = pend.options.indexOf(c.inst); if (i >= 0) S.choose(i); return; }
      selectCoin(c.inst);
      return;
    }
    switch (k) {
      case 'Enter': throwSelected(); break;
      case ' ': case 'e': {
        if (S.disp.pending) { S.choose(0, true); break; }
        const emptyTable = S.disp.table.length === 0;
        if (emptyTable && ctx.now() - lastSettleKey < 900) break; // 정산 직후 연타로 다음 턴이 날아가지 않게
        if (!emptyTable) lastSettleKey = ctx.now();
        S.cashout();
        break;
      }
      case 'v': cycleSpeed(); break;
      case 'Tab': { const live = S.alive(); if (live.length >= 2) { const i = live.findIndex((e) => e.instId === S.targetOrFirst()); S.targetId = live[(i + (ev.shift ? live.length - 1 : 1)) % live.length].instId; } break; }
      case 'p': openPile('draw'); break;
      case 'a': useItemSlot(0); break;
      case 's': useItemSlot(1); break;
      case 'd': useItemSlot(2); break;
      default: break;
    }
  }

  /** v1 튜토리얼을 본 기존 사용자의 첫 v2 전투 직전: 새 규칙 튜토리얼을 볼지 한 번만 묻는다(어느 쪽이든 다시 묻지 않는다). */
  function askV2Tutorial() {
    const mark = () => { try { baseCtx.state.patchSettings({ tutorialV2Seen: true }); } catch { /* 저장 실패해도 진행 */ } };
    ui.modal({
      title: '새 규칙이에요', width: 340,
      body: '1분 튜토리얼 볼래요? 보고 와도 이 런은 그대로 남아 있어요.',
      buttons: [
        { label: '예', variant: 'primary', onClick: () => { mark(); baseCtx.scenes.go('battle', { tutorial: true }); } },
        { label: '나중에', onClick: mark },
      ],
    });
  }

  /** 튜토리얼 전투 종료: 완료·건너뛰기 모두 tutorialDone 을 기록하고 허브로(세이브의 런은 건드리지 않는다). */
  function endTutorial(result) {
    if (leaving) return;
    leaving = true;
    try { baseCtx.state.patchSettings({ tutorialDone: true, tutorialV2Seen: true }); } catch { /* 저장 실패해도 진행 */ }
    if (result === 'finished') markTaught(baseCtx);
    if (result === 'finished' && S.disp.enemies.some((e) => e.alive)) { // 적이 남은 채 끝나는 연습 — 안내 한 줄을 보여 주고 1.2초 뒤에 이동(FX16-10)
      baseCtx.ui.toast(COPY_V2.finishToast, { tone: 'info', frames: 72 });
      setTimeout(() => baseCtx.scenes.go('hub', { tutorial: result }), 1200);
      return;
    }
    baseCtx.scenes.go('hub', { tutorial: result });
  }

  const endWd = createWatchdog({ // FX39: 종료 연출이 10초 안에 안 넘어가면 해설·연출을 접고 강제로 넘긴다
    onSuspect: () => {
      dlog(ctx, 'freeze_suspect', { scene: 'battle', ending: S.ending ? S.ending.screen : null, busy: !!S.dir.busy, pending: !!S.disp.pending, card: !!(ex && ex.active), t: S.ending ? S.ending.t : 0 }, true);
      try { ctx.explain.clearQueue(); if (S.dir.busy) S.dir.skip(); } catch { /* 건너뛰기 실패 */ }
      leave();
    },
  });
  function leave() {
    if (leaving) return;
    if (isTutorial) { endTutorial('skipped'); return; }
    leaving = true;
    ctx.explain.clearQueue();
    if (!isTutorial) markBattleDone(ctx, battleNo);
    if (S.run.screen === 'over') {
      try {
        const list = S.disp.enemies.filter((e) => e.alive);
        const e0 = (list[0] || S.disp.enemies[0]) || null;
        const kind = e0 ? ctx.content.getEnemy(e0.id).kind : null;
        ctx.storyMemo = { bossId: kind === 'boss' ? e0.id : null, kind, act: S.run.act };
      } catch { ctx.storyMemo = null; }
    }
    ctx.scenes.go(sceneForRunScreen(S.run.screen));
  }

  // ── 렌더 보조 ──
  function buildView() {
    const d = S.disp;
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const pend = d.pending;
    const opts = pend ? new Set(pend.options) : null;
    V = V || {};
    const si = S.sel || (hh && hh.inst);
    Object.assign(V, {
      disp: d, content: ctx.content, run: S.run, real: S.real, t, pulse: S.pulse, res: S.res, clock: ctx.cycle.clock, reduceFx: S.reduce(), speed: S.speed(), hover,
      heatTable: S.hv ? S.hv.table : [], heatView: S.hv, heatShown: S.heatShown, heatBase: d.player.heatBase, previewShown: S.previewShown, previewMap: S.previewMap, aliveEnemies: d.enemies.filter((x) => x.alive).length, preview: S.preview, previewMult: S.previewMult,
      pendingUi: !!pend, itemTargetSlot: S.itemTarget ? S.itemTarget.slot : -1, flights: S.flights, selInst: S.sel, hoverInst: hh ? hh.inst : null,
      dragInst: drag && drag.active ? drag.inst : null, dragPos: drag && drag.active ? { x: drag.x, y: drag.y } : null, dragArmed: drag ? drag.armed : false,
      viewOf: S.viewOf, oddsOf: S.oddsOf, chancesOf: S.chancesOf, melting: S.overlay.meltActive, pendingOpts: opts && d.table.some((c) => opts.has(c.inst)) ? opts : null,
      pendingHand: opts && d.hand.some((c) => opts.has(c.inst)) ? opts : null, showProb: S.settings().showProb !== false, colorAssist: !!S.settings().colorAssist,
      targetId: S.targetOrFirst(), selReady: !!(S.sel && !pend && S.canThrow()), locked: S.locked(), canThrow: S.canThrow() && !!S.sel, tossedThisTurn: S.tossedThisTurn(),
      nextHeat: si && !S.locked() ? S.nextHeat(si) : null, lastRoll: S.overlay.lastRoll,
      heldCurses: heldCurseCount(ctx.content, d),
      badges: isTutorial ? null : S.badges(), hideStreak: battleNo === 1 && !hintSeen(S.settings(), 'streak'),
    });
    V.endTurnWarn = V.heldCurses > 0;
    return V;
  }

  function drawSettleNote(g) {
    const n = S.note;
    if (!n) return;
    const fade = n.t > 150 ? (170 - n.t) / 20 : Math.min(1, (n.t + 1) / 6); // 문장 2~3줄이라 읽을 시간을 조금 더(FX16-6)
    const w = Math.max(232, ...n.lines.map((l) => measureText(l.text, 'sm') + 20));
    const h = 8 + n.lines.length * 12;
    const x = 320 - (w >> 1);
    const y = 92 - h; // UIQ1: 열기 띠(y 94~145) 위쪽 빈 하늘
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

  /** 툴팁 조작 안내를 한 번만, 하단 안내 줄로(FX41 의 tipCoachOnce 는 상단 토스트라 전투에선 쓰지 않는다). */
  function coachOnce(id) {
    const line = TIP_COACH[id];
    const st = ctx && ctx.state;
    if (!st || !line || coach) return;
    const settings = st.settings || {};
    if (hintSeen(settings, id)) return;
    try { st.patchSettings(hintSeenPatch(settings, id)); } catch { return; }
    coach = { text: ctx.touch ? line.touch : line.mouse, until: t + 150 };
  }

  /** 손 위 정보: 코인을 고르면(또는 올려 두면) 던지기 직전 막대, 아니면 안내 한 줄. */
  function drawInfo(g) {
    const d = S.disp;
    oddsRect = null;
    const pend = d.pending;
    if (pend) {
      const txt = { flip: '뒤집을 판 위 코인을 골라요', vanish: '소멸시킬 코인을 골라요' }[pend.kind] || '코인을 골라요';
      drawPanel(g, 'ui_frame_neon', 112, PENDING_Y, 416, 24);
      drawText(g, txt, 300, PENDING_Y + 6, { font: 'md', align: 'center', color: C.yellow_4, shadow: true });
      const r = { x: 448, y: PENDING_Y + 3, w: 74, h: 18 };
      const hv = hover && hover.kind === 'pendingSkip';
      drawButtonChrome(g, r.x, r.y, r.w, r.h, { state: hv ? 'hover' : 'normal' }); // UIQ7: 보라 ui_button → 중립 크롬
      drawText(g, '건너뛰기', r.x + 37, r.y + 4, { font: 'sm', align: 'center', color: C.white, shadow: true });
      hot.push({ ...touchRect(r, 40), x: r.x - 2, w: r.w + 4, kind: 'pendingSkip' });
      return;
    }
    if (S.itemTarget) {
      drawText(g, '소모품을 쓸 적을 골라요 (Esc 취소)', 320, 254, { font: 'md', align: 'center', color: C.lime_3, outline: PAL[0] });
      return;
    }
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const cid = S.sel || (hh && hh.inst);
    const c = cid ? d.hand.find((x) => x.inst === cid) : null;
    if (c && !S.locked()) {
      const od = S.oddsOf(c.inst);
      if (od) {
        // FX29a: 양쪽 상태 줄(플레이어 x≈20~175, 적 상태 줄)을 가리지 않게 막대 폭을 줄인다(좁으면 효과 문구를 뺀 compact)
        let minL = 192; // 코인 툴팁이 손 왼쪽(x 4~188)에 서도록 막대는 그 오른쪽에서 시작(UIQ1)
        let maxR = 542;
        for (const h of hot) if (h.kind === 'status' && h.y < 280 && h.y > 240) { if (h.owner === 'player') minL = Math.max(minL, h.x + h.w + 4); else maxR = Math.min(maxR, Math.max(minL + 120, h.x - 4)); }
        const r = drawOddsBar(g, od, S.viewOf(c), { cx: 290, y: 258, maxW: 400, minLeft: minL, maxRight: maxR }); // UIQ1: 정산 알약(y 236~254) 아래 한 줄. 합계는 열기 띠가 보여 준다
        const oh = r && r.model.note ? 30 : 15;
        oddsRect = r ? { x: r.x0 - 7, y: 255, w: r.w + 14, h: oh } : null;
        if (r) hot.push({ x: r.x0 - 7, y: 255, w: r.w + 14, h: oh, kind: 'oddsBar', inst: c.inst });
      }
    } else if (S.resolving && S.dir.busy && !S.ending) {
      drawText(g, `${ctx.touch ? '탭' : '클릭'}하면 연출을 건너뛰어요`, 250, 258, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] });
    }
  }

  /** 하단 안내 줄 후보 1줄(FX26 정보 위계): 방금 일어난 사건의 한 줄 힌트 > 상황 > 대상 > 유물 > 소모품 > 다음 목표. 막대·선택 모드·연출 중·튜토리얼 중에는 없다. */
  function hintRow() {
    const d = S.disp;
    if (d.pending || S.itemTarget || S.locked() || (tut && tut.active) || (S.resolving && S.dir.busy) || S.ending) return null;
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const cid = S.sel || (hh && hh.inst);
    if (cid && d.hand.some((x) => x.inst === cid)) return null; // 던지기 직전 막대가 같은 자리를 쓴다
    const ev = hintQ && hintQ.head();
    if (ev) return { text: ev.text, color: C.cyan_3, prio: 0, ev: true };
    const rows = [];
    const guide = battleNo <= 2 && S.real && S.real.stats.tosses === 0; // 조작 안내는 첫 두 전투의 첫 토스 전까지만
    if (guide && d.hand.length && d.table.length === 0) rows.push({ text: '코인을 골라 위로 끌어 던져요', color: C.mauve_2, prio: 1 });
    else if (battleNo <= 2 && d.table.length > 0 && (!d.hand.length || (S.real && S.real.stats.cashouts === 0))) {
      // KID(T1): 정산을 왜 눌러야 하는지 — 첫 정산 전(또는 손이 빈 뒤)에만 한 줄로 알려 준다.
      rows.push({ text: d.hand.length ? '더 던지거나, 정산을 눌러 판의 코인을 한꺼번에 써요' : '코인을 다 던졌어요. 정산을 눌러요', color: C.yellow_3, prio: 1 });
    }
    if (multiTargetHint && S.real && S.real.stats.tosses === 0 && d.hand.length) rows.push({ text: '적을 눌러 공격 대상을 바꿔요 (발밑 고리가 지금 대상)', color: C.yellow_3, prio: 2 });
    if (manualHint && S.real && S.real.stats.tosses === 0 && d.hand.length) rows.push({ text: `${josa(manualHint, '은/는')} 눌러서 쓰는 유물이에요`, color: C.yellow_3, prio: 3 });
    // KID #9: 소모품(젤리)을 받고도 쓰는 법을 몰랐다 → 소모품이 있고 아직 한 번도 안 던졌으면 한 줄.
    if (d.hand.length && d.table.length === 0 && (d.items || []).some(Boolean) && S.real && S.real.stats.tosses === 0) rows.push({ text: '위쪽 칸의 소모품은 눌러서 써요', color: C.lime_3, prio: 4 });
    const goal = battleNo >= 2 && d.hand.length && S.hv ? nextGoalLine(S.hv.table, S.real.player.heat) : null; // 첫 전투는 열기 배수 목표를 숨긴다
    if (goal) rows.push({ text: goal.text, color: C.cyan_3, prio: 5 });
    return pickHintRow(rows);
  }
  /** 안내 줄 중심 x: 왼쪽 플레이어 상태 줄(최대 5칸, x≈20~175)과 겹치지 않게 오른쪽으로 민다(FX29a). */
  const hintCx = (w) => Math.max(250, 182 + (w >> 1));
  function drawHintRow(g, row) {
    const w = measureText(row.text, 'sm');
    const hy = row.y || 258;
    hintRect = { x: hintCx(w) - (w >> 1), y: hy - 1, w, h: 10 };
    drawText(g, row.text, hintCx(w), hy, { font: 'sm', align: 'center', color: row.color, outline: PAL[0] });
  }

  function drawEnemyMarks(g) {
    const live = S.alive();
    if (live.length < 2) return;
    const tid = S.targetOrFirst();
    for (const e of live) {
      const u = S.stage.unit(e.instId);
      if (!u || u.dying) continue;
      const cx = Math.round(u.actor.x);
      if (S.itemTarget && S.itemTarget.targets.includes(e.instId)) {
        if (S.reduce() || Math.floor(t / 10) % 2 === 0) strokeRect(g, cx - 36, 70, 72, 168, PAL[17]);
      } else if (e.instId === tid) { // UIQ1: 화살표·글자 대신 발밑 cyan_3 고리(2px)
        const rx = 34;
        const ry = 6;
        g.fillStyle = PAL[13];
        for (let j = -ry; j <= ry; j++) {
          const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.5) * (ry + 0.5)))));
          const inner = Math.round((rx - 2) * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry - 1.5) * (ry - 1.5)))));
          if (Math.abs(j) >= ry - 1) g.fillRect(cx - half, 233 + j, half * 2 + 1, 1);
          else { g.fillRect(cx - half, 233 + j, Math.max(1, half - inner), 1); g.fillRect(cx + inner, 233 + j, Math.max(1, half - inner), 1); }
        }
      }
    }
  }

  function drawBg(g) {
    // FX25: 같은 배경 에셋 + 코드 변형(층 단계 색온도·원경 능선·엘리트/보스 오버레이·열기 진동). far → 능선 → mid/near → 틴트 순.
    const amb = S.ambience();
    const vib = heatVibe(amb, S.tick, S.reduce());
    const cam = { x: vib * 4, y: 0 };
    const bo = { reduceFx: S.reduce(), camera: cam };
    // UIQ2: 보스는 같은 막 far 를 재조명한 변형(bg_actN_boss, far 만). 아직 안 불렀으면 기본 far.
    const farBg = amb.bg !== amb.baseBg && ctx.assets.status(`${amb.bg}_far`) === 'loaded' ? amb.bg : S.style.bg;
    drawBackground(g, farBg, ctx.cycle.clock, { ...bo, layers: ['far'] });
    drawRidge(g, amb, S.tick, { reduceFx: S.reduce() });
    drawBackground(g, S.style.bg, ctx.cycle.clock, { ...bo, layers: ['mid', 'near'], dim: 0.12 });
    drawAmbience(g, amb, S.tick, { reduceFx: S.reduce() });
    g.globalAlpha = 0.58;
    g.fillStyle = PAL[1];
    g.fillRect(0, 240, 640, 120);
    g.globalAlpha = 1;
    g.fillStyle = PAL[amb.rim[0]]; // UIQ2: 바닥선 색 = 막 프레임 색(1막은 기존 deep_purple/violet_3 와 같은 계열)
    g.fillRect(0, 240, 640, 1);
    g.fillStyle = PAL[amb.rim[1]];
    g.globalAlpha = 0.5;
    g.fillRect(0, 241, 640, 1);
    g.globalAlpha = 1;
  }

  /** 지금 연출 단계(0~4): 서스펜스·정산 연출·날아가는 코인의 tier 중 가장 높은 것. 3 이상이면 P2 는 잠깐 보류(infohier.holdsP2). */
  function p2Tier() {
    let tier = S.suspenseUntil > S.tick ? 3 : 0;
    if (S.dir && S.dir.busy && S.dir.tier) tier = Math.max(tier, S.dir.tier);
    for (const f of S.flights.values()) if (f.visible && f.tier != null) tier = Math.max(tier, f.tier);
    return tier;
  }

  /** 해설 카드: 전투 이벤트에서 모은 개념을 연출이 끝난 조용한 순간에 한 장씩. */
  function explainCalm() {
    return S.canAct() && !S.dir.busy && S.dir.jobs.length === 0 && !S.disp.pending && !S.ending && !S.buffered && !(drag && drag.active);
  }

  /** 점진적 공개(FX26): 이번 전투의 순번·한 줄 힌트 큐·키워드 게이트(battle/v2/hints.js). */
  function setupProgressive() { ({ battleNo, hintQ } = setupProg(ctx, isTutorial)); }

  const scene = {
    enter(_c, params) {
      t = 0;
      leaving = false;
      loading = true;
      multiTargetHint = false;
      manualHint = null;
      isTutorial = !!(params && params.tutorial);
      ctx = isTutorial ? makeTutorialCtxV2(baseCtx) : baseCtx;
      tut = null;
      ui = createUi(ctx);
      hold = createHoldMachine({ hoverMs: 140 });
      tipPol = createTipPolicy({ shown: buttonTipsShown });
      shiftDown = false; ct.clear(); lastPtr = null; wasBusy = false; bustRect = null; coach = null;
      const run = ctx.state.run;
      if (!run || run.screen !== 'battle' || !run.battle) { ctx.scenes.go(run ? sceneForRunScreen(run.screen) : 'hub'); return; }
      const ids = NEED_ART(ctx.content, run, ctx.raw && ctx.raw.bosses && ctx.raw.bosses.bosses);
      const coinNow = pouchCoinFilter(run);
      const need = ctx.manifest.assets.filter((a) => (ids.has(a.id) && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'coin' && ctx.assets.status(a.id) !== 'loaded' && coinNow(a.id)) || (a.id.startsWith('bg_act') && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'relic' && ctx.assets.status(a.id) !== 'loaded') || (a.kind === 'consum' && ctx.assets.status(a.id) !== 'loaded'));
      ctx.assets.load((a) => a.kind === 'coin' && ctx.assets.status(a.id) !== 'loaded', { priority: 5 }); // 이번 주머니 밖 코인은 기다리지 않고 뒤에서(ART1)
      const go = () => {
        if (ctx.scenes.current() && ctx.scenes.current().scene !== me()) return;
        S = createSessionV2(ctx, params || {});
        V = null;
        buildView();
        ctx.fx.resetCounters();
        ctx.audio.playBgm(S.style.bgm, { stage: 0, fade: S.real && S.real.kind === 'boss' ? 0.4 : undefined }); // 보스 입장은 곡이 곧바로 바뀐다(FX25)
        tray = createRelicTray({
          getIds: () => S.disp.relics, artOf: (id) => ctx.content.getRelic(id).art, top: HUD_H, anchorX: RELIC.x - 4,
          drawCell: (g, id, x, y, hov) => drawRelicCell(g, V, id, { x: x + 1, y: y + 1 }, hov),
          drawTip: (g, id, rect) => drawTip(g, tipForV2(V, { kind: 'relic', id }), rect, 'right'),
          onCell: (id) => { if (ctx.content.getRelic(id).manual) S.useRelic(id); },
        });
        setLetterbox(S.run.act);
        loading = false;
        if (!isTutorial) { const m = S.run.relics.map((id) => ctx.content.getRelic(id)).find((r) => r.manual); if (m && ++manualBattlesSeen <= 2) manualHint = m.name; }
        if (!isTutorial && S.alive().length >= 2) multiTargetHint = ++multiBattlesSeen <= 2; // 두 마리 전투 첫 두 번만 대상 바꾸는 법 안내(FX16-5)
        // 튜토리얼은 자기 안내만 쓴다(상황 해설 카드·큐 없음).
        setupProgressive();
        ex = isTutorial ? NO_EXPLAIN : createExplainCardV2(ctx, { S, hold, scene: () => scene, calm: explainCalm, clearHover: () => { hover = null; pin = null; } });
        if (!isTutorial && hintQ) { const prev = S.onEvents; S.onEvents = (evs) => { if (prev) prev(evs); hintQ.offer(evs); }; hintQ.offer(startEventsOf(S.real)); } // 첫 발생 힌트(FX26) + 전투 시작 상태(글림의 시작 축복 — CHAR2)
        S.p2Block = () => !!((tut && tut.active) || (ex && ex.active)); // 튜토리얼·해설 카드가 떠 있으면 원인 말풍선은 만들지 않는다
        tut = isTutorial ? createBattleTutorialV2(ctx, S, { onSkip: () => endTutorial('skipped'), onDone: () => endTutorial('finished') }) : null;
        if (!isTutorial && needsV2Prompt(ctx.state.settings) && !tutorialSuppressed(ctx)) askV2Tutorial();
        if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.fx26 = { state: () => ({ battleNo, p2: S.p2Now || null, hint: hintQ && hintQ.head() ? hintQ.head().text : null, hintRect, tier: p2Tier() }), offer: (evs) => (hintQ ? hintQ.offer(evs) : 0) }; // FX26 검수 훅
        if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.tutorial = () => (tut && tut.active ? tut.debug() : null);
        if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.fx60 = { set: (php, pblock, ehp, eblock) => { const d = S.disp; if (php != null) { d.player.hp = Math.round(d.player.maxHp * php); S.hpShown = d.player.hp; S.hpGhost = php; } if (pblock != null) d.player.block = Math.round(d.player.maxHp * pblock); d.enemies.forEach((e) => { if (ehp != null) e.hp = Math.max(1, Math.round(e.maxHp * ehp)); if (eblock != null) e.block = Math.round(e.maxHp * eblock); }); } }; // FX60 캡처 훅(체력·방어도 비율 강제)
        if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.fx72 = { set: (idx, hp, maxHp, block) => { const e = S.disp.enemies[idx]; if (!e) return; e.maxHp = maxHp; e.hp = hp; e.block = block; const u = [...S.stage.units.values()].find((x) => x.instId === e.instId); if (u) { u.hpShown = hp; u.hpGhost = hp / maxHp; u.blockShown = Math.min(1, block / maxHp); } }, n: () => S.disp.enemies.length }; // FX72 캡처 훅(적별 HP·방어 강제)
        if (ctx.debug) installDebugV2(ctx, S, scene, { oddsBar: () => oddsRect, hot: () => hot.map((h) => ({ kind: h.kind, x: h.x, y: h.y, w: h.w, h: h.h, status: h.status, n: h.n, owner: h.owner, id: h.id })) });
      };
      if (need.length) { const ids2 = new Set(need.map((a) => a.id)); Promise.race([ctx.assets.load((a) => ids2.has(a.id), { priority: 8 }), new Promise((r) => setTimeout(r, 5000))]).then(go) /* 5초 상한: 늦는 에셋은 폴백 실루엣으로 시작하고 도착하면 바뀐다(ART1) */; } else go();
    },
    update() {
      t++;
      if (loading) return;
      if (ex && ex.update()) return; // 해설 카드가 떠 있는 동안 게임 시계를 멈춘다
      if (S.freeze > 0) { S.freeze--; return; }
      if (S.slowLeft > 0 && (S.slowLeft-- & 1)) return; // 슬로모션: 홀수 틱은 건너뛴다
      tickSession(S);
      buildView();
      S.dir.update();
      S.overlay.update();
      S.stage.update(S.disp);
      S.ht.update(V);
      ui.update();
      hold.update(1000 / 60);
      S.hoverKey = hold.state();
      { // FX29a: 토스·정산이 시작되는 순간 포인터가 움직이기 전까지 툴팁 억제 + 
        const busy = !!(S.resolving || S.flights.size > 0 || S.dir.busy);
        if (busy && !wasBusy) { if (lastPtr) tipPol.suppress(lastPtr.x, lastPtr.y); if (S.bustPanel && S.tick >= S.bustPanel.at) S.bustPanel.dismissed = true; }
        wasBusy = busy;
        tipPol.observe(S.hoverKey.active ? S.hoverKey.key : null);
      }
      ctx.cycle.stage = S.reduce() ? 0 : Math.max(S.heatStage(), S.overlay.boosting() ? 3 : 0);
      if (S.style.bgm === 'bgm_house') ctx.audio.setBgmStage(ctx.cycle.stage);
      if (S.buffered === 'cashout' && S.canAct()) { S.buffered = null; if (!S.disp.pending) S.cashout(); }
      if (S.sel && !S.disp.hand.some((c) => c.inst === S.sel)) S.sel = null;
      if (S.ending) { S.ending.t++; if (S.ending.t >= 16 && !S.dir.busy) { if (S.ending.quiet === undefined) S.ending.quiet = 0; if (!ex.endingTick(S.ending)) leave(); } endWd.tick(); }
      if (tut && !ui.hasModal()) tut.update();
      ex.tick(ui.hasModal());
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
      const zoomed = S.camera.begin(g);
      drawBg(g);
      S.ht.drawTable(g, V);
      S.overlay.drawTable(g, t);
      S.overlay.drawMelt(g, ctx.cycle.clock);
      for (const u of S.stage.units.values()) if (!u.dying && !u.gone) hot.push({ x: Math.round(u.actor.x) - 44, y: 90, w: 88, h: 150, kind: 'enemy', id: u.instId });
      S.stage.drawActors(g, S.disp, S.heatStage());
      drawEnemyMarks(g);
      for (const fl of S.flights.values()) if (fl.visible) fl.draw(g, ctx.cycle.clock);
      S.stage.drawOverhead(g, S.disp, hot, { hoverId: hover && (hover.kind === 'enemy' || hover.kind === 'intent') ? hover.id : null });
      S.dir.efx.draw(g);
      S.stage.drawPlayerOverhead(g, S.disp, hot, { shown: S.hpShown, ghost: S.hpGhost });
      S.dir.drawFlies(g, ctx.cycle.clock);
      drawHeatGauge(g, V, hot);
      drawSettleLine(g, V, hot);
      drawPouchButton(g, V, hot);
      drawButtons(g, V, hot);
      drawSettleNote(g);
      S.ht.drawHand(g, V);
      V.relicTrayOpen = tray.isOpen();
      tray.sync(drawTopBar(g, V, hot), RELIC.x - 4);
      tray.render(g);
      if (zoomed) g.restore();
      if (S.suspenseUntil > S.tick) drawEdgePulse(g, S.tick, PAL, { reduceFx: S.reduce() });
      layers.add(Z.BANNER, (gg) => S.overlay.draw(gg), { id: 'overlay' });
      if (tut && tut.active && !ui.hasModal()) layers.add(Z.TUTORIAL_SPOT, (gg) => tut.render(gg), { id: 'tutorial' });
      if (drag && drag.active) layers.add(Z.HINT_LINE, (g) => {
        if (!S.reduce()) {
          g.fillStyle = drag.armed ? PAL[27] : PAL[29];
          for (let y = drag.y - 20; y > 152; y -= 8) g.fillRect(drag.x, y, 1, 3);
        }
        drawText(g, drag.armed ? '놓으면 던져요' : '위로 더 끌어요', drag.x, drag.y - 34, { font: 'sm', align: 'center', color: drag.armed ? C.yellow_4 : C.mauve_2, outline: PAL[0] });
      }, { id: 'dragHint' });
      const hs = hold.state();
      tipUp = false;
      const cur = ctx.scenes.current();
      const tapT = ct.pin() ? hotByKey(ct.pin().key) : null; // 터치로 고정된 툴팁 대상
      if (ct.pin() && !tapT) ct.clear();
      const hsT = hs.active && hs.key ? hotByKey(hs.key) : null;
      const hoverT = hsT && hs.touch && pickCard(hsT) ? null : hsT; // 터치로 누르고 있는 동안 코인·소모품은 길게 누르기(상세)·탭(기본)이 따로 처리
      const tip0 = pin || tapT || hoverT;
      const overEnemy = !!tip0 && (tip0.kind === 'enemy' || tip0.kind === 'intent');
      setTipAvoid(cur && cur.scene !== me() ? [] : [THROW_BTN, CASHOUT_BTN, MENU, ...(overEnemy ? [HAND_ZONE] : []), ...(oddsRect ? [oddsRect] : []), ...(S.disp.pending ? [{ x: 446, y: PENDING_Y + 1, w: 78, h: 22 }] : [])], 'battle');
      // ── 정보 위계(FX26): 동시에 보이는 P2 는 1개. 원하는 것들을 알리고 중재자가 고른 하나만 그린다.
      let tipDraw = null;
      if (!ui.hasModal() && !tray.isOpen() && (pin || !tipPol.suppressed())) { // FX29a: 토스·정산 직후엔 포인터가 움직이기 전까지 억제
        const target = pin || tapT || hoverT;
        const settleBusy = (target && (target.kind === 'cashout' || target.kind === 'settleLine')) && (S.note || S.resolving); // 정산 결과 줄을 툴팁이 가리지 않게
        const btnOk = !target || (target.kind !== 'throw' && target.kind !== 'cashout') || pin || tipPol.buttonAllowed(target.kind, { shift: shiftDown || tipState.shift, touchLong: !!hoverT && S.hoverKey.touch }); // 던지기·정산 설명은 첫 3번만(이후엔 Shift·길게 누르기)
        if (target && !settleBusy && btnOk) {
          const isCoin = target.kind === 'handCoin' || target.kind === 'tableCoin';
          const level = pin ? 'detail' : tapT ? ct.pin().level : tipPol.level({ shift: shiftDown || tipState.shift });
          const tip = tipForV2(V, target, isCoin || target.kind === 'gauge' ? { level } : {});
          if (tip) { tipDraw = { tip, target }; if (isCoin && level === 'basic' && !tapT && !isTutorial) coachOnce('ui_tip_detail'); }
        }
      }
      bustRect = null;
      if (bustPanelLive()) {
        const bp = S.bustPanel;
        const lay = bustPanelLayout(bp.report);
        bustRect = { x: PANEL_RECT.x, y: PANEL_RECT.y, w: lay.w, h: lay.h };
        layers.add(Z.HINT_LINE, (gg) => drawBustPanel(gg, bp.report, S.tick - bp.at, { reduceFx: S.reduce() }), { id: 'bustResult', rect: bustRect });
      } else if (S.bustPanel && (S.bustPanel.dismissed || S.tick >= S.bustPanel.at + PANEL_HOLD)) S.bustPanel = null;
      if (coach && t >= coach.until) coach = null;
      const hrow = hintRow() || (coach && !S.disp.pending && !S.ending ? { text: coach.text, color: C.yellow_3, prio: 1, y: 274 } : null); // 코인을 가리키면 막대가 y 255~270 을 쓰므로 그 아래 줄
      const causeLive = S.tick < (S.causeUntil || 0) && !!S.causeRect;
      p2.clear();
      p2.hold(holdsP2(p2Tier()));
      p2.want('tutorial', !!(tut && tut.active));
      p2.want('explain', !!(ex && ex.active));
      p2.want('cause', causeLive);
      p2.want('tooltip', !!tipDraw);
      p2.want('hint', !!hrow);
      S.p2Now = p2.winner();
      if (causeLive && p2.allowed('cause')) layers.add(Z.HINT_LINE, () => {}, { id: 'causeBubble', rect: S.causeRect });
      if (tipDraw && p2.allowed('tooltip')) {
        const { tip, target } = tipDraw;
        const overTable = target.kind === 'cashout' || target.kind === 'settleLine'; // 정산 호버: 툴팁 1개를 판 위쪽에(손패·버튼을 안 가린다, FX16-4)
        tipUp = true;
        const anchor = overTable ? TABLE_PANEL : (target.rect || target);
        const isCoinTip = !!tip.coin && (target.kind === 'handCoin' || target.kind === 'tableCoin');
        // 일반은 판까지 포함한 핵심 영역을 피하고, 상세는 판(비었을 때 자주 덮는다)만 허용한다 — 체력·적 의도·정산 줄·다른 손패는 상세도 피한다
        const place = isCoinTip ? { avoid: coreAvoidRects({ hot, handRects: S.disp.hand.map((c, i) => handRect(i)).filter((_, i) => !(target.kind === 'handCoin' && i === target.index)), table: tip.level === 'basic' ? TABLE_PANEL : null, extra: [MENU, ...(oddsRect ? [oddsRect] : [])] }), spots: coinTipSpots(anchor), // FX34: 상세는 코인 툴팁·공식 상자·키워드 패널을 한 덩어리로 놓는다 — 다른 판 위 코인·손패·핵심 정보는 hard
          ...(tip.level === 'basic' ? {} : { plan: lumpAvoidSets({ hot, handRects: S.disp.hand.map((c, i) => handRect(i)).filter((_, i) => !(target.kind === 'handCoin' && i === target.index)), tableRects: S.disp.table.map((e, i) => ({ ...tableSlot(i), w: 32, h: 32 })).filter((_, i) => !(target.kind === 'tableCoin' && i === target.index)), table: TABLE_PANEL, extra: [MENU, THROW_BTN, CASHOUT_BTN, ...(oddsRect ? [oddsRect] : [])], anchor }) }) } : null;
        layers.add(Z.TOOLTIP, (gg) => drawTip(gg, tip, anchor, overTable || hs.touch || tapT ? 'above' : 'right', place), { id: 'tooltip' });
        if (ctx.explain) ctx.explain.noteTip(tip);
      }
      hintRect = null;
      if (hrow && p2.allowed('hint')) {
        const hw = measureText(hrow.text, 'sm');
        layers.add(Z.HINT_LINE, (gg) => drawHintRow(gg, hrow), { id: 'hintLine', rect: { x: hintCx(hw) - (hw >> 1), y: (hrow.y || 258) - 1, w: hw, h: 10 } });
        if (hrow.ev && hintQ) hintQ.shown();
      }
      layers.add(Z.HINT_LINE, (gg) => drawInfo(gg), { id: 'info' }); // 던지기 직전 막대·선택 안내는 툴팁 아래(FX20)
      if (ex) layers.add(Z.EXPLAIN_CARD, (gg) => ex.render(gg), { id: 'explain' });
      layers.add(Z.MODAL, (gg) => ui.render(gg), { id: 'ui' });
      layers.flush(g);
    },
    onInput(ev) {
      if (loading) return;
      if (ev.type === 'keydown' && ev.key === 'Shift') shiftDown = true;
      else if (ev.type === 'keyup' && ev.key === 'Shift') shiftDown = false;
      if (ev.pointerType === 'mouse' || ev.pointerType === undefined) { if (ev.type === 'pointermove' || ev.type === 'pointerdown') { lastPtr = { x: ev.x, y: ev.y }; if (ev.type === 'pointermove') tipPol.move(ev.x, ev.y); } }
      if (ex && ex.active) { ex.onInput(ev); return; }
      if (ui.hasModal()) { ui.onInput(ev); return; }
      if (bustPanelLive()) { // FX29a: 터짐 결과 패널 — 클릭/키로 닫는다(패널 위 클릭은 먹고, 나머지는 그대로 통과)
        if (ev.type === 'pointerdown') { const inside = bustRect && inRect(bustRect, ev.x, ev.y); S.bustPanel.dismissed = true; if (inside) return; }
        else if (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape')) { S.bustPanel.dismissed = true; return; }
      }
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
          hover = pick(ev.x, ev.y);
          if (hover && hover.kind === 'player') hover = null;
          if (ev.pointerType === 'mouse' && hover && (hover.kind === 'handCoin' || hover.kind === 'cashout' || hover.kind === 'throw') && keyOf(hover) !== lastHoverKey) ctx.audio.playSfx('sfx_ui_hover');
          lastHoverKey = keyOf(hover);
          hold.move(ev.x, ev.y, lastHoverKey, ev.pointerType || 'mouse');
          break;
        case 'pointerdown': if (ev.button === 0 || ev.pointerType !== 'mouse') onDown(ev); break;
        case 'drag': onDrag(ev); break;
        case 'pointerup': if (ev.button === 0 || ev.pointerType !== 'mouse') onUp(ev); break;
        case 'longpress': { const p = pick(ev.x, ev.y); if (pickCard(p) && isTouchLike(ev.pointerType)) { ct.longpress(keyOf(p)); ctx.audio.playSfx('sfx_ui_click'); } break; }
        case 'contextmenu': { const p = pick(ev.x, ev.y); if (p && (p.kind === 'handCoin' || p.kind === 'tableCoin')) { pin = { ...p, pinned: true }; ctx.audio.playSfx('sfx_ui_click'); } break; }
        case 'keydown': onKey(ev); break;
        default: break;
      }
    },
    onResume() { if (S) { S.infoCache.clear(); S.refreshInfo(); } },
    exit() {
      setLetterbox(null);
      clearProgressive();
      if (S) { for (const f of S.flights.values()) if (f.spin && f.spin.stop) f.spin.stop(); S.camera.clear(); }
      ctx.fx.clear();
      ctx.cycle.stage = 0;
      ctx.cursorFrame = 0;
      ctx.tweens.clear();
      ctx.audio.setBgmStage(0);
    },
  };

  /** 터짐 결과 패널이 보이는 중인가(표시 시각 이후·미해제·4초 이내). */
  function bustPanelLive() {
    const b = S && S.bustPanel;
    return !!(b && !b.dismissed && S.tick >= b.at && S.tick < b.at + PANEL_HOLD && !isTutorial);
  }

  function hotByKey(key) {
    for (let i = hot.length - 1; i >= 0; i--) if (keyOf(hot[i]) === key) return hot[i];
    if (key.startsWith('hc:')) { const i = S.disp.hand.findIndex((c) => `hc:${c.inst}` === key); if (i >= 0) return { kind: 'handCoin', index: i, rect: handRect(i) }; }
    if (key.startsWith('tc:')) { const i = S.disp.table.findIndex((c) => `tc:${c.inst}` === key); if (i >= 0) { const s = tableSlot(i); return { kind: 'tableCoin', index: i, rect: { x: s.x, y: s.y, w: 32, h: 32 } }; } }
    return null;
  }

  /** UIQ1: 캔버스 밖 띠(터치 1× 레터박스)를 막 바탕색으로 칠한다. act=null 이면 기본(midnight)으로. */
  function setLetterbox(act) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const root = document.documentElement.style;
    if (act == null) root.removeProperty('--letterbox');
    else { try { root.setProperty('--letterbox', PAL[actPalette(act).bgRamp[1]]); } catch { /* 팔레트 없음 */ } }
  }

  const reported = new Set();
  for (const name of ['update', 'render', 'onInput']) {
    const fn = scene[name].bind(scene);
    scene[name] = (...a) => {
      try { return fn(...a); } catch (e) {
        const k = `${name}:${e && e.message}`;
        if (!reported.has(k)) { reported.add(k); console.error(`[battle v2] ${name} 오류`, e); }
        return undefined;
      }
    };
  }

  return scene;
}
