// 전투 해설 카드 v2 연결: S1 의 해설 구조(ctx.explain 큐·explain/card.js)를 그대로 쓰고, v2 개념 4장(열기·터짐·정산·의도)과
// v2 화면의 대상 사각형(열기 게이지·정산 버튼)만 바꾼다. 연출이 끝난 조용한 순간에만, 한 전투 1장.
import { createExplainCard } from '../../explain/card.js';
import { CONCEPT_BY_ID_V2 } from '../../explain/concepts_v2.js';
import { conceptWithInfo } from '../../explain/concepts.js';
import { battleTargets, resolveDeadSubject } from '../../explain/targets.js';
import { GAUGE2, gaugeRowY } from './hud.js';
import { CASHOUT_BTN } from './buttons.js';

/** 카드가 가리킬 사각형(순수 좌표). 게이지·정산 버튼은 v2 배치, 나머지(판·적 의도…)는 v1 좌표 표를 그대로 쓴다. */
export function gaugeRectV2() { return { x: 0, y: GAUGE2.y - 4, w: GAUGE2.hotW, h: gaugeRowY(0) + GAUGE2.h + 60 - (GAUGE2.y - 4) }; }
export function targetsV2(S, names, item = {}) {
  const out = [];
  for (const n of names) {
    if (n === 'gauge') out.push(gaugeRectV2());
    else if (n === 'cashout') out.push({ x: CASHOUT_BTN.x - 2, y: CASHOUT_BTN.y - 2, w: CASHOUT_BTN.w + 4, h: CASHOUT_BTN.h + 4 });
    else out.push(...battleTargets(S, [n], item));
  }
  return out;
}

export function createExplainCardV2(ctx, { S, hold, calm, clearHover }) {
  const card = createExplainCard(ctx);
  let quiet = 0;

  function show(item, auto = true) {
    const c0 = CONCEPT_BY_ID_V2[item.id];
    if (!c0 || !c0.target || !S) return false;
    const c = conceptWithInfo(c0, item.info);
    hold.cancel();
    clearHover();
    card.show({
      concept: c, rects: () => targetsV2(S, c.target, item),
      onDone: ({ off }) => { if (off) { try { ctx.state.patchSettings({ tutorialHints: false }); ctx.explain.clearQueue(); } catch { /* 무시 */ } } },
    });
    if (auto) ctx.explain.mark(c.id);
    return true;
  }

  ctx.explain.startBattle();
  S.onEvents = (evs) => ctx.explain.offerEvents(evs, S.tick);
  if (S.introEv) ctx.explain.offerEvents(S.introEv, S.tick);
  ctx.explain.host = { scene: 'battle', show: (id, at, instId = null, info = null) => show({ id, at, ...(at ? { subject: at } : {}), ...(instId ? { instId } : {}), ...(info ? { info } : {}) }, false), card: () => card.debug() };

  return {
    get active() { return card.active; },
    /** true 면 카드가 떠 있어 게임 시계를 멈춘다. */
    update() { if (card.active) { card.update(); return true; } return false; },
    render(g) { if (card.active) card.render(g); },
    onInput(ev) { card.onInput(ev); },
    /** 매 틱: 연출이 끝나 조용한 상태가 12틱 이어지면 큐의 다음 카드를 띄운다. */
    tick(hasModal) {
      if (card.active || hasModal) return;
      if (!calm()) { quiet = 0; return; }
      if (++quiet < 12) return;
      const it = ctx.explain.nextBattle((q) => resolveDeadSubject(S, q));
      if (it) show(it);
    },
    /** 전투를 끝낸 사건의 해설: 승패 연출 뒤 화면을 넘기기 전에 띄운다(true = 아직 보여 주는 중/띄움). */
    endingTick(ending) {
      if (card.active) return true;
      if (!ctx.explain.enabled() || !ctx.explain.queued().length) return false;
      if (++ending.quiet < 12) return true;
      const it = ctx.explain.nextBattle((q) => resolveDeadSubject(S, q));
      return it ? show(it) || false : false;
    },
    debug: () => card.debug(),
  };
}
