// UIQ4: 메타 화면 UI 크롬(버튼·탭 바탕). 설계서 §3.3·§9 — 보라·마젠타는 크롬 색에서 빼고 midnight/indigo 바탕 + mauve 선,
// 강조는 yellow_3 하나. 코드로 그리는 1px 픽셀 테두리(모서리 1px 절단)라 에셋 없이 trip32 인덱스만 쓴다.
import { PAL } from '../text.js';

// trip32 인덱스: 0 void · 1 midnight · 2 indigo · 3 deep_purple · 4 ultra_dark · 22 orange_1 · 24 orange_3 · 26 yellow_2 · 27 yellow_3 · 29 mauve_1 · 30 mauve_2
const LOOK = {
  normal: { fill: 2, hi: 3, edge: 29, hover: 30 },
  primary: { fill: 2, hi: 3, edge: 26, hover: 27 },
  danger: { fill: 2, hi: 3, edge: 22, hover: 24 },
};

/** 버튼 3상태 바탕. state: 'normal'|'hover'|'pressed'|'disabled'. pressed 는 바탕 램프 −1(midnight), hover 는 램프 +1(deep_purple)·선 한 단계 밝게. */
export function drawButtonChrome(g, x, y, w, h, { state = 'normal', variant = 'normal' } = {}) {
  const L = LOOK[variant] || LOOK.normal;
  const X = Math.round(x);
  const Y = Math.round(y);
  const dis = state === 'disabled';
  const fill = dis || state === 'pressed' ? 1 : state === 'hover' ? 3 : L.fill;
  const edge = dis ? 4 : state === 'hover' ? L.hover : L.edge;
  g.fillStyle = PAL[edge];
  g.fillRect(X + 1, Y, w - 2, 1);
  g.fillRect(X + 1, Y + h - 1, w - 2, 1);
  g.fillRect(X, Y + 1, 1, h - 2);
  g.fillRect(X + w - 1, Y + 1, 1, h - 2);
  g.fillStyle = PAL[fill];
  g.fillRect(X + 1, Y + 1, w - 2, h - 2);
  if (!dis && state !== 'pressed') {
    g.fillStyle = PAL[L.hi]; // 윗면 하이라이트 1px(안쪽)
    g.fillRect(X + 2, Y + 1, w - 4, 1);
    g.fillStyle = PAL[1]; // 아랫면 그늘 1px
    g.fillRect(X + 2, Y + h - 2, w - 4, 1);
  }
}

/** 탭 바탕: 활성 = indigo + yellow_3 윗선, 비활성 = midnight + mauve_1 선. */
export function drawTabChrome(g, x, y, w, h, { active = false, hover = false } = {}) {
  const X = Math.round(x);
  const Y = Math.round(y);
  g.fillStyle = PAL[hover && !active ? 30 : 29];
  g.fillRect(X + 1, Y, w - 2, 1);
  g.fillRect(X, Y + 1, 1, h - 1);
  g.fillRect(X + w - 1, Y + 1, 1, h - 1);
  g.fillStyle = PAL[active ? 2 : hover ? 3 : 1];
  g.fillRect(X + 1, Y + 1, w - 2, h - 1);
  if (active) { g.fillStyle = PAL[27]; g.fillRect(X + 2, Y, w - 4, 2); }
}

/** 버튼 글자 색: 기본 white → 호버·눌림 yellow_3(링 없음), 주 버튼 yellow_4, 위험 orange_3, 비활성 mauve_1. */
export function buttonLabelColor(C, { state = 'normal', variant = 'normal' } = {}) {
  if (state === 'disabled') return C.mauve_1;
  if (state === 'hover' || state === 'pressed') return variant === 'danger' ? C.orange_4 : C.yellow_3;
  return variant === 'primary' ? C.yellow_4 : variant === 'danger' ? C.orange_3 : C.white;
}

/** 스위치(24×12): 체크박스 대신. 켜짐 = yellow 바탕 + 오른쪽 손잡이, 꺼짐 = midnight 바탕 + 왼쪽 손잡이(모양으로도 구분). */
export function drawSwitchChrome(g, x, y, { on = false, hover = false, disabled = false } = {}) {
  const X = Math.round(x);
  const Y = Math.round(y);
  const edge = disabled ? 4 : on ? 27 : hover ? 30 : 29;
  g.fillStyle = PAL[edge];
  g.fillRect(X + 1, Y, 22, 1);
  g.fillRect(X + 1, Y + 11, 22, 1);
  g.fillRect(X, Y + 1, 1, 10);
  g.fillRect(X + 23, Y + 1, 1, 10);
  g.fillStyle = PAL[disabled ? 1 : on ? 26 : 1];
  g.fillRect(X + 1, Y + 1, 22, 10);
  const kx = on ? X + 14 : X + 2;
  g.fillStyle = PAL[disabled ? 29 : on ? 28 : hover ? 31 : 30];
  g.fillRect(kx, Y + 2, 8, 8);
  g.fillStyle = PAL[disabled ? 4 : on ? 27 : 29]; // 손잡이 안쪽 홈 2px
  g.fillRect(kx + 3, Y + 4, 2, 4);
}
