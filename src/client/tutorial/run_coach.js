// 런 화면 해설: 맵·보상·상점·휴식·이벤트에 처음 들어올 때 "방금 일어난 일" 카드 1장(총 5장). 전투 해설(explain/)과 같은 카드 형식.
// 씬은 이름 붙은 대상 사각형 R({ 이름: 사각형 | 사각형[] | () => 사각형(들) })만 넘기고, 문구는 explain/concepts.js 의 RUN 항목이 가진다.
// 본 기록은 settings.tutorialSeen[key](옛 코치마크 키와 같음), 끄기는 settings.tutorialHints=false.
import { createExplainCard } from '../explain/card.js';
import { CONCEPT_BY_ID, RUN_KEYS } from '../explain/concepts.js';
import { shouldCoach, seenPatch, tutorialSuppressed, AUTO_COACH_KEYS } from './progress.js';

const resolveRects = (R, names) => (names || []).flatMap((n) => {
  const v = R[n];
  const r = typeof v === 'function' ? v() : v;
  return r ? (Array.isArray(r) ? r : [r]) : [];
});

/**
 * 처음 들어온 화면이면 카드를 띄우는 핸들을 돌려준다(런 화면이 아닌 키는 null).
 * gate() 가 거짓인 동안(도입 연출·이동 중)은 보이지도 입력을 가로채지도 않는다. 뜨는 순간 "봄" 으로 기록한다.
 * 이미 봤거나 꺼져 있어도 핸들은 돌려준다(디버그 force 용) — 그때는 active 가 거짓이라 입력을 막지 않는다.
 */
export function startCoach(ctx, key, R, { gate = null, when = null } = {}) {
  if (!RUN_KEYS.includes(key)) return null;
  const card = createExplainCard(ctx);
  const open = () => !gate || gate();
  const settings = ctx.state.settings;
  let pendingAuto = !tutorialSuppressed(ctx) && shouldCoach(settings, key) && AUTO_COACH_KEYS.includes(key); // FX26: 자명한 화면은 첫 방문 안내 0
  const mark = () => { try { ctx.state.patchSettings(seenPatch(ctx.state.settings, key)); } catch { /* 저장 실패해도 진행 */ } };
  const showConcept = (id) => {
    const c = CONCEPT_BY_ID[id];
    if (!c) return false;
    card.show({
      concept: c, rects: () => resolveRects(R, c.rects), avoid: () => resolveRects(R, ['avoid']),
      onDone: ({ off }) => { if (off) { try { ctx.state.patchSettings({ tutorialHints: false }); } catch { /* 무시 */ } } },
    });
    return true;
  };
  if (ctx.explain) ctx.explain.host = { scene: key, show: (id) => showConcept(id), card: () => card.debug() };
  if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.coach = () => (card.active ? { key, ...card.debug(), gated: !open() } : null);
  return {
    get active() { return card.active || pendingAuto; },
    update() {
      if (pendingAuto && open()) { pendingAuto = false; if ((!when || when()) && showConcept(key)) mark(); } // when: 그 규칙이 실제로 걸린 순간에만
      if (card.active && open()) card.update();
    },
    render(g) { if (card.active && open()) card.render(g); },
    onInput(ev) { return card.active && open() ? card.onInput(ev) : false; },
    card,
    debug: () => card.debug(),
  };
}
