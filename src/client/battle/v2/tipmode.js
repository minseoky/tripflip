// 툴팁 단계·억제 정책(FX29a·FX41, 순수): 기본 ↔ 상세는 Shift·롱프레스일 때만(머무름으로는 절대 승격하지 않는다),
// 토스/정산 직후 포인터가 움직이기 전까지 억제, 던지기·정산 버튼 툴팁은 첫 3번만 자동으로 뜬다(그 뒤엔 Shift+호버·길게 누르기일 때만).
// 시간은 어떤 단계도 바꾸지 않는다(FX42).
import { tipW } from '../../gfx/tipfont.js';
export const MOVE_PX = 8; // 억제 해제에 필요한 포인터 이동량(논리 px)
export const BUTTON_FREE = 3; // 버튼 툴팁이 자동으로 뜨는 횟수
export const BUTTON_KINDS = Object.freeze(['throw', 'cashout']);

/** shown = 버튼 툴팁을 몇 번 보였나(종류 → 횟수). 전투를 넘어 유지하려면 호출부가 같은 객체를 넘긴다. */
export function createTipPolicy({ movePx = MOVE_PX, free = BUTTON_FREE, shown = Object.create(null) } = {}) {
  let supp = null; // { x, y } 억제를 건 시점의 포인터 위치
  let key = null;
  let ep = null; // 버튼 호버 한 번: { key, ok }
  const api = {
    /** 토스·정산 직후: 포인터가 (x,y) 에서 ≥ movePx 움직이기 전까지 이전 호버 대상의 툴팁을 막는다. */
    suppress(x, y) { supp = { x, y }; ep = null; },
    /** 포인터 이동. 억제 중이면 이동량을 보고 해제. */
    move(x, y) { if (supp && Math.hypot(x - supp.x, y - supp.y) >= movePx) supp = null; },
    suppressed() { return !!supp; },
    /** 매 프레임: 지금 호버 대상(key). 대상이 바뀌면 버튼 호버 한 번이 끝난 것으로 본다(시간은 세지 않는다). */
    observe(k) { if (k !== key) { key = k; ep = null; } },
    /** 'basic' | 'detail'. Shift 또는 롱프레스 중일 때만 상세 — 머문 시간은 보지 않는다. */
    level({ shift = false, touchLong = false } = {}) { return shift || touchLong ? 'detail' : 'basic'; },
    /** 던지기·정산 같은 버튼 툴팁을 지금 보여도 되나. 첫 `free` 번은 자동, 그 뒤엔 Shift·롱프레스일 때만(시간은 보지 않는다). */
    buttonAllowed(kind, { shift = false, touchLong = false } = {}) {
      if (!BUTTON_KINDS.includes(kind)) return true;
      if (!ep || ep.key !== kind) ep = { key: kind, ok: false, counted: false };
      if (ep.ok) return true;
      if (!ep.counted && (shown[kind] || 0) < free) { shown[kind] = (shown[kind] || 0) + 1; ep.counted = true; ep.ok = true; return true; }
      ep.counted = true;
      if (shift || touchLong) { ep.ok = true; return true; }
      return false;
    },
    shownCount: (kind) => shown[kind] || 0,
    reset() { supp = null; key = null; ep = null; },
  };
  return api;
}

// ───────── 일반 툴팁 배치(FX29a) ─────────
// 일반 툴팁은 플레이어 체력·적 이름/의도/체력·판·다른 손패 코인·정산 줄·막대·조작 버튼(P0/P1)을 가리지 않는 자리에만 놓는다.
export const CORE_KINDS = Object.freeze(['hp', 'player', 'enemy', 'intent', 'gauge', 'settleLine', 'oddsBar', 'status', 'throw', 'cashout']);
const LUMP_BUTTON_KINDS = Object.freeze(['pile', 'speed', 'menu', 'item', 'relic']);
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

/**
 * 코인 상세 덩어리(FX34)용 회피 집합. hard = 가리면 안 되는 핵심 정보(체력·적 이름/예고·열기·정산 줄·막대·상태·조작 버튼·다른 손패/판 위 코인·호버한 코인),
 * soft = 가능하면 피할 것(적·플레이어 그림처럼 큰 핫 영역, 판 틀). 판 위 코인은 슬롯 사각형(32×32) 하나씩 — 판 틀 전체를 hard 로 두면 들어갈 자리가 없다.
 */
export function lumpAvoidSets({ hot = [], handRects = [], tableRects = [], table = null, extra = [], anchor = null } = {}) {
  const hard = [];
  const soft = [];
  for (const h of hot) {
    if (!(h.w > 0 && h.h > 0)) continue;
    if (h.kind === 'gauge') soft.push(rectOf(h)); // UIQ7: 열기 띠(UIQ1)는 하늘 한가운데라 hard 로 두면 상세 덩어리가 들어갈 자리가 없어 면 설명만(compact)으로 깎인다. Shift·길게 누르기로 연 상세 동안만 띠를 가릴 수 있다(손패 아래 막대가 같은 확률을 계속 보여 준다)
    else if (CORE_KINDS.includes(h.kind)) (h.h >= 100 ? soft : hard).push(h.h >= 100 ? rectOf(h) : { x: h.x - 2, y: h.y - 2, w: h.w + 4, h: h.h + 4 }); // FX36: 핵심 정보는 2px 여유 — 예고 아이콘이 흔들려도 가리지 않게
    else if (LUMP_BUTTON_KINDS.includes(h.kind)) hard.push(rectOf(h)); // 눌러 쓰는 것(주머니·속도·메뉴·소모품·유물)
    else if (h.kind === 'gold' || h.kind === 'floor') soft.push(rectOf(h));
  }
  for (const r of [...handRects, ...tableRects, ...extra]) if (r) hard.push(r);
  if (anchor) hard.push(rectOf(anchor));
  if (table) soft.push(rectOf(table));
  return { hard, soft };
}

/** 손패 코인(앵커)용 일반 툴팁 후보 자리(좌상단): 중앙 위쪽 빈 하늘 → 손 왼쪽 → 손 오른쪽. w = 패널 폭. */
export function coinTipSpots(anchor, w = tipW()) { // FX36: 기본 폭은 글자 크기 설정을 따른다
  const cx = anchor.x + anchor.w / 2;
  const topX = Math.max(150, Math.min(392 - w, Math.round(cx - w / 2)));
  return [{ x: topX, y: 34 }, { x: 4, y: 255 }, { x: 52, y: 274 }, { x: 540 - w, y: 274 }]; // UIQ1: 열기 띠(y 94~145)가 하늘을 덮어 위쪽 자리는 높이 60 이하만 통한다 → 손 왼쪽(막대는 x≥192 에서 시작)
}
