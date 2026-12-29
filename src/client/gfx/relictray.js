// 유물 줄 + 유물 트레이(런 HUD·전투 HUD 공용). 줄에 다 안 들어가는 유물은 숨기지 않고 `+N` 버튼 → HUD 아래로 펼쳐지는 격자 트레이.
// 앞부분은 순수 레이아웃(단위 테스트), 뒷부분은 트레이 컨트롤러(입력·그리기).
import { drawPanel, drawAsset, drawIcon } from './sprites.js';
import { drawButtonChrome } from './chrome.js';
import { drawText, measureText, C } from '../text.js';
import { drawRelicFrame, relicRarity } from './relicrarity.js';
import { relicUseState, drawManualFx, nowMs, reduceFxNow } from './relicfx.js';

export const ROW = Object.freeze({ pitch: 26, size: 26, moreW: 24 });
export const TRAY = Object.freeze({ cols: 12, cell: 28, pad: 6, head: 12, maxRows: 5 });

const inRect = (r, x, y) => !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/**
 * 유물 한 줄 배치. x0 = 첫 칸 x, itemsX = 오른쪽 소모품 칸 시작 x. 다 들어가면 전부, 아니면 `+N` 버튼 칸을 빼고 나머지만.
 * 반환 { fit, hidden, cells:[{x,y,w,h}], more:{x,y,w,h}|null }.
 */
export function relicRowLayout({ count, x0, itemsX, y = 3, pitch = ROW.pitch, size = ROW.size, moreW = ROW.moreW }) {
  const avail = itemsX - 4 - x0;
  const fit = count * pitch <= avail ? count : Math.max(0, Math.floor((avail - moreW) / pitch));
  const cells = [];
  for (let i = 0; i < fit; i++) cells.push({ x: x0 + i * pitch, y, w: size, h: size });
  const more = count > fit ? { x: x0 + fit * pitch, y, w: moreW, h: size } : null;
  return { fit, hidden: count - fit, cells, more };
}

/** 트레이 격자: top = 패널 상단 y, anchorX = 패널을 맞출 x(줄 시작). 12열, 5줄까지 스크롤 없이, 넘으면 scroll(줄 단위). */
export function trayLayout({ count, anchorX, top, scroll = 0, cols = TRAY.cols, cell = TRAY.cell, pad = TRAY.pad, maxRows = TRAY.maxRows }) {
  const rows = Math.max(1, Math.ceil(count / cols));
  const visRows = Math.min(rows, maxRows);
  const nc = Math.max(6, Math.min(cols, count));
  const w = nc * cell + pad * 2;
  const h = TRAY.head + visRows * cell + pad * 2;
  const x = Math.max(4, Math.min(640 - 4 - w, anchorX));
  const scrollMax = rows - visRows;
  const sc = Math.max(0, Math.min(scrollMax, scroll));
  const gx = x + pad;
  const gy = top + pad + TRAY.head;
  const cells = [];
  for (let r = 0; r < visRows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = (sc + r) * cols + c;
      if (i >= count) break;
      cells.push({ i, x: gx + c * cell, y: gy + r * cell, w: cell - 2, h: cell - 2 });
    }
  }
  return { x, y: top, w, h, rows, visRows, cols, scroll: sc, scrollMax, cells, grid: { x: gx, y: gy, w: nc * cell, h: visRows * cell } };
}

/** 격자에서 (x,y) 가 가리키는 유물 인덱스, 없으면 -1. */
export function trayCellAt(L, x, y) {
  for (const c of L.cells) if (inRect(c, x, y)) return c.i;
  return -1;
}

/** 런 HUD 의 막/층 표기: "1막 3층", 최종막은 "최종 3층". */
export const actFloorLabel = (act, floor) => `${act >= 4 ? '최종' : `${act}막`} ${Math.max(1, floor)}층`;
export function runFloor(run) {
  const n = run && run.nodeId && run.map ? run.map.nodes.find((q) => q.id === run.nodeId) : null;
  return n ? n.row : 0;
}

/** `+N` 버튼. */
export function drawMoreButton(g, more, hidden, { active = false } = {}) {
  if (!more) return;
  const y = more.y + (active ? -1 : 0);
  drawButtonChrome(g, more.x, y, more.w, more.h, { state: active ? 'hover' : 'normal' });
  const label = `+${hidden}`;
  drawText(g, label, more.x + ((more.w - measureText(label, 'sm')) >> 1), y + 8, { font: 'sm', color: C.yellow_3, shadow: true });
}

const defaultCell = (g, art, x, y, hov, def) => {
  drawAsset(g, 'ui_slot_relic', x, y, { frame: hov ? 1 : 0 });
  drawIcon(g, art, x + 1, y + 1);
  drawRelicFrame(g, x, y, relicRarity(def), { manual: !!(def && def.manual), hov }); // FX23
  if (def && def.manual) drawManualFx(g, { x, y }, { info: relicUseState({ def, outside: true }), now: nowMs(), hov, reduce: reduceFxNow() }); // FX19
};

/**
 * 트레이 컨트롤러.
 *  getIds() → 유물 id[], artOf(id) → 아이콘 id,
 *  drawCell?(g, id, x, y, hov)  (기본: 슬롯+아이콘), drawTip?(g, id, anchor, touch) — anchor = 트레이 아래 가장자리의 얇은 띠,
 *  onCell?(id, index) — 마우스 클릭(터치는 첫 탭=선택/툴팁, 같은 칸 다시 탭=클릭),
 *  top = 트레이 패널 상단 y(= HUD 높이).
 * 사용: 매 프레임 render 전에 sync(row), onInput(ev) 가 true 면 아래 화면 입력을 막는다.
 */
