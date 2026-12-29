// 메타 화면 공용 그리기: 항목 아이콘(실루엣 포함)·업적 배지·픽셀 막대·무지개 색.
import { spinOpts } from '../coinrender.js';
import { drawAsset, drawIcon, drawPanel } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { coinDrawList } from '../coinrender.js';
import { PAL } from '../text.js';
import { drawRelicFrame, relicRarity } from '../gfx/relicrarity.js';

export const RAINBOW = Object.freeze([9, 24, 27, 17, 13, 20]);

/** 무지개 색 인덱스(시계 기반; reduceFx 면 고정). */
export function rainbowAt(ctx, i = 0, speed = 40) {
  const k = ctx.cycle.reduceFx ? 0 : Math.floor((ctx.cycle.clock.rainbow || 0) / speed);
  return RAINBOW[(k + i) % RAINBOW.length];
}

/** 5점 별 비트맵(9×9). */
const STAR = [
  '....#....',
  '....#....',
  '...###...',
  '#########',
  '.#######.',
  '..#####..',
  '..#####..',
  '.###.###.',
  '.##...##.',
];

/** 업적 배지: 달성 = 금색 원판+별, 미달성 = 어두운 자물쇠 느낌 원판. (x,y) 좌상단, size 는 24 고정 레이아웃(scale 1). */
export function drawAchBadge(g, x, y, { done = false, t = 0, reduceFx = false } = {}) {
  const rim = done ? PAL[27] : PAL[3];
  const mid = done ? PAL[26] : PAL[2];
  const core = done ? PAL[25] : PAL[1];
  const r = 11;
  const cx = x + 12;
  const cy = y + 12;
  for (let j = -r; j <= r; j++) {
    const half = Math.round(Math.sqrt(r * r + 0.5 - j * j));
    g.fillStyle = rim;
    g.fillRect(cx - half, cy + j, half * 2 + 1, 1);
    const h2 = Math.round(Math.sqrt((r - 2) * (r - 2) + 0.5 - j * j));
    if (Math.abs(j) <= r - 2) { g.fillStyle = mid; g.fillRect(cx - h2, cy + j, h2 * 2 + 1, 1); }
    const h3 = Math.round(Math.sqrt((r - 4) * (r - 4) + 0.5 - j * j));
    if (Math.abs(j) <= r - 4) { g.fillStyle = core; g.fillRect(cx - h3, cy + j, h3 * 2 + 1, 1); }
  }
  g.fillStyle = done ? PAL[31] : PAL[4];
  STAR.forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === '#') g.fillRect(cx - 4 + i, cy - 4 + j, 1, 1); });
  if (done && !reduceFx && ((t >> 3) % 12) < 2) { // 반짝
    g.fillStyle = PAL[31];
    g.fillRect(x + 4, y + 3, 1, 3); g.fillRect(x + 3, y + 4, 3, 1);
  }
}

/** 픽셀 막대(ui_bar_* 9-slice 바탕 + 채움). frac 0~1. */
export function drawBar(g, x, y, w, h, frac, sheet = 'ui_bar_mojo') {
  drawPanel(g, sheet, x, y, w, h, { frame: 0, slice: 3 });
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, frac)));
  if (fw > 0) {
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, fw, h - 2);
    g.clip();
    drawPanel(g, sheet, x, y, w, h, { frame: 1, slice: 3 });
    g.restore();
  }
}

const body = (ctx, view) => coinDrawList(view, { x: 0, y: 0, frame: 0 })[0].asset;

/**
 * 도감 항목 아이콘. (x,y) = 칸 좌상단, size = 칸 한 변(코인/아이콘은 중앙 배치, 64px 스프라이트는 칸에 맞춰 그대로).
 * discovered=false 면 단색 실루엣. 반환 없음.
 */
export function drawEntryIcon(g, ctx, e, x, y, size, { discovered = e.discovered, t = 0, hover = false } = {}) {
  const sil = { tint: PAL[3] };
  if (e.tab === 'coins') {
    const view = (ctx.viewContent || ctx.content).coinView({ id: e.id });
    const ox = x + ((size - 32) >> 1);
    const oy = y + ((size - 32) >> 1) + (hover ? -2 : 0);
    if (discovered) drawCoin(g, view, { x: ox, y: oy, ...(hover ? spinOpts(t, ctx.cycle.reduceFx) : {}), clock: ctx.cycle.clock, aura: hover ? 'compact' : false, rarityMark: hover, hover, auraClip: { x: -(size >> 1), y: -(size >> 1), w: size, h: size } });
    else drawAsset(g, body(ctx, view), ox, oy, sil);
  } else if (e.tab === 'relics' || e.tab === 'items') {
    const ox = x + ((size - 24) >> 1);
    const oy = y + ((size - 24) >> 1);
    drawAsset(g, e.tab === 'relics' ? 'ui_slot_relic' : 'ui_slot_consum', x + ((size - (e.tab === 'relics' ? 26 : 28)) >> 1), y + ((size - (e.tab === 'relics' ? 26 : 28)) >> 1), { frame: 0 });
    if (e.tab === 'relics' && discovered) drawRelicFrame(g, x + ((size - 26) >> 1), y + ((size - 26) >> 1), relicRarity(e.ref), { manual: !!(e.ref && e.ref.manual), hov: hover }); // FX23
    if (discovered) drawIcon(g, e.art, ox, oy + (hover ? -1 : 0));
    else drawIcon(g, e.art, ox, oy, sil);
  } else if (e.tab === 'enemies' || e.tab === 'species') {
    const ox = x + ((size - 64) >> 1);
    const oy = y + ((size - 64) >> 1);
    if (discovered) drawAsset(g, e.art, ox, oy);
    else drawAsset(g, e.art, ox, oy, sil);
  } else if (e.tab === 'achievements') {
    drawAchBadge(g, x + ((size - 24) >> 1), y + ((size - 24) >> 1), { done: discovered, t, reduceFx: ctx.cycle.reduceFx });
  }
}

/** 코인 희귀도 → trip32 색 인덱스(툴팁·테두리용). */
export const RARITY_COLOR = Object.freeze({ basic: 30, common: 31, uncommon: 13, rare: 27, curse: 9 });
