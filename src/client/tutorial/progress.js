// 튜토리얼·해설 진행 기록(순수): settings.tutorialDone / tutorialHints / tutorialSeen 해석. 세이브 스키마는 shared/save.js.
// tutorialSeen 키 = 해설 개념 ID(explain/concepts.js) — 화면 해설 5개는 옛 코치마크 키(map·reward·shop·rest·event)를 그대로 쓴다.
import { RUN_KEYS } from '../explain/concepts.js';

export const COACH_KEYS = RUN_KEYS;

/** 튜토리얼 전투를 아직 안 했나(첫 접속 모달 조건). */
export const needsTutorial = (settings) => !(settings && settings.tutorialDone === true);
/** 옛(v1) 튜토리얼을 끝낸 사용자에게 첫 v2 전투 직전 「새 규칙 튜토리얼 볼래요?」를 한 번 물을 때. */
export const needsV2Prompt = (settings) => !!settings && settings.tutorialDone === true && settings.tutorialV2Seen !== true;
/** 상황 해설이 켜져 있나(설정 「상황 해설」). 없으면 켜짐. */
export const hintsOn = (settings) => !settings || settings.tutorialHints !== false;
export const coachSeen = (settings, key) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[key] === true);
/** FX26: 첫 방문 자동 카드를 띄우는 화면은 규칙이 자명하지 않은 곳뿐(이벤트의 잠긴 선택지). 지도·보상·상점·휴식은 안내 0 — 수동 해설(용어 사전·디버그 force)로만. */
export const AUTO_COACH_KEYS = Object.freeze([]); // TXT1c: 이벤트 코치 카드까지 삭제(결정 ⑨) — 첫 방문 자동 카드 0
/** 이 화면에 처음 들어왔고 해설이 켜져 있으면 카드를 보여 준다. */
export const shouldCoach = (settings, key) => COACH_KEYS.includes(key) && hintsOn(settings) && !coachSeen(settings, key);
/** key 를 "봄" 으로 기록하는 settings 패치. */
export const seenPatch = (settings, key) => ({ tutorialSeen: { ...((settings && settings.tutorialSeen) || {}), [key]: true } });
/** 해설 다시 보기: 본 기록을 비우고 켠다(튜토리얼 전투 기록은 건드리지 않는다). */
export const resetCoachPatch = () => ({ tutorialSeen: {}, tutorialHints: true });

/**
 * QA 전용: ?debug=1 로 연 페이지는 첫 접속 모달·해설 카드를 띄우지 않는다(기존 스모크 봇이 막히지 않게).
 * 튜토리얼·해설 검수(tools/smoke_k6.py·smoke_k7.py)는 페이지 시작 전에 window.__tfTutorial = true 를 심어 실제 흐름을 본다.
 */
export const tutorialSuppressed = (ctx) => !!(ctx && ctx.debug && typeof window !== 'undefined' && window.__tfTutorial !== true);
