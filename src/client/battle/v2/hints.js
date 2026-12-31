// 한 줄 힌트 큐(FX26 · 점진적 공개). 처음 일어난 사건의 개념을 하단 안내 줄에 딱 한 번, 한 줄로 알린다(키워드 사전의 이름·요약 재사용).
// 스케줄(data/v2/concepts_schedule.json)이 "무엇을 언제" 를 정한다 — 여기는 큐·수명·기록만(순수 → 단위 테스트).
import { createSchedule, triggersFromEvents, hintSeen, hintSeenPatch } from '../../explain/schedule.js';
import { kwIndex } from '../../keywords/index.js';
import { setKeywordGate } from '../../keywords/draw.js';
import { tutorialSuppressed } from '../../tutorial/progress.js';

export const HINT_LIFE = 150; // 화면에 실제로 그려진 틱 수(≈2.5초)
export const QUEUE_CAP = 2;
/** 한 힌트가 같이 "봄" 으로 기록하는 UI 개념. */
export const LINKED = Object.freeze({ streak: ['ui_streak_label'] });

export const hintLine = (kw) => `「${kw.name}」 ${kw.short}`;

/**
 * schedule = createSchedule(doc), getSettings() = 지금 settings, kwOf(id) = 키워드 사전 항목, onSeen(ids) = 처음 그려진 순간 기록(저장·사전 밝힘).
 * offer(events) → 큐에 들어간 개수. head() → 지금 보일 {id,text}. shown() = "이번 프레임에 head 를 그렸다" 신호(수명을 센다).
 */
export function createHintQueue({ schedule, getSettings, kwOf, onSeen, enabled = () => true, cap = QUEUE_CAP, life = HINT_LIFE }) {
  const mem = new Set();
  let q = [];
  let age = 0;
  return {
    offer(events) {
      if (!enabled()) return 0;
      let n = 0;
      for (const trig of triggersFromEvents(events)) {
        for (const id of schedule.due(trig, getSettings(), mem)) {
          if (q.length >= cap) return n;
          const kw = kwOf(id);
          if (!kw || !kw.short) continue;
          q.push({ id, text: hintLine(kw) });
          mem.add(id);
          n++;
        }
      }
      return n;
    },
    head: () => q[0] || null,
    size: () => q.length,
    shown() {
      if (!q.length) return null;
      if (age === 0) onSeen([q[0].id, ...(LINKED[q[0].id] || [])]);
      if (++age < life) return null;
      age = 0;
      return q.shift();
    },
    clear() { q = []; age = 0; },
  };
}

/**
 * 전투를 열 때 이미 플레이어에게 붙어 있는 상태(시작 유물·종족 효과의 축복 등)를 status 사건으로 바꾼다(순수).
 * 시작 사건은 런 화면에서 만들어져 전투 장면에 전달되지 않으므로, 첫 턴 힌트(예: 글림의 전투 시작 축복 → 「축복」)는 이 사건으로 올린다(CHAR2).
 */
export function startEventsOf(battle) {
  const st = battle && battle.player && battle.player.statuses;
  if (!st) return [];
  return Object.entries(st).filter(([, v]) => v > 0).map(([status, v]) => ({ t: 'status', target: 'player', status, delta: v, value: v }));
}

/** 여러 id 를 한 번에 "봄" 으로 기록하는 settings 패치(저장은 호출자가 patchSettings 로). */
export function seenPatchAll(settings, ids) {
  let cur = settings;
  let patch = null;
  for (const id of ids) { patch = hintSeenPatch(cur, id); cur = { ...(cur || {}), ...patch }; }
  return patch;
}

/** 이 프로필의 전투 순번(1 = 첫 전투, 2 = 둘째, 3 = 이후). 전투를 마칠 때 기록한다(markBattleDone). */
export const battleNoOf = (settings) => (!hintSeen(settings, 'firstBattle') ? 1 : !hintSeen(settings, 'secondBattle') ? 2 : 3);

/** 전투를 열 때: 전투 순번·한 줄 힌트 큐를 만들고, 첫 전투에는 핵심 개념만 설명 패널에 나오게 키워드 게이트를 건다. 튜토리얼 전투는 자기 안내만 쓴다(순번 3, 큐 없음). */
export function setupProgressive(ctx, isTutorial) {
  setKeywordGate(null);
  if (isTutorial) return { battleNo: 3, hintQ: null };
  const st = () => ctx.state.settings;
  const battleNo = battleNoOf(st());
  const schedule = createSchedule(ctx.raw2 && ctx.raw2.concepts_schedule);
  if (battleNo === 1) setKeywordGate((id) => { const c = schedule.get(id); return !c || c.stage === 'core' || hintSeen(st(), id); });
  const hintQ = createHintQueue({
    schedule, getSettings: st, kwOf: (id) => kwIndex().get(id),
    enabled: () => !tutorialSuppressed(ctx) && ctx.explain.enabled(),
    onSeen: (ids) => { try { ctx.state.patchSettings(seenPatchAll(st(), ids)); ctx.explain.noteKeywords(ids); } catch { /* 저장 실패해도 진행 */ } },
  });
  return { battleNo, hintQ };
}
export const clearProgressive = () => setKeywordGate(null);

/** 전투를 마치고 나갈 때: 첫·둘째 전투를 끝냈다고 기록한다(이후 안내 줄·핵심 UI 제한이 풀린다). */
export function markBattleDone(ctx, battleNo) {
  if (battleNo > 2) return;
  try { ctx.state.patchSettings(seenPatchAll(ctx.state.settings, [battleNo === 1 ? 'firstBattle' : 'secondBattle'])); } catch { /* 저장 실패해도 진행 */ }
}
