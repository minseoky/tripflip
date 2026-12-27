// 전투 화면 좌표 상수(640×360 논리). 정본 배치는 layout.js(손패·테이블·적·플레이어·UI 구역) — 여기는 그 위에 얹은 세부 위치.
import { UI, tableSlot, handLayout } from '../layout.js';

export { UI, tableSlot, handLayout };

export const HUD_H = 28;
export const RELIC = Object.freeze({ x: 88, y: 1, pitch: 26 });
export const ITEM = Object.freeze({ x: 492, y: 0, pitch: 30, size: 28 });
export const MENU = Object.freeze({ x: 604, y: 3, w: 32, h: 22 });
export const SPEED = Object.freeze({ x: 604, y: 47, w: 32, h: 16 }); // 연출 속도 1×/1.5×/2× 순환(HW-16)
export const GOLD = Object.freeze({ x: 8, y: 4 });
export const FLOORINFO = Object.freeze({ x: 8, y: 17 });
export const GAUGE = Object.freeze({ x: 2, y: 52, w: 24, h: 116, cellX: 9, cellTop: 5, pitch: 9, cellW: 10, cellH: 8 });
export const LUCK = Object.freeze({ x: 4, y: 33, w: 44 });
export const TABLE_PANEL = Object.freeze({ x: 156, y: 146, w: 196, h: 86 });
export const MOJO = Object.freeze({ x: 12, y: 295, pitch: 14 });
export const INFO_Y = 275;
export const PENDING_Y = 246;
export const CASHOUT = UI.cashout;
export const CALL = Object.freeze({ H: UI.callH, T: UI.callT });

export const gaugeCellY = (k) => GAUGE.y + GAUGE.cellTop + (11 - k) * GAUGE.pitch;
export const relicRect = (i) => ({ x: RELIC.x + i * RELIC.pitch, y: RELIC.y, w: 26, h: 26 });
/** 소모품 줄 시작 x: 메뉴·속도 버튼 왼쪽 4px 여백에 오른쪽 정렬(3칸까지는 기존 ITEM.x 유지). n = 칸 수. */
export const itemsX = (n = 3) => Math.min(ITEM.x, MENU.x - 4 - (n * ITEM.pitch - (ITEM.pitch - ITEM.size)));
export const itemRect = (i, n = 3) => ({ x: itemsX(n) + i * ITEM.pitch, y: ITEM.y, w: ITEM.size, h: ITEM.size });
export const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** 40px 이상 터치 영역으로 확장(중심 유지). */
export function touchRect(r, min = 40) {
  const w = Math.max(r.w, min);
  const h = Math.max(r.h, min);
  return { x: r.x - ((w - r.w) >> 1), y: r.y - ((h - r.h) >> 1), w, h };
}

/** 테이블 전체(슬롯 10칸) 클릭 영역 — "클릭→테이블 클릭" 던지기 대상. */
export const TABLE_HIT = Object.freeze({ x: 150, y: 140, w: 208, h: 96 });

export const DRAW_PILE = Object.freeze({ x: UI.drawPile.x, y: UI.drawPile.y, w: UI.drawPile.w + 10, h: UI.drawPile.h });
export const DISCARD_PILE = Object.freeze({ x: UI.discardPile.x - 10, y: UI.discardPile.y, w: UI.discardPile.w + 10, h: UI.discardPile.h });
export const VANISH_PILE = Object.freeze({ x: UI.discardPile.x - 50, y: UI.discardPile.y, w: 38, h: UI.discardPile.h });

/** 손패 좌표: 표시 중인 n 장 기준. */
export const handSlots = (n) => handLayout(Math.max(1, n));

/** 막 → 배경·BGM. */
export function actStyle(run, kind) {
  const act = run.act;
  const bg = act >= 4 ? 'bg_final' : `bg_act${act}`;
  let bgm = `bgm_act${Math.min(3, act)}`;
  if (kind === 'boss') bgm = act >= 4 ? 'bgm_house' : 'bgm_boss';
  return { bg, bgm };
}
