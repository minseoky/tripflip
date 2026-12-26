// 계약 §16.3 — GDD §3.2 전투 화면 좌표(순수).
// K6: 전투 스프라이트는 64×64 네이티브를 일반·정예 ×2(128), 보스 ×3(192) 로 그린다(artsizes.js).
// 발 기준선(바닥 y): 일반·정예·플레이어 200, 보스 216. 그 아래에 체력바·이름·상태 줄(약 60px)이 붙고 손패(y≥248)와는 겹치지 않는다.
import { ENEMY_PX, PLAYER_FRAME_PX } from './artsizes.js';
const CARD_W = 64;
const CARD_H = 90;
const HAND_Y = 272;
const HAND_HOVER_Y = 248;

const SIZE_PX = ENEMY_PX;
const FLOOR = 200;
// 보스 없음: 최대 3마리(규칙 ENEMY_MAX=3)면 넉넉한 간격 150, 4번째 슬롯이 있으면 빽빽한 간격 118(상자는 겹치되 몸통은 겹치지 않음). 홀수 슬롯은 6px 위.
const SPREAD = { x0: 168, pitch: 150 };
const TIGHT = { x0: 144, pitch: 118 };
const STAGGER = 6;
// 보스가 있으면 보스는 오른쪽(상자 392..584, 바닥 216)에 고정, 나머지 적은 슬롯 순서대로 [왼쪽 가까운 곳, 더 왼쪽] 에 선다.
const BOSS_POS = [392, 24];
const WITH_BOSS_X = [150, 270];
/** 몸통(투명 여백 제외) 가로 여백: 128 상자는 좌우 8, 192 상자는 12 — 겹침 검사·체력바 폭에 쓴다. */
export const bodyInset = (w) => (w >= 192 ? 12 : 8);
export const bodyRect = (r) => ({ x: r.x + bodyInset(r.w), y: r.y, w: r.w - 2 * bodyInset(r.w), h: r.h });

export const UI = Object.freeze({
  endTurn: Object.freeze({ x: 560, y: 268, w: 72, h: 24 }),
  energy: Object.freeze({ x: 24, y: 296, r: 20 }),
  drawPile: Object.freeze({ x: 8, y: 336 }),
  discardPile: Object.freeze({ x: 596, y: 336 }),
  exhaustPile: Object.freeze({ x: 596, y: 312 }),
  threadIcon: Object.freeze({ x: 592, y: 16 }),
  player: Object.freeze({ x: 8, y: FLOOR - PLAYER_FRAME_PX, w: PLAYER_FRAME_PX, h: PLAYER_FRAME_PX }),
  playerHp: Object.freeze({ x: 24, y: FLOOR + 4, w: 96, h: 8 }),
  playerStatus: Object.freeze({ x: 8, y: FLOOR + 16 }),
  playerPowers: Object.freeze({ x: 8, y: FLOOR + 32 }),
  dialogBox: Object.freeze({ x: 16, y: 264, w: 608, h: 88 }),
});

export function handLayout(n, { hover = -1 } = {}) {
  const spacing = n >= 2 ? Math.min(68, Math.floor(448 / (n - 1))) : 0;
  const rects = [];
  for (let i = 0; i < n; i++) {
    rects.push({
      x: Math.floor(320 + (i - (n - 1) / 2) * spacing) - CARD_W / 2,
      y: i === hover ? HAND_HOVER_Y : HAND_Y,
      w: CARD_W,
      h: CARD_H,
    });
  }
  return rects;
}

export function enemyLayout(enemies) {
  const boss = enemies.find((e) => e.size === 'boss');
  const tight = enemies.some((e) => e.slot >= 3);
  const grid = tight ? TIGHT : SPREAD;
  return enemies.map(({ slot, size }) => {
    const px = SIZE_PX[size] ?? SIZE_PX.normal;
    if (size === 'boss') return { x: BOSS_POS[0], y: BOSS_POS[1], w: px, h: px };
    if (boss) {
      // 보스 슬롯을 뺀 슬롯 0,1,2 중 몇 번째인가(적이 죽어 목록에서 빠져도 자리가 바뀌지 않는다)
      const rank = [0, 1, 2].filter((s) => s !== boss.slot).indexOf(slot);
      return { x: WITH_BOSS_X[Math.min(Math.max(rank, 0), 1)], y: FLOOR - px, w: px, h: px };
    }
    return { x: grid.x0 + slot * grid.pitch, y: FLOOR - px - (slot % 2 ? STAGGER : 0), w: px, h: px };
  });
}

export function boardPins(count) {
  const pins = [];
  for (let i = 0; i < count; i++) pins.push({ x: 8 + Math.min(i, 9) * 28, y: 16, w: 24, h: 32 });
  return pins;
}

export function hitTest(rects, x, y) {
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i];
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

export function nodeMapLayout(map) {
  const out = {};
  for (const n of map.nodes) {
    out[n.id] = {
      x: n.type === 'boss' ? 320 : 224 + n.col * 96,
      y: 360 - 28 - (n.row - 1) * 24,
    };
  }
  return out;
}
