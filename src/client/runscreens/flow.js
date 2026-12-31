// 런 화면 공용 흐름: dispatchRun 호출 → 거부 토스트 · commitRun(스냅샷) · 도감 반영 · 화면 이동. 런 상태는 여기서만 바꾼다.
import { dispatchRun } from '../rules.js';
import { sceneForRunScreen } from '../nav.js';
import { dlog, runSummary } from '../diag.js';

export const REJECT_TEXT = {
  notEnoughGold: '칩이 모자라요', soldOut: '이미 팔렸어요', itemSlotsFull: '소모품 칸이 가득 찼어요', removeUsed: '이번 상점에서는 이미 제거했어요.', upgradeUsed: '이번 상점에서는 이미 강화했어요.',
  notUpgradable: '강화할 수 없는 면이에요', notMergeable: '합성할 수 없는 코인이에요', notReforgeable: '리포지할 수 없는 코인이에요', alreadyTaken: '이미 받았어요',
  requireFailed: '조건이 맞지 않아요', pendingChoice: '먼저 선택을 끝내야 해요', wrongScreen: '지금은 할 수 없어요', badNode: '갈 수 없는 곳이에요',
};

/**
 * 런 행동 실행. 성공 → { run, events, battleEvents }, 거부 → null(토스트·취소음).
 * 실행 전에 경과 시간을 `time` 행동으로 누적한다(점수·업적용, 한 번에 최대 30초).
 */
export function runAct(ctx, action, { quiet = false } = {}) {
  let run = ctx.state.run;
  if (!run) return null;
  const nowMs = ctx.now();
  const last = ctx.runStamp || nowMs;
  ctx.runStamp = nowMs;
  const dt = Math.min(30000, Math.max(0, nowMs - last));
  if (dt > 0 && action.type !== 'time' && run.outcome === null) run = dispatchRun(ctx.content, run, { type: 'time', ms: dt }).run;
  const res = dispatchRun(ctx.content, run, action);
  const rej = res.events.find((e) => e.t === 'rejected');
  if (rej) {
    dlog(ctx, 'rejected', { reason: rej.reason, act: action.type, run: runSummary(run) }, true);
    if (!quiet) ctx.ui.toast(REJECT_TEXT[rej.reason] || `할 수 없어요 (${rej.reason})`, { tone: 'warn' });
    ctx.audio.playSfx('sfx_ui_cancel');
    // 화면 불일치(엔진은 이미 다른 화면인데 씬이 남아 있음) → 갇히지 않게 엔진 화면의 씬으로 보낸다.
    if (rej.reason === 'wrongScreen') {
      const want = sceneForRunScreen(run.screen);
      const cur = ctx.scenes.current && ctx.scenes.current();
      if (want && cur && cur.id !== want) ctx.scenes.go(want);
    }
    return null;
  }
  ctx.state.commitRun(res.run);
  dlog(ctx, 'act', { type: action.type, ev: [...new Set(res.events.map((e) => e.t))].slice(0, 10), screen: res.run.screen }, /^(rest|buy|event|leaveShop|proceed)/.test(action.type));
  recordCodex(ctx, res.events, action.type === 'eventChoice' && res.run.event ? { id: res.run.event.id, index: action.index } : null);
  return res;
}

/** 획득 이벤트를 도감에 합집합으로 반영. */
/** pick = 방금 고른 이벤트 선택지 { id, index } — 이벤트 도감(CX1)에는 선택 번호만 남긴다. */
export function recordCodex(ctx, events, pick = null) {
  const coins = [];
  const relics = [];
  const items = [];
  const enemies = [];
  const evs = [];
  for (const e of events) {
    if (e.t === 'battleStarted') for (const id of e.encounter || []) { if (!ctx.content || !ctx.content.hasEnemy || ctx.content.hasEnemy(id)) enemies.push(id); } // DY-02: 싸운 적은 전투 시작 때 도감에 기록
    else if (e.t === 'coinAdded') coins.push(e.id);
    else if (e.t === 'relicGained') relics.push(e.id);
    else if (e.t === 'itemGained') items.push(e.id);
    else if (e.t === 'eventStarted') evs.push(e.id); // CX1: 이벤트 방문 순간 영구 기록(런 안 seenEvents 와 별개)
  }
  const gain = { coins, relics, items, enemies };
  if (evs.length) gain.events = evs;
  if (pick && Number.isInteger(pick.index)) { gain.events = [...(gain.events || []), pick.id]; gain.evPick = { [pick.id]: pick.index }; }
  if (coins.length || relics.length || items.length || enemies.length || gain.events) ctx.state.codex(gain);
}

/** 런 화면 상태에 맞는 씬으로 이동. */
export function routeRun(ctx, run = ctx.state.run) {
  const cur = ctx.scenes.current && ctx.scenes.current();
  dlog(ctx, 'route', { from: cur ? cur.id : null, to: run ? sceneForRunScreen(run.screen) : 'hub', screen: run ? run.screen : null });
  if (!run) { ctx.scenes.go('hub'); return; }
  ctx.scenes.go(sceneForRunScreen(run.screen));
}

/** 씬 enter 가드: 런이 없거나 화면이 다르면 맞는 씬으로 보낸다. 반환 true = 이 씬에 머물러도 됨. */
export function guardScreen(ctx, screen) {
  const run = ctx.state.run;
  if (!run) { ctx.scenes.go('hub'); return false; }
  if (run.screen !== screen) { routeRun(ctx, run); return false; }
  return true;
}

/** 모든 화면 공통 사운드 훅(클릭·취소). */
export const sfx = (ctx, name) => { try { ctx.audio.playSfx(name); } catch { /* 오디오 미준비 */ } };