export function createRelicTray({ getIds, artOf, defOf = null, drawCell = null, drawTip = null, onCell = null, top = 28, anchorX = 0, reduceFx = () => false }) {
  let open = false;
  let pinned = false;
  let scroll = 0;
  let hoverI = -1;
  let selI = -1;
  let row = null;
  let ax = anchorX;
  let lay = null;
  let touchMode = false;
  let lastPtr = { x: 0, y: 0 };

  const layout = () => {
    lay = trayLayout({ count: getIds().length, anchorX: ax, top, scroll });
    scroll = lay.scroll;
    return lay;
  };
  const close = () => { open = false; pinned = false; hoverI = -1; selI = -1; };
  const inZone = (x, y) => {
    if (!row || !row.more) return false;
    const L = lay || layout();
    return inRect(row.more, x, y) || inRect(L, x, y) || (x >= row.more.x && x < row.more.x + row.more.w && y >= row.more.y && y < L.y);
  };

  return {
    isOpen: () => open,
    close,
    /** 현재 줄 배치(relicRowLayout 결과)와 트레이 정렬 x 를 알린다. 유물이 줄에 다 들어가면 트레이는 닫힌다. */
    sync(r, anchor) {
      row = r;
      if (anchor != null) ax = anchor;
      if (!r || !r.more) { if (open) close(); }
      lay = null;
    },
    moreActive: () => open,
    /** 입력. true 면 소비(아래 화면으로 전달하지 말 것). */
    onInput(ev) {
      if (!row || !row.more) return false;
      const L = open ? layout() : null;
      const t = ev.type;
      const touch = ev.pointerType && ev.pointerType !== 'mouse';
      if (ev.x != null) lastPtr = { x: ev.x, y: ev.y };
      if (!open) {
        if (t === 'pointermove' && !touch && inRect(row.more, ev.x, ev.y)) { open = true; pinned = false; touchMode = false; scroll = 0; return false; }
        if (t === 'pointerup' && inRect(row.more, ev.x, ev.y) && !ev.dragged) { open = true; pinned = true; touchMode = !!touch; scroll = 0; selI = -1; return true; }
        return false;
      }
      switch (t) {
        case 'pointermove': {
          if (!inZone(ev.x, ev.y)) { if (!pinned) { close(); return false; } hoverI = -1; return true; }
          hoverI = trayCellAt(L, ev.x, ev.y);
          return true;
        }
        case 'pointerdown': {
          if (touch) touchMode = true;
          return true;
        }
        case 'pointerup': {
          if (ev.dragged) return true;
          if (inRect(row.more, ev.x, ev.y)) { if (pinned || touch) close(); else pinned = true; return true; }
          if (inRect(L, ev.x, ev.y)) {
            const i = trayCellAt(L, ev.x, ev.y);
            if (i < 0) return true;
            const id = getIds()[i];
            if (touch || touchMode) { if (selI === i) { if (onCell) onCell(id, i); } else selI = i; } else if (onCell) onCell(id, i);
            return true;
          }
          close();
          return true;
        }
        case 'longpress': { const i = trayCellAt(L, ev.x, ev.y); if (i >= 0) selI = i; return true; }
        case 'wheel': {
          if (L.scrollMax > 0 && inRect(L, ev.x, ev.y)) scroll = Math.max(0, Math.min(L.scrollMax, scroll + (ev.dy > 0 ? 1 : -1)));
          return true;
        }
        case 'keydown': if (ev.key === 'Escape') close(); return true;
        default: return true;
      }
    },
    /** 오버레이 그리기(화면 컨텐츠 맨 위에 호출). */
    render(g, now = 0) {
      if (!open || !row || !row.more) return;
      const ids = getIds();
      const L = layout();
      drawPanel(g, 'ui_frame_dark', L.x, L.y, L.w, L.h, { alpha: 0.98 });
      drawText(g, `유물 ${ids.length}개`, L.x + TRAY.pad + 2, L.y + TRAY.pad - 1, { font: 'sm', color: C.mauve_2, shadow: true });
      if (L.scrollMax > 0) drawText(g, `${L.scroll + 1}-${L.scroll + L.visRows}/${L.rows}줄 · 휠`, L.x + L.w - TRAY.pad - 2, L.y + TRAY.pad - 1, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
      const cur = touchMode ? selI : hoverI;
      for (const c of L.cells) {
        const id = ids[c.i];
        const hov = c.i === cur;
        const rx = c.x - 1;
        if (drawCell) drawCell(g, id, rx, c.y - 1, hov); else defaultCell(g, artOf(id), rx, c.y - 1, hov, defOf ? defOf(id) : null);
      }
      if (L.scrollMax > 0) {
        const bh = Math.max(8, Math.round((L.grid.h * L.visRows) / L.rows));
        const by = L.grid.y + Math.round(((L.grid.h - bh) * L.scroll) / L.scrollMax);
        g.fillStyle = C.mauve_1;
        g.fillRect(L.x + L.w - 5, by, 2, bh);
      }
      if (cur >= 0 && cur < ids.length && drawTip) {
        const c = L.cells.find((q) => q.i === cur);
        // 툴팁은 트레이 칸을 가리지 않게 패널 아래 가장자리(선택한 칸 열 기준)에 붙인다
        if (c) drawTip(g, ids[cur], { x: c.x, y: L.y + L.h - 1, w: c.w, h: 1 }, touchMode);
      }
      void now; void reduceFx; void lastPtr;
    },
    /** 디버그·테스트용. */
    state: () => ({ open, pinned, scroll, hoverI, selI, layout: open ? layout() : null }),
    forceOpen(p = true) { open = true; pinned = p; },
  };
}
