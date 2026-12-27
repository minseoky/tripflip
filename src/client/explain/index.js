// 상황 해설 매니저(ctx.explain): 전투 이벤트 → 개념 후보 → 대기열(한 전투 최대 3장, 이월 없음) → 씬이 띄운다. 본 기록은 settings.tutorialSeen.
// 씬(전투·런 화면)은 enter 때 ctx.explain.host = { scene, show(id, at) } 를 등록한다(디버그 force 와 용어 사전용).
import { CONCEPTS, CONCEPT_BY_ID, bodyOf, titleOf } from './concepts.js';
import { conceptsFromEvents } from './detect.js';
import { createExplainQueue, explainOn, isSeen, seenPatch } from './logic.js';
import { tutorialSuppressed } from '../tutorial/progress.js';

export function createExplain(ctx) {
  const settings = () => (ctx.state ? ctx.state.settings : null);
  const queue = createExplainQueue({ getSettings: settings });
  const api = {
    host: null,
    /** 자동 해설을 띄워도 되나: 설정이 켜져 있고(기본) QA 억제 모드가 아님. */
    enabled: () => explainOn(settings()) && !tutorialSuppressed(ctx),
    startBattle() { queue.startBattle(); },
    offerEvents(events, ts = 0) { if (api.enabled()) queue.offer(conceptsFromEvents(events, { content: ctx.content }), ts); },
    nextBattle() { return api.enabled() ? queue.next() : null; },
    /** 개념을 "봄" 으로 기록(저장 실패해도 진행). */
    mark(id) { try { ctx.state.patchSettings(seenPatch(settings(), id)); } catch { /* 저장 실패해도 진행 */ } },
    seen: (id) => isSeen(settings(), id),
    /** 디버그: 현재 씬에 임의 카드를 강제로 띄운다(본 기록은 건드리지 않음). */
    force(id, at = null) { return api.host && CONCEPT_BY_ID[id] ? !!api.host.show(id, at) : false; },
    /** 용어 사전 목록: 본 개념은 이름·본문, 못 본 것은 ???. */
    glossary() {
      return CONCEPTS.map((c) => {
        const seen = api.seen(c.id);
        return { id: c.id, group: c.group, seen, name: seen ? c.name : '???', title: seen ? titleOf(c) : '???', body: seen ? bodyOf(c) : '아직 만나지 못한 개념이야. 게임을 하다 보면 알려 줄게.' };
      });
    },
    queued: () => queue.pending,
    clearQueue() { queue.clear(); },
  };
  return api;
}
