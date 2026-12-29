// 점진적 공개 스케줄(순수): data/v2/concepts_schedule.json 을 읽어 "이 상황에서 이 개념 힌트를 지금 띄워도 되나"를 답한다.
// 본 기록은 settings.tutorialSeen 의 비트마스크 키 하나(1회성). 키워드 패널·해설 카드·튜토리얼은 이 모듈을 거쳐 한 번만 말한다.
export const STAGES = Object.freeze(['core', 'occurrence', 'demand']);

// 본 기록: settings.tutorialSeen 은 키 64개 한도라 개념마다 키를 쓰면 모자란다 → 비트마스크 키 하나('hn' + 16진수)에 모은다.
// HINT_BITS 는 추가만 한다(순서 = 비트 자리). 스케줄 개념 41개 + 진행 표지 2개(첫·둘째 전투를 마쳤나).
export const HINT_BITS = Object.freeze([
  'coin', 'face', 'jackpot', 'toss', 'table', 'heat', 'mult', 'bust', 'cashout', 'draw', 'hp', 'block', 'damage', 'strength', 'weak', 'vulnerable', 'melt', 'spikes',
  'blessed', 'jinx', 'ember', 'flip', 'clone', 'streak', 'oneshot', 'cool', 'intent_attack', 'intent_defend', 'intent_buff', 'intent_hinder', 'intent_summon',
  'shard', 'relic', 'item', 'elite', 'boss', 'ui_bust_badge', 'ui_symbol_guide', 'ui_streak_label', 'ui_next_goal', 'firstBattle', 'secondBattle',
  'ui_tip_detail', 'ui_double_tap', // FX41: 상세 툴팁(Shift·길게 누르기)·더블탭 선택 안내(한 번만)
  'consume', // FX32: 키워드 소진(맨 끝에 추가 — 기존 비트 자리는 그대로)
  'warmup', // DIFF1: 키워드 달아오름(맨 끝에 추가)
  'bad_vibe', // FX68: 키워드 배드 바이브(맨 끝에 추가 — 비트 47/48)
]);
const MASK_KEY = /^hn[0-9a-f]{1,12}$/;
const seenObj = (settings) => (settings && settings.tutorialSeen) || {};
const maskKeyOf = (seen) => Object.keys(seen).find((k) => MASK_KEY.test(k)) || null;
const maskOf = (settings) => { const k = maskKeyOf(seenObj(settings)); return k ? BigInt(`0x${k.slice(2)}`) : 0n; };
export const hintSeen = (settings, id) => { const i = HINT_BITS.indexOf(id); return i >= 0 && ((maskOf(settings) >> BigInt(i)) & 1n) === 1n; };
export function hintSeenPatch(settings, id) {
  const i = HINT_BITS.indexOf(id);
  const seen = { ...seenObj(settings) };
  if (i < 0) return { tutorialSeen: seen };
  const old = maskKeyOf(seen);
  const m = maskOf(settings) | (1n << BigInt(i));
  if (old) delete seen[old];
  seen[`hn${m.toString(16)}`] = true;
  return { tutorialSeen: seen };
}

/** 스케줄 문서 검증: 모든 키워드 id 가 정확히 한 번, 알 수 없는 stage 없음, maxShows 정수. 오류 문자열 배열. */
export function validateSchedule(doc, keywordIds = []) {
  const errs = [];
  const list = (doc && doc.concepts) || [];
  const seen = new Set();
  for (const c of list) {
    if (seen.has(c.id)) errs.push(`중복 ${c.id}`);
    seen.add(c.id);
    if (!STAGES.includes(c.stage)) errs.push(`${c.id}: stage ${c.stage}`);
    if (!Number.isInteger(c.maxShows) || c.maxShows < 0) errs.push(`${c.id}: maxShows`);
    if (!c.trigger) errs.push(`${c.id}: trigger 없음`);
    if (!Array.isArray(c.manual) || !c.manual.length) errs.push(`${c.id}: 수동 열람 위치 없음`);
    if (c.stage === 'core' && c.maxShows !== 0) errs.push(`${c.id}: core 는 자동 노출 0`);
  }
  for (const id of keywordIds) if (!seen.has(id)) errs.push(`스케줄에 없음 ${id}`);
  return errs;
}

export function createSchedule(doc) {
  const by = new Map(((doc && doc.concepts) || []).map((c) => [c.id, c]));
  const fb = (doc && doc.firstBattle) || { show: [], hide: [] };
  return {
    get: (id) => by.get(id) || null,
    ids: () => [...by.keys()],
    /** 첫 전투(전투 순번 0)에서 숨길 UI 요소인가. */
    hiddenInFirstBattle: (uiId, battleIndex) => battleIndex === 0 && fb.hide.includes(uiId),
    /** 해당 사건(trigger)이 일어났을 때 한 줄 힌트를 띄울 개념 id 들(아직 안 본 것만, maxShows>0 인 것만). */
    due(trigger, settings, mem = new Set()) {
      const out = [];
      for (const c of by.values()) {
        if (c.maxShows <= 0 || c.stage === 'core') continue;
        if (c.trigger !== trigger || hintSeen(settings, c.id) || mem.has(c.id)) continue;
        out.push(c.id);
      }
      return out;
    },
    /** 수동 열람 위치. */
    manualOf: (id) => (by.get(id) ? by.get(id).manual : []),
  };
}

/** v2 전투 이벤트 → 사건(trigger) 이름들(순수, 중복 없음 · 발생 순). 첫 전투 판정과 무관. */
export function triggersFromEvents(events) {
  const out = [];
  const add = (t) => { if (!out.includes(t)) out.push(t); };
  for (const e of events || []) {
    switch (e.t) {
      case 'jackpot': add('jackpot'); break;
      case 'streak': if ((e.streakAt || 0) >= 2) add('streak'); break;
      case 'flip': add('flip'); break;
      case 'clone': add('clone'); break;
      case 'drawStop': if (e.reason === 'empty') add('drawEmpty'); break;
      case 'status': if (e.status && e.delta > 0 && e.value > 0) add(`status:${e.status}`); break;
      case 'heat': if (e.cause === 'op' && e.delta < 0) add('cool'); else if (e.cause === 'face' && e.delta > 0 && e.value >= 3) add('multHigh'); break;
      case 'intent': if (e.view && !e.view.hidden && e.instId !== 'player' && /^(defend|buff|hinder|summon)$/.test(e.view.icon)) add(`intent:${e.view.icon}`); break;
      case 'gold': if (e.delta > 0) add('shardGain'); break;
      case 'itemGained': add('itemGain'); break;
      default: break;
    }
  }
  return out;
}
