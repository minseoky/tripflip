// FX57: 상점 하단 설명창이 보여 줄 칸을 정한다(순수). 가리키는 칸(코인·유물·소모품 모두)이 있으면 그 칸, 없으면 선택한 칸.
// 호버를 떼도 HOLD 프레임은 직전 칸을 유지해 칸 사이를 건널 때 깜빡이지 않는다. 선택은 바꾸지 않는다.
export const HOLD = 6; // 60fps 기준 약 100ms

export function createPanelFocus() {
  let shown = null;
  let lastSeen = -999;
  return {
    /** 매 프레임: hoverKey(없으면 null)와 프레임 번호 t. */
    update(hoverKey, t) {
      if (hoverKey) { shown = hoverKey; lastSeen = t; } else if (t - lastSeen > HOLD) shown = null;
    },
    /** 패널이 그릴 칸 키. */
    key(sel) { return shown || sel; },
    /** 호버가 패널을 잡고 있나. */
    hovering() { return !!shown; },
  };
}
