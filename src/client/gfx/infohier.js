// 정보 위계(FX26, 순수). 한 화면에 동시에 보이는 정보를 4단계로 나누고 규칙을 코드로 강제한다.
//   P0 조작·결정에 직접 필요(손패·판·열기·정산 버튼·적 의도·체력)   P1 결과 확인(토스 결과·피해 숫자·상태 변화)
//   P2 학습·맥락(해설 카드·원인 말풍선·튜토리얼 코치·툴팁·키워드 패널·한 줄 힌트)   P3 장식·플레이버
// 규칙: ① P2/P3 는 P0/P1 을 가리지 않는다(zlayers 와 일치) ② 동시에 떠 있는 P2 는 1개 — 우선순위 튜토리얼 > 해설 카드 > 원인 말풍선 > 툴팁 > 한 줄 힌트(손으로 연 툴팁이 자동 힌트보다 먼저)
//       ③ 하단 안내 줄은 직전 사건 1줄 ④ 연출 중(tier ≥ 3)에는 P2 보류.
import { Z } from './zlayers.js';

export const P = Object.freeze({ P0: 0, P1: 1, P2: 2, P3: 3 });

/** P2 종류와 우선순위(작을수록 먼저). 같은 종류만 한 번에 하나 — 나머지는 대기. */
export const P2_ORDER = Object.freeze(['tutorial', 'explain', 'stage', 'cause', 'tooltip', 'hint']); // stage = 배너·타이틀 카드·대사(UIQ3: 동시에 1개, 해설 카드 다음)
/** layerLog 의 id → P2 종류(layer_audit 가 "동시 P2 > 1" 을 셀 때 쓴다). */
export const P2_LOG_IDS = Object.freeze({ tutorial: 'tutorial', explain: 'explain', stage: 'stageCard', tooltip: 'tooltip', cause: 'causeBubble', hint: 'hintLine' });
const P2_ID_SET = new Set(Object.values(P2_LOG_IDS));
export const isP2LogId = (id) => P2_ID_SET.has(id);

/** 연출 보류(hold)에도 계속 보이는 종류 — 학습 흐름 자체인 튜토리얼·해설 카드(카드는 연출이 끝난 뒤에만 뜬다). */
const MODAL_KINDS = Object.freeze(['tutorial', 'explain']);

/** 계층 → 정보 단계. */
export function tierOfLayer(layer) {
  if (layer === Z.WORLD || layer === Z.HUD || layer === Z.TRAY) return P.P0;
  if (layer === Z.BANNER) return P.P1;
  if (layer === Z.HINT_LINE) return P.P1; // 안내 줄 중 P2(원인·힌트)는 id 로 따로 센다
  return P.P2;
}

/**
 * P2 중재자. 프레임마다 want(kind, true/false) 로 "띄우고 싶음" 을 알리면 winner() 가 지금 보일 하나를 돌려준다.
 * 보류(대기)는 want 가 계속 true 인 동안 유지 — 승자가 사라지면 다음 차례가 올라온다(잃지 않는다).
 * hold(on): 연출 중(tier ≥ 3) — 승자 없음.
 */
export function createP2Arbiter() {
  const wants = new Set();
  let held = false;
  return {
    want(kind, on = true) { if (!P2_ORDER.includes(kind)) throw new Error(`알 수 없는 P2 종류 ${kind}`); if (on) wants.add(kind); else wants.delete(kind); },
    hold(on) { held = !!on; },
    winner() { return P2_ORDER.find((k) => wants.has(k) && (!held || MODAL_KINDS.includes(k))) || null; },
    /** kind 가 지금 그려져도 되나(승자이거나, 아무도 원하지 않을 때 자신이 원하면). */
    allowed(kind) { return this.winner() === kind; },
    waiting() { const w = this.winner(); return P2_ORDER.filter((k) => wants.has(k) && k !== w); },
    clear() { wants.clear(); held = false; },
  };
}

/** 연출 tier(0~4) 가 P2 를 보류시키나. */
export const holdsP2 = (tier) => tier >= 3;

/** 하단 안내 줄 후보 {text, color, prio}(작을수록 중요) 중 직전·최우선 1줄만. 같은 prio 면 뒤에 들어온(최근) 것. 없으면 null. */
export function pickHintRow(rows) {
  let best = null;
  for (const r of rows || []) if (!best || r.prio <= best.prio) best = r;
  return best;
}

/** layerLog 항목들에서 "그려진 P2" 종류 목록(rect 가 있는 것만). */
export function visibleP2(log) {
  return (log || []).filter((x) => isP2LogId(x.id) && x.rect).map((x) => x.id);
}
