// 전투 튜토리얼 스포트라이트 대상 사각형(순수): layout.js·battle/geom.js 의 실제 상수에서 계산하므로 해상도와 무관하게 HUD 와 일치한다.
import { PLAYER, PLAYER_HP, handLayout, tableSlot, enemyLayout } from '../layout.js';
import { GAUGE, LUCK, TABLE_PANEL, TABLE_HIT, CASHOUT, CALL, DRAW_PILE, DISCARD_PILE, MENU, RELIC, itemRect } from '../battle/geom.js';
import { unionRect, padRect } from './spotlight.js';

const FLOOR = 236;
/** head('player').y 를 모를 때의 기본값(스프라이트 bbox 기본값 기준). */
const PLAYER_HEAD_Y = FLOOR - 128 + 6 * 2;

/** 플레이어 체력 막대 + 방어도(캐릭터 머리 위: stage.drawPlayerOverhead). headY = stage.head('player').y. */
export function hpRect(headY = PLAYER_HEAD_Y) {
  const by = Math.max(PLAYER_HP.minTop, headY) - 10;
  return { x: PLAYER.cx - (PLAYER_HP.w >> 1) - 4, y: by - 6, w: PLAYER_HP.w + 8 + 40, h: 22 };
}
/** 플레이어 방어도 배지(체력 막대 오른쪽: stage.drawPlayerOverhead 의 bx = cx + w/2 + 3, 아이콘 + 숫자). */
export function playerBlockRect(headY = PLAYER_HEAD_Y) {
  const by = Math.max(PLAYER_HP.minTop, headY) - 10;
  return { x: PLAYER.cx + (PLAYER_HP.w >> 1) - 2, y: by - 8, w: 52, h: 22 };
}
/** 플레이어 발밑 상태이상 줄. */
export const playerStatusRect = () => ({ x: PLAYER.cx - 60, y: FLOOR + 14, w: 120, h: 20 });
/** 별빛(골드)·현재 막/층·턴 표시(상단 바 왼쪽). */
export const goldRect = () => ({ x: 2, y: 0, w: 82, h: 28 });
export const playerBodyRect = () => ({ x: PLAYER.cx - 40, y: 120, w: 80, h: 116 });
/** 적 하나(첫 번째 적) 몸 영역. cx = 적 중심 x. */
export const enemyBodyRect = (cx) => ({ x: cx - 44, y: 108, w: 88, h: 128 });
/** 적 머리 위 체력 막대(drawOverhead: bw 60, by = max(54, top) − 10). headY = stage.head(id).y. */
export function enemyHpRect(cx, headY) {
  const by = Math.max(54, headY) - 10;
  return { x: cx - 48, y: by - 5, w: 96, h: 17 };
}
/** 적 의도(아이콘 + 숫자): by − 22 높이에 가운데 정렬. */
export function enemyIntentRect(cx, headY, hasNum = true) {
  const by = Math.max(54, headY) - 10;
  const w = hasNum ? 44 : 22;
  return { x: cx - (w >> 1) - 3, y: by - 28, w: w + 6, h: 24 };
}
/** 적 발밑 이름·상태이상 줄. */
export const enemyNameRect = (cx) => ({ x: cx - 44, y: FLOOR + 2, w: 88, h: 32 });
/** 손패 n 장 전체. */
export function handRect(n) {
  const L = handLayout(Math.max(1, n));
  const u = padRect(unionRect(L.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h }))), 4);
  return { ...u, h: u.h + 12 }; // 코인 아래 확률(%) 글자까지
}
export const handCoinRect = (i, n) => { const l = handLayout(Math.max(1, n))[i]; return l ? { x: l.x - 2, y: l.y - 2, w: l.w + 4, h: l.h + 4 } : null; };
export const tableCoinRect = (i) => { const s = tableSlot(i); return { x: s.x - 2, y: s.y - 2, w: s.w + 4, h: s.h + 4 }; };
export const tableRect = () => ({ ...TABLE_PANEL });
export const tableHitRect = () => ({ ...TABLE_HIT });
export const mojoRect = () => ({ x: 2, y: 278, w: 42, h: 60 });
export const luckRect = () => ({ x: LUCK.x - 4, y: LUCK.y - 5, w: 56, h: 25 });
export const gaugeRect = () => ({ x: 0, y: GAUGE.y - 2, w: 52, h: 154 });
export const callRect = () => ({ x: 44, y: 277, w: 42, h: 62 });
export const callButtonRect = (face) => { const r = CALL[face]; return { x: r.x - 3, y: r.y - 2, w: r.w + 6, h: r.h + 4 }; };
/** 정산 버튼 + (테이블에 코인이 있으면) 그 위 예상 피해·방어·배수 글자. */
export const cashoutRect = (withPreview = true) => (withPreview ? { x: 532, y: 238, w: 104, h: CASHOUT.y + CASHOUT.h - 238 + 6 } : padRect(CASHOUT, 3));
export const cashoutButtonRect = () => padRect(CASHOUT, 3);
export const drawPileRect = () => padRect(DRAW_PILE, 3);
export const discardPileRect = () => padRect(DISCARD_PILE, 3);
export const itemsRect = (n = 3) => padRect(unionRect(Array.from({ length: Math.max(1, n) }, (_, i) => itemRect(i, n))), 2);
export const relicsRect = () => ({ x: RELIC.x - 2, y: 0, w: RELIC.pitch * 5 + 2, h: 28 });
export const menuRect = () => padRect(MENU, 3);
/** 전장 전체(정산 연출 관전용): 상단 바 아래 ~ 손패 위. */
export const fieldRect = () => ({ x: 0, y: 28, w: 640, h: 212 });
export const enemyCx = (n = 1, i = 0) => enemyLayout(new Array(n).fill({ size: 'normal' }))[i].cx;
