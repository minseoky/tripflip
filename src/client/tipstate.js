// 툴팁 단계 입력 상태(FX41, 순수): Shift 가 눌려 있나, 이번 프레임에 그리는 코인 툴팁이 어떤 단계인가.
// 입력(input.js)이 shift 를 갱신하고, 위젯(gfx/widgets.js)이 영역 툴팁을 그리기 직전에 단계를 정해 준다.
// drawCoinTip 은 opts.level 이 없으면 여기서 단계를 읽는다 — 화면마다 단계를 따로 넘기지 않아도 같은 두 단계를 쓴다.
export const tipState = { shift: false, forced: null };

export function setShift(on) { tipState.shift = !!on; }

/** 'basic' | 'detail'. 위젯이 정한 단계(forced)가 있으면 그것, 없으면 Shift 여부. */
export function currentTipLevel() { return tipState.forced || (tipState.shift ? 'detail' : 'basic'); }

/** fn 을 단계 level 로 실행한다(위젯이 영역 툴팁 콘텐츠를 그릴 때). */
export function withTipLevel(level, fn) {
  const prev = tipState.forced;
  tipState.forced = level;
  try { return fn(); } finally { tipState.forced = prev; }
}
