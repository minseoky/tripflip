// 툴팁 단계·억제 정책(FX29a, 순수): 일반(짧게) ↔ 상세(길게 호버·Shift·롱프레스), 토스/정산 직후 포인터가 움직이기 전까지 억제,
// 던지기·정산 버튼 툴팁은 첫 3번만 자동으로 뜬다(그 뒤엔 길게 호버할 때만). 시간은 observe(key, dtMs) 로만 흐른다.
export const DETAIL_MS = 900; // 같은 대상에 이만큼 머물면 상세
export const MOVE_PX = 8; // 억제 해제에 필요한 포인터 이동량(논리 px)
export const BUTTON_FREE = 3; // 버튼 툴팁이 자동으로 뜨는 횟수
export const BUTTON_KINDS = Object.freeze(['throw', 'cashout']);

/** shown = 버튼 툴팁을 몇 번 보였나(종류 → 횟수). 전투를 넘어 유지하려면 호출부가 같은 객체를 넘긴다. */
export function createTipPolicy({ detailMs = DETAIL_MS, movePx = MOVE_PX, free = BUTTON_FREE, shown = Object.create(null) } = {}) {
  let supp = null; // { x, y } 억제를 건 시점의 포인터 위치
  let key = null;
  let held = 0;
  let ep = null; // 버튼 호버 한 번: { key, ok }
  const api = {
    /** 토스·정산 직후: 포인터가 (x,y) 에서 ≥ movePx 움직이기 전까지 이전 호버 대상의 툴팁을 막는다. */
    suppress(x, y) { supp = { x, y }; ep = null; },
    /** 포인터 이동. 억제 중이면 이동량을 보고 해제. */
    move(x, y) { if (supp && Math.hypot(x - supp.x, y - supp.y) >= movePx) supp = null; },
    suppressed() { return !!supp; },
    /** 매 프레임: 지금 호버 대상(key)에 머문 시간을 센다. */
    observe(k, dtMs) {
      if (k !== key) { key = k; held = 0; ep = null; } else held += dtMs;
    },
    heldMs() { return held; },
    /** 'normal' | 'detail'. shift / touchLong(롱프레스 유지) 이면 바로 상세. */
    level({ shift = false, touchLong = false } = {}) { return shift || touchLong || held >= detailMs ? 'detail' : 'normal'; },
    /** 던지기·정산 같은 버튼 툴팁을 지금 보여도 되나. 첫 `free` 번은 자동, 그 뒤엔 detailMs 이상 머물 때만. */
    buttonAllowed(kind) {
      if (!BUTTON_KINDS.includes(kind)) return true;
      if (!ep || ep.key !== kind) ep = { key: kind, ok: false, counted: false };
      if (ep.ok) return true;
      if (!ep.counted && (shown[kind] || 0) < free) { shown[kind] = (shown[kind] || 0) + 1; ep.counted = true; ep.ok = true; return true; }
      ep.counted = true;
      if (held >= detailMs) { ep.ok = true; return true; }
      return false;
    },
    shownCount: (kind) => shown[kind] || 0,
    reset() { supp = null; key = null; held = 0; ep = null; },
  };
  return api;
}

// ───────── 일반 툴팁 배치(FX29a) ─────────
// 일반 툴팁은 플레이어 체력·적 이름/의도/체력·판·다른 손패 코인·정산 줄·막대·조작 버튼(P0/P1)을 가리지 않는 자리에만 놓는다.
export const CORE_KINDS = Object.freeze(['hp', 'player', 'enemy', 'intent', 'gauge', 'settleLine', 'oddsBar', 'status', 'throw', 'cashout']);
const rectOf = (h) => ({ x: h.x, y: h.y, w: h.w, h: h.h });

/** 핵심 정보 영역 목록. hot = 이번 프레임 핫 영역, handRects = 손패 코인 사각형(호버 중인 것 제외), table = 판 패널. */
export function coreAvoidRects({ hot = [], handRects = [], table = null, extra = [] } = {}) {
  const out = [];
  for (const h of hot) if (CORE_KINDS.includes(h.kind) && h.w > 0 && h.h > 0) out.push(rectOf(h));
  for (const r of handRects) out.push(r);
  if (table) out.push(rectOf(table));
  for (const r of extra) if (r) out.push(r);
  return out;
}

/** 손패 코인(앵커)용 일반 툴팁 후보 자리(좌상단): 중앙 위쪽 빈 하늘 → 손 왼쪽 → 손 오른쪽. w = 패널 폭. */
export function coinTipSpots(anchor, w = 168) {
  const cx = anchor.x + anchor.w / 2;
  const topX = Math.max(150, Math.min(392 - w, Math.round(cx - w / 2)));
  return [{ x: topX, y: 34 }, { x: 52, y: 274 }, { x: 540 - w, y: 274 }];
}
