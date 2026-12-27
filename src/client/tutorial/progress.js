// 튜토리얼 진행 기록(순수): settings.tutorialDone / tutorialHints / tutorialSeen 해석. 세이브 스키마는 shared/save.js.
export const COACH_KEYS = Object.freeze(['map', 'reward', 'shop', 'rest', 'event', 'pouch', 'coinDetail', 'codex']);

/** 튜토리얼 전투를 아직 안 했나(첫 접속 모달 조건). */
export const needsTutorial = (settings) => !(settings && settings.tutorialDone === true);
/** 런 화면 안내가 켜져 있나("모든 안내 끄기" = tutorialHints:false). 없으면 켜짐. */
export const hintsOn = (settings) => !settings || settings.tutorialHints !== false;
export const coachSeen = (settings, key) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[key] === true);
/** 이 화면에 처음 들어왔고 안내가 켜져 있으면 코치마크를 보여 준다. */
export const shouldCoach = (settings, key) => COACH_KEYS.includes(key) && hintsOn(settings) && !coachSeen(settings, key);
/** key 를 "봄" 으로 기록하는 settings 패치. */
export const seenPatch = (settings, key) => ({ tutorialSeen: { ...((settings && settings.tutorialSeen) || {}), [key]: true } });
/** 안내 다시 보기: 본 기록을 비우고 켠다(튜토리얼 전투 기록은 건드리지 않는다). */
export const resetCoachPatch = () => ({ tutorialSeen: {}, tutorialHints: true });

/**
 * QA 전용: ?debug=1 로 연 페이지는 첫 접속 모달·런 화면 코치마크를 띄우지 않는다(기존 스모크 봇이 막히지 않게).
 * 튜토리얼 검수(tools/smoke_k6.py)는 페이지 시작 전에 window.__tfTutorial = true 를 심어 실제 흐름을 본다.
 */
export const tutorialSuppressed = (ctx) => !!(ctx && ctx.debug && typeof window !== 'undefined' && window.__tfTutorial !== true);
