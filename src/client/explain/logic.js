// 해설 대기열·본 기록·한도(순수). 저장은 settings.tutorialSeen(개념 ID → true) 에 한다(settings 패치를 돌려주고 호출자가 patchSettings).
import { CONCEPT_BY_ID, MAX_PER_BATTLE } from './concepts.js';

export const QUEUE_CAP = 8;

/** 이 설정에서 해설이 켜져 있나(설정 「상황 해설」, 기본 켜짐). */
export const explainOn = (settings) => !settings || settings.tutorialHints !== false;
export const isSeen = (settings, id) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[id] === true);
export const seenPatch = (settings, id) => ({ tutorialSeen: { ...((settings && settings.tutorialSeen) || {}), [id]: true } });
export const seenCount = (settings) => Object.keys((settings && settings.tutorialSeen) || {}).filter((k) => CONCEPT_BY_ID[k]).length;

/**
 * 해설 큐. getSettings() 는 매번 최신 settings 를 돌려준다.
 * offer(items) → 새로 큐에 들어간 개수. next() → 지금 띄울 항목({id, at}) 또는 null(한도·꺼짐·비어 있음).
 * 우선순위 prio(작을수록 먼저) → 들어온 순. 큐는 전투가 바뀌어도 유지된다(한 전투 최대 2장, 나머지는 다음 기회로).
 */
export function createExplainQueue({ getSettings, max = MAX_PER_BATTLE, group = 'battle' } = {}) {
  let queue = [];
  let shown = 0;
  let order = 0;
  const settings = () => (getSettings ? getSettings() : null);
  const known = (id) => CONCEPT_BY_ID[id] && (!group || CONCEPT_BY_ID[id].group !== 'run');

  return {
    offer(items) {
      let n = 0;
      for (const it of items || []) {
        const id = typeof it === 'string' ? it : it.id;
        if (!known(id) || isSeen(settings(), id) || queue.some((q) => q.id === id)) continue;
        queue.push({ id, at: typeof it === 'string' ? null : it.at || null, n: order++ });
        n++;
      }
      queue.sort((a, b) => CONCEPT_BY_ID[a.id].prio - CONCEPT_BY_ID[b.id].prio || a.n - b.n);
      if (queue.length > QUEUE_CAP) queue.length = QUEUE_CAP;
      return n;
    },
    /** 새 전투 시작: 이번 전투에 보여 준 장수 초기화. */
    startBattle() { shown = 0; },
    next() {
      if (!explainOn(settings()) || shown >= max) return null;
      while (queue.length) {
        const it = queue.shift();
        if (isSeen(settings(), it.id)) continue;
        shown++;
        return { id: it.id, at: it.at };
      }
      return null;
    },
    clear() { queue = []; },
    get pending() { return queue.map((q) => q.id); },
    get shown() { return shown; },
  };
}
