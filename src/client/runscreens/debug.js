// ?debug=1 전용 QA 훅(K3): window.__tf.autoWin() — 전투를 즉시 승리 처리하고 보상 화면으로, giveGold(n), act(action).
// 전투 씬(K2)이 아직 없거나 느려도 런 화면 흐름을 끝까지 검증할 수 있게 한다. 실서비스 경로에는 영향이 없다.
import { dispatchRun, legalRunActions } from '../../shared/run.js';
import { routeRun, runAct } from './flow.js';

/** 정책 봇: pending 이면 첫 선택, 아니면 첫 토스, 없으면 정산. 적 HP 1·플레이어 HP 크게 바꾼 복제본으로 끝까지 돌린다. */
export function winBattle(content, run) {
  if (run.screen !== 'battle' || !run.battle) return null;
  const keep = { hp: run.hp, maxHp: run.maxHp };
  let r = structuredClone(run);
  for (const e of r.battle.enemies) { e.hp = Math.min(e.hp, 1); }
  r.battle.player.hp = 9999;
  r.battle.player.maxHp = 9999;
  const log = [];
  let last = [];
  for (let i = 0; i < 600 && r.screen === 'battle'; i++) {
    const acts = legalRunActions(content, r);
    const toss = acts.find((a) => a.type === 'battle' && a.action.type === 'toss' && !a.action.call);
    const pend = acts.find((a) => a.type === 'battle' && a.action.type === 'choose');
    const cash = acts.find((a) => a.type === 'battle' && a.action.type === 'cashout');
    const a = pend || toss || cash || acts[0];
    if (!a) break;
    const res = dispatchRun(content, r, a);
    if (res.events[0] && res.events[0].t === 'rejected') { log.push(res.events[0]); break; }
    r = res.run;
    last = res.events;
  }
  if (r.screen === 'battle') return { run: null, log };
  if (r.screen !== 'over') r = { ...r, hp: Math.min(keep.hp, keep.maxHp), maxHp: keep.maxHp };
  if (r.screen === 'over') log.push({ outcome: r.outcome, last });
  return { run: r, log };
}

export function installDebugHooks(ctx) {
  if (typeof window === 'undefined' || !window.__tf || window.__tf.k3AutoWin) return;
  const tf = window.__tf;
  const win = () => {
    const r = ctx.state.run;
    if (!r) return false;
    const res = winBattle(ctx.content, r);
    if (!res || !res.run) return false;
    if (res.run.screen === 'over') console.warn('[autoWin over]', JSON.stringify(res.log));
    ctx.state.commitRun(res.run);
    routeRun(ctx, res.run);
    return res.run.screen;
  };
  tf.k3AutoWin = win; // 항상 이기는 치트 봇(적 HP 1·플레이어 HP 9999)
  if (!tf.autoWin) tf.autoWin = win;
  tf.giveGold = (n) => {
    const r = ctx.state.run;
    ctx.state.commitRun({ ...r, gold: r.gold + n });
    return ctx.state.run.gold;
  };
  tf.act = (action) => { const res = runAct(ctx, action, { quiet: true }); if (res) routeRun(ctx, res.run); return !!res; };
  tf.run = () => ctx.state.run;
  /** 맵 화면에서 특정 이벤트를 바로 연다(QA). */
  tf.openEvent = (id) => {
    const r = ctx.state.run;
    if (!r || r.screen !== 'map') return false;
    const next = { ...r, screen: 'event', event: { id, chosen: null, result: null, success: null, toss: null }, seenEvents: r.seenEvents.includes(id) ? r.seenEvents : [...r.seenEvents, id] };
    ctx.state.commitRun(next);
    routeRun(ctx, next);
    return true;
  };
}
