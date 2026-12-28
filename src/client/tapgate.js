// 코인 카드 탭 규칙(FX41, 순수): 터치·펜은 한 번 탭 = 기본 툴팁 고정, 더블탭 = 선택/실행, 길게 누르기 = 상세 툴팁. 마우스는 클릭 = 선택.
// 시간은 호출부가 now(ms) 로 넘긴다(테스트에서 흐름을 고정하려고).
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_PX = 8; // 논리 px

/** 마우스가 아니면(터치·펜) 터치 규칙. pointerType 이 없으면(키보드 합성 등) 마우스로 본다. */
export const isTouchLike = (pointerType) => !!pointerType && pointerType !== 'mouse';

/** 더블탭 판정기. tap() 이 true 면 방금 탭이 "직전 탭과 같은 대상·≤350ms·이동 ≤8px" 인 두 번째 탭. */
export function createDoubleTap({ ms = DOUBLE_TAP_MS, px = DOUBLE_TAP_PX } = {}) {
  let last = null;
  return {
    tap(key, x, y, now) {
      const dbl = !!(last && key !== null && key !== undefined && last.key === key && now - last.at <= ms && Math.hypot(x - last.x, y - last.y) <= px);
      last = dbl ? null : { key, x, y, at: now }; // 세 번째 탭이 또 더블이 되지 않게 소모
      return dbl;
    },
    reset() { last = null; },
  };
}

/**
 * 한 화면의 "고르는 카드" 탭 처리. key = 카드 식별자(문자열), 카드 밖이면 null.
 *  tap(...) → 'select'(선택·실행) | 'preview'(기본 툴팁 고정) | 'close'(상세 닫음) | 'away'(빈 곳 — 고정 해제) | 'none'
 *  longpress(key) → 상세 툴팁 고정.
 *  pin() → { key, level:'basic'|'detail' } | null — 터치에서 지금 고정된 툴팁.
 */
export function createCardTap(opts) {
  const dt = createDoubleTap(opts);
  let pin = null;
  return {
    tap(key, x, y, pointerType, now = Date.now()) {
      if (!isTouchLike(pointerType)) { pin = null; return key === null || key === undefined ? 'away' : 'select'; }
      if (key === null || key === undefined) { pin = null; dt.reset(); return 'away'; }
      if (pin && pin.level === 'detail' && pin.key === key) { pin = null; dt.tap(key, x, y, now); return 'close'; }
      if (dt.tap(key, x, y, now)) { pin = null; return 'select'; }
      pin = { key, level: 'basic' };
      return 'preview';
    },
    longpress(key) { pin = key === null || key === undefined ? null : { key, level: 'detail' }; dt.reset(); },
    pin: () => pin,
    clear() { pin = null; dt.reset(); },
  };
}
