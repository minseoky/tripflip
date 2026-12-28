// 상황 해설 매니저(ctx.explain): 전투 이벤트 → 개념 후보 → 대기열(한 전투 최대 3장, 이월 없음) → 씬이 띄운다. 본 기록은 settings.tutorialSeen.
// 씬(전투·런 화면)은 enter 때 ctx.explain.host = { scene, show(id, at) } 를 등록한다(디버그 force 와 용어 사전용).
import { CONCEPTS, CONCEPT_BY_ID, bodyOf, titleOf, statusConceptId } from './concepts.js';
import { conceptsFromEvents } from './detect.js';
import { CONCEPT_BY_ID_V2, AUTO_IDS_V2 } from './concepts_v2.js';
import { conceptsFromEventsV2 } from './detect_v2.js';
import { createExplainQueue, explainOn, isSeen, seenPatch } from './logic.js';
import { tutorialSuppressed } from '../tutorial/progress.js';
import { kwIndex } from '../keywords/index.js';
import { isKwSeen, kwSeenPatch } from '../keywords/seen.js';

const conceptOfKeyword = (kid) => (CONCEPT_BY_ID[kid] ? kid : CONCEPT_BY_ID[statusConceptId(kid)] ? statusConceptId(kid) : null);
const collectStrings = (v, out, depth = 0) => {
  if (typeof v === 'string') out.push(v);
  else if (depth < 4 && v && typeof v === 'object') for (const x of Array.isArray(v) ? v : Object.values(v)) collectStrings(x, out, depth + 1);
  return out;
};

export function createExplain(ctx) {
  const settings = () => (ctx.state ? ctx.state.settings : null);
  const queue = createExplainQueue({ getSettings: settings, now: () => ctx.now(), autoOnly: true }); // S1: 자동 카드는 AUTO_IDS 4장만(나머지는 사전에서만)
  // Rules v2 전투(열기·터짐·정산·의도 4장)는 별도 큐·사전을 쓴다 — 지금 진행 중인 런의 rulesVersion 으로 고른다.
  const queue2 = createExplainQueue({ getSettings: settings, now: () => ctx.now(), autoOnly: true, byId: CONCEPT_BY_ID_V2, autoIds: AUTO_IDS_V2 });
  const v2 = () => !!(ctx.state && ctx.state.run && ctx.state.run.rulesVersion === 2);
  const kwSeenMem = new Set(); // 이번 접속에서 이미 기록한 키워드(프레임마다 저장하지 않게)
  const api = {
    host: null,
    /** 자동 해설을 띄워도 되나: 설정이 켜져 있고(기본) QA 억제 모드가 아님. */
    enabled: () => explainOn(settings()) && !tutorialSuppressed(ctx),
    startBattle() { queue.startBattle(); queue2.startBattle(); },
    offerEvents(events, ts = 0) {
      if (v2()) { if (api.enabled()) queue2.offer(conceptsFromEventsV2(events), ts); return; }
      if (api.enabled()) { queue.offer(conceptsFromEvents(events, { content: ctx.content }), ts); return; }
      // 해설을 꺼 둬도 실제로 겪은 개념은 용어 사전에 남긴다(HW-03)
      if (!explainOn(settings()) && !tutorialSuppressed(ctx)) for (const c of conceptsFromEvents(events, { content: ctx.content })) if (CONCEPT_BY_ID[c.id] && !api.seen(c.id)) api.mark(c.id);
    },
    /** 툴팁에 나온 키워드도 "본 개념"으로 기록(HW-03). tip 은 문자열·배열·객체 어느 것이든 된다. */
    noteTip(tip) {
      if (tutorialSuppressed(ctx)) return;
      for (const s of collectStrings(tip, [])) for (const h of kwIndex().hits(s)) { const cid = v2() ? (CONCEPT_BY_ID_V2[`${h.id}2`] ? `${h.id}2` : null) : conceptOfKeyword(h.id); if (cid && !api.seen(cid)) api.mark(cid); }
    },
    /** 키워드 패널이 뜬 키워드를 "만난 것" 으로 기록(도움말 키워드 탭이 밝힌다). 같은 id 는 한 번만 저장한다. */
    noteKeywords(ids) {
      if (tutorialSuppressed(ctx)) return;
      const fresh = ids.filter((id) => !kwSeenMem.has(id));
      if (!fresh.length) return;
      for (const id of fresh) kwSeenMem.add(id);
      const p = kwSeenPatch(settings(), fresh);
      if (p) { try { ctx.state.patchSettings(p); } catch { /* 저장 실패해도 진행 */ } }
    },
    kwSeen: (id) => isKwSeen(settings(), id),
    nextBattle(resolve = null) { return api.enabled() ? (v2() ? queue2 : queue).next(resolve) : null; },
    /** 개념을 "봄" 으로 기록(저장 실패해도 진행). */
    mark(id) { try { ctx.state.patchSettings(seenPatch(settings(), id)); } catch { /* 저장 실패해도 진행 */ } },
    seen: (id) => isSeen(settings(), id),
    /** 디버그: 현재 씬에 임의 카드를 강제로 띄운다(본 기록은 건드리지 않음). */
    force(id, at = null, instId = null, info = null) { return api.host && CONCEPT_BY_ID[id] ? !!api.host.show(id, at, instId, info) : false; },
    /** 용어 사전 목록: 본 개념은 이름·본문, 못 본 것은 ???. */
    glossary() {
      return CONCEPTS.map((c) => {
        const seen = api.seen(c.id);
        return { id: c.id, group: c.group, seen, name: c.name, title: seen ? titleOf(c) : `${c.name} — 아직 만나지 못했어요`, body: seen ? bodyOf(c) : '아직 만나지 못한 개념이에요. 게임을 하다 보면 알려 줘요.' };
      });
    },
    queued: () => (v2() ? queue2 : queue).pending,
    clearQueue() { queue.clear(); queue2.clear(); },
  };
  return api;
}
