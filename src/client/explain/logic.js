// 해설 대기열·본 기록·한도(순수). 저장은 settings.tutorialSeen(개념 ID → true) 에 한다(settings 패치를 돌려주고 호출자가 patchSettings).
import { CONCEPT_BY_ID, MAX_PER_BATTLE, AUTO_IDS } from './concepts.js';

export const QUEUE_CAP = 8;
export const RATE_WINDOW_MS = 5 * 60 * 1000; // 최근 5분 안에
export const RATE_MAX = 5; // 5장을 넘겨 띄우지 않는다(JA-05: 초반에 몰리는 해설 카드 보류)

/** 이 설정에서 해설이 켜져 있나(설정 「상황 해설」, 기본 켜짐). */
export const explainOn = (settings) => !settings || settings.tutorialHints !== false;
export const isSeen = (settings, id) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[id] === true);
export const seenPatch = (settings, id) => ({ tutorialSeen: { ...((settings && settings.tutorialSeen) || {}), [id]: true } });
export const seenCount = (settings) => Object.keys((settings && settings.tutorialSeen) || {}).filter((k) => CONCEPT_BY_ID[k]).length;

/**
 * 해설 큐. getSettings() 는 매번 최신 settings 를 돌려준다.
 * offer(items) → 새로 큐에 들어간 개수. next() → 지금 띄울 항목({id, at}) 또는 null(한도·꺼짐·비어 있음).
 * 우선순위 prio(작을수록 먼저) → 들어온 순. 큐는 전투 단위다: startBattle·clear 로 비우고(이월 금지), 한 전투 최대 3장이며 상한을 넘는 건 버린다.
 * 버려진 개념은 seen 으로 기록되지 않으므로 다음에 같은 사건이 일어났을 때 다시 뜬다.
 */
export function createExplainQueue({ getSettings, max = MAX_PER_BATTLE, group = 'battle', now = null, rateMax = RATE_MAX, rateWindow = RATE_WINDOW_MS, autoOnly = false, byId = CONCEPT_BY_ID, autoIds = AUTO_IDS } = {}) {
  let queue = [];
  let recent = []; // 최근에 띄운 시각(전투를 넘어 유지)
  let shown = 0;
  let order = 0;
  const settings = () => (getSettings ? getSettings() : null);
  const known = (id) => byId[id] && (!group || byId[id].group !== 'run') && (!autoOnly || autoIds.includes(id));

  return {
    offer(items, ts = 0) {
      let n = 0;
      for (const it of items || []) {
        const id = typeof it === 'string' ? it : it.id;
        if (!known(id) || isSeen(settings(), id) || queue.some((q) => q.id === id)) continue;
        const o = typeof it === 'string' ? {} : it;
        queue.push({ id, at: o.at || null, ts, n: order++, ...(o.subject ? { subject: o.subject } : {}), ...(o.instId ? { instId: o.instId } : {}), ...(o.info ? { info: o.info } : {}) });
        n++;
      }
      queue.sort((a, b) => byId[a.id].prio - byId[b.id].prio || a.n - b.n);
      if (queue.length > QUEUE_CAP) queue.length = QUEUE_CAP;
      return n;
    },
    /** 새 전투 시작: 이월 금지 — 큐를 비우고 이번 전투에 보여 준 장수 초기화. */
    startBattle() { queue = []; shown = 0; },
    /** resolve(item) → 띄울 항목(바꿔도 됨) 또는 null(폐기: 장수·본 기록에 넣지 않고 다음 항목으로). */
    next(resolve = null) {
      if (!explainOn(settings())) return null;
      if (shown >= max) { queue = []; return null; }
      const t = now ? now() : null;
      if (t != null) {
        recent = recent.filter((x) => t - x < rateWindow);
        if (recent.length >= rateMax) return null; // 보류: 큐는 그대로 두고(전투 끝에 비워짐) 본 기록은 남기지 않아 다음에 다시 뜬다
      }
      while (queue.length) {
        let it = queue.shift();
        if (isSeen(settings(), it.id)) continue;
        if (resolve) { it = resolve(it); if (!it) continue; }
        shown++;
        if (t != null) recent.push(t);
        return { id: it.id, at: it.at, ts: it.ts, ...(it.subject ? { subject: it.subject } : {}), ...(it.instId ? { instId: it.instId } : {}), ...(it.info ? { info: it.info } : {}) };
      }
      return null;
    },
    clear() { queue = []; },
    get pending() { return queue.map((q) => q.id); },
    get shown() { return shown; },
  };
}
