// 손패 코인 위험 배지(FX26): "이 코인을 던지면 터질 확률 N%". 값은 엔진 드라이런 tossOdds 의 bustTotal 그대로(던지기 직전 막대와 같은 숫자).
// 손패 안에서의 상대 순위로 안전(시안·●)·보통(중립·■)·위험(마젠타·▲)을 나눈다 — 색만으로 구분하지 않게 모양을 같이 쓴다.
import { drawText, measureText, PAL, C } from '../../text.js';

export const BADGE_KINDS = Object.freeze(['safe', 'mid', 'risk']);
export const BADGE_LABEL = Object.freeze({ safe: '가장 안전', mid: '보통', risk: '가장 위험' });

/** tossOdds 결과 → 배지 모델(없으면 null). byFace = 면마다 그 면이 나왔을 때 터질 확률. */
export function badgeModel(od) {
  if (!od) return null;
  const by = od.bustByFace || {};
  return { pct: od.bustTotal, approx: !!od.uncertain, byFace: { H: by.H ?? null, T: by.T ?? null, J: by.J ?? null } };
}

/** 손패 전체 → inst → { pct, approx, byFace, kind }. oddsOf(inst) 가 null 인 코인(못 던짐)은 넣지 않는다. 전부 같은 값이면 모두 보통. */
export function handBadges(insts, oddsOf) {
  const out = new Map();
  for (const inst of insts) { const m = badgeModel(oddsOf(inst)); if (m) out.set(inst, { ...m, kind: 'mid' }); }
  const pcts = [...out.values()].map((b) => b.pct);
  if (pcts.length < 2) return out;
  const lo = Math.min(...pcts);
  const hi = Math.max(...pcts);
  if (lo === hi) return out;
  for (const b of out.values()) b.kind = b.pct === lo ? 'safe' : b.pct === hi ? 'risk' : 'mid';
  return out;
}

/** 호버 분해 한 줄: "앞면이면 20% · 뒷면이면 0%"(잭팟은 터지지 않아 생략). */
export function breakdownText(b) {
  if (!b) return '';
  const p = [];
  if (b.byFace.H != null) p.push(`앞면이면 ${b.byFace.H}%`);
  if (b.byFace.T != null) p.push(`뒷면이면 ${b.byFace.T}%`);
  return p.join(' · ');
}

/** 일반 툴팁·손패 배지 공통 용어(FX29a): "이번 토스 터짐 12%". 게이지 쪽의 "이 열기에서 터지는 확률"과 구분한다. */
export const tossBustText = (b) => `이번 토스 터짐 ${b.approx ? '약 ' : ''}${b.pct}%`;

/** 툴팁 한 줄: "이 코인을 던지면 터질 확률 12%". */
export const badgeSentence = (b) => `이번 토스 터짐 ${b.approx ? '약 ' : ''}${b.pct}%`;

const KIND_COL = { safe: () => C.cyan_3, mid: () => C.mauve_2, risk: () => C.magenta_3 };
const KIND_PAL = { safe: 13, mid: 29, risk: 9 };

/** 배지 모양(5×5): 안전 ● · 보통 ■ · 위험 ▲. */
export function drawBadgeShape(g, kind, x, y) {
  g.fillStyle = PAL[0];
  g.fillRect(x - 1, y - 1, 7, 7);
  g.fillStyle = PAL[KIND_PAL[kind]];
  if (kind === 'safe') { g.fillRect(x + 1, y, 3, 5); g.fillRect(x, y + 1, 5, 3); } else if (kind === 'risk') { g.fillRect(x + 2, y, 1, 1); g.fillRect(x + 1, y + 1, 3, 1); g.fillRect(x, y + 2, 5, 3); } else g.fillRect(x, y, 5, 5);
}

/** 배지 가로 폭(모양 + 숫자). strong 이면 md. */
export const badgeWidth = (b, strong = false) => 8 + measureText(`${b.pct}%`, strong ? 'md' : 'sm');

/** 코인 중심 cx 위쪽 y 에 그린다. 선택·가리킨 코인(strong)만 md 로 크게 + 완전 불투명, 나머지는 sm·알파 0.62(UIQ1). 반환 {x,y,w,h}(검수·히트용). */
export function drawBadge(g, b, cx, y, { dim = false, strong = false } = {}) {
  const w = badgeWidth(b, strong);
  const x = Math.round(cx - w / 2);
  g.globalAlpha = dim ? 0.4 : strong ? 1 : 0.62;
  drawBadgeShape(g, b.kind, x, y + 1 + (strong ? 1 : 0));
  drawText(g, `${b.pct}%`, x + 8, strong ? y - 1 : y, { font: strong ? 'md' : 'sm', color: strong || b.kind !== 'mid' ? KIND_COL[b.kind]() : C.white, outline: PAL[0] });
  g.globalAlpha = 1;
  return { x: x - 1, y: y - 1, w: w + 2, h: strong ? 13 : 10 };
}
