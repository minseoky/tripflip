// 계약 §18.2 — GDD §4.4, ART_BIBLE §5.4 전투 화면 배치(640×360 논리 좌표). 순수·결정론.
const ENEMY_CX = { 1: [500], 2: [440, 560], 3: [392, 488, 584] };
const FLOOR = 236;
const ENEMY_PX = 128;

const deepFreeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v);
  return Object.freeze(o);
};

const badArg = (msg) => Object.assign(new Error(msg), { code: 'BAD_ARG' });

export const PLAYER = Object.freeze({ cx: 96, x: 32, y: FLOOR - ENEMY_PX, w: ENEMY_PX, h: ENEMY_PX });

/** 플레이어 체력바(머리 위) 폭·최소 top y — stage.drawPlayerOverhead 와 튜토리얼 하이라이트가 공유. */
export const PLAYER_HP = Object.freeze({ w: 112, minTop: 62 });

export const UI = deepFreeze({
  cashout: { x: 556, y: 298, w: 72, h: 28 },
  callH: { x: 48, y: 292, w: 32, h: 20 },
  callT: { x: 48, y: 316, w: 32, h: 20 },
  mojo: { x: 12, y: 300, r: 6, gap: 14 },
  drawPile: { x: 8, y: 340, w: 28, h: 16 },
  discardPile: { x: 604, y: 340, w: 28, h: 16 },
  items: { x: 552, y: 4, w: 16, h: 16, gap: 20 },
  settings: { x: 620, y: 4, w: 16, h: 16 },
  relics: { x: 200, y: 4, w: 16, h: 16, gap: 18 },
  hpBar: { x: 8, y: 6, w: 96, h: 8 },
  luck: { x: 4, y: 34 },
  enemyHp: { w: 56, h: 4, dy: -8 },
  intent: { w: 16, h: 16, dy: -28 },
});

export function handLayout(n) {
  const spacing = n <= 8 ? 40 : 32;
  const out = [];
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(320 + (i - (n - 1) / 2) * spacing);
    const cy = 312;
    out.push({ cx, cy, x: cx - 16, y: cy - 16, w: 32, h: 32, hit: { x: cx - 20, y: cy - 22, w: 40, h: 44 } });
  }
  return out;
}

export function tableSlot(i) {
  if (!Number.isInteger(i) || i < 0 || i >= 10) throw badArg(`tableSlot: bad index ${i}`);
  const cx = 184 + 36 * (i % 5);
  const cy = i >= 5 ? 204 : 168;
  return { cx, cy, x: cx - 16, y: cy - 16, w: 32, h: 32 };
}

export function enemyLayout(enemies) {
  const n = enemies.length;
  const xs = ENEMY_CX[n] || [];
  const boss = n === 1 && enemies[0].size === 'boss';
  return enemies.map((_, i) => {
    const cx = xs[i];
    const y = FLOOR - ENEMY_PX;
    return {
      cx, cy: y + ENEMY_PX / 2, x: cx - ENEMY_PX / 2, y, w: ENEMY_PX, h: ENEMY_PX,
      sats: boss ? [{ cx: 404, cy: 120, w: 64, h: 64 }, { cx: 596, cy: 120, w: 64, h: 64 }] : [],
    };
  });
}

export function tripGaugeCells(cells = 12) {
  const out = [];
  for (let i = 0; i < cells; i++) out.push({ x: 8, y: 232 - (i + 1) * 14 + 2, w: 16, h: 12 });
  return out;
}

export function nodeMapLayout(map) {
  const out = {};
  for (const n of map.nodes) out[n.id] = { x: n.type === 'boss' ? 320 : 240 + n.col * 80, y: 336 - (n.row - 1) * 28 };
  return out;
}

export function hitTest(rects, x, y) {
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i];
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}
