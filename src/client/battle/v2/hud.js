// 전투 HUD v2(UIQ1 · UI_QUALITY_SPEC §4): 판 위 가로 열기 띠(큰 숫자 2개 = 열기·배수 / 터짐%), 판 아래 정산 알약, 주머니 버튼.
// 모조 구슬·행운 막대·콜 토글·더미 숫자는 없다. 상단 줄(체력·유물·소모품·메뉴)은 v1 hud.js 의 것을 쓴다.
// 위험 표시는 한 곳: 띠 오른쪽 큰 숫자(코인을 고르면 "이번 토스", 아니면 "이 열기"). 손패 배지는 코인별 값이라 그대로 둔다.
import { drawIcon } from '../../gfx/sprites.js';
import { drawText, drawTextScaled, measureText, PAL, C } from '../../text.js';
import { drawHeatBadge } from '../../gfx/heaticon.js';
import { drawTopBar, drawRelicCell } from '../hud.js';
import { DRAW_PILE, TABLE_PANEL, touchRect } from '../geom.js';
import { bustStage, multText, gaugeRows } from './model.js';

export { drawTopBar, drawRelicCell };

/** 열기 띠 영역(판 패널 바로 위). 안쪽: 위 줄 큰 숫자, 아래 줄 10칸. */
export const HEAT_STRIP = Object.freeze({ x: TABLE_PANEL.x, y: 94, w: TABLE_PANEL.w, h: 51, cellX: 160, cellY: 134, cellW: 17, cellH: 8, pitch: 19 });
export const heatStripRect = () => ({ x: HEAT_STRIP.x, y: HEAT_STRIP.y, w: HEAT_STRIP.w, h: HEAT_STRIP.h });
/** 호환(director·debug·튜토리얼): 옛 세로 게이지가 쓰던 이름. 이제 띠 영역을 가리킨다. */
export const GAUGE2 = Object.freeze({ x: HEAT_STRIP.x, y: HEAT_STRIP.y, w: HEAT_STRIP.w, h: HEAT_STRIP.h, hotW: HEAT_STRIP.w, labelX: HEAT_STRIP.cellX });
export const gaugeRowY = () => HEAT_STRIP.cellY; // 띠 칸 줄 y(옛 세로 게이지 호환)
export const GAUGE_BOTTOM = HEAT_STRIP.y + HEAT_STRIP.h;
/** 열기 변화 팝업(+1 🔥5)·원인 말풍선 자리. */
export const HEAT_POP = Object.freeze({ x: HEAT_STRIP.x + 6, y: HEAT_STRIP.y - 12, causeX: HEAT_STRIP.x + 6, causeY: HEAT_STRIP.y - 2 });
export const heatCellX = (k) => HEAT_STRIP.cellX + (k - 1) * HEAT_STRIP.pitch;

const FILL = [PAL[13], PAL[27], PAL[24], PAL[9]]; // 안전·주의·위험·극한
const DARK = [PAL[11], PAL[26], PAL[22], PAL[7]];
const TEXT = [C.cyan_3, C.yellow_3, C.orange_3, C.magenta_3];
export const stageText = (s) => TEXT[s];
export const stageFill = (s) => FILL[s];

/** 선택(또는 가리킨) 코인의 "이번 토스" 터짐 값. 없으면 null → 이 열기 값. */
function tossPct(v) {
  const inst = v.selInst || v.hoverInst;
  if (!inst || v.locked || !v.oddsOf) return null;
  const od = v.oddsOf(inst);
  return od ? { pct: od.bustTotal, approx: !!od.uncertain } : null;
}

/** 뒤판(불투명 void)과 얇은 윗선. */
function plate(g, x, y, w, h, alpha = 0.9, edge = PAL[3]) {
  g.globalAlpha = alpha;
  g.fillStyle = PAL[0];
  g.fillRect(x, y, w, h);
  g.globalAlpha = 1;
  if (edge != null) { g.fillStyle = edge; g.fillRect(x, y, w, 1); }
}

/**
 * 열기 띠. v = { heatTable, heatShown, heatBase(잔열), reduceFx, t, nextHeat:{min,max}|null, locked, selInst, hoverInst, oddsOf }.
 * 칸 1..10 이 열기 1..10: 열기 이하 칸이 켜지고(단계색), 턴 시작부터 있던 잔열 칸은 어두운 점무늬. 발광은 현재 칸 1개만.
 */
export function drawHeatGauge(g, v, hot) {
  const S = HEAT_STRIP;
  const rows = gaugeRows(v.heatTable);
  const heat = Math.max(0, Math.min(10, Math.round(v.heatShown)));
  const base = Math.max(0, Math.min(heat, v.heatBase || 0));
  const cur = rows[heat];
  const st = cur.stage;
  const toss = tossPct(v);
  const pct = toss ? toss.pct : cur.bust;
  const pst = bustStage(pct);
  plate(g, S.x, S.y, S.w, S.h, 0.9);
  // 위 줄: 열기 배지 + 배수(큰 숫자 ①) · 터짐%(큰 숫자 ②)
  drawText(g, '열기 · 배수', S.x + 5, S.y + 4, { font: 'sm', color: C.mauve_2 });
  drawHeatBadge(g, S.x + 5, S.y + 15, 'lg', heat, { t: v.t, reduce: v.reduceFx });
  drawTextScaled(g, multText(cur.mult), S.x + 33, S.y + 13, 2, { font: 'lg', color: TEXT[st] });
  const cap = toss ? `이번 토스 터짐${toss.approx ? ' 약' : ''}` : '이 열기 터짐';
  drawText(g, cap, S.x + S.w - 5, S.y + 4, { font: 'sm', align: 'right', color: C.mauve_2 });
  drawTextScaled(g, `${pct}%`, S.x + S.w - 5, S.y + 13, 2, { font: 'lg', color: TEXT[pst], align: 'right' });
  // 아래 줄: 10칸
  const pulse = v.reduceFx ? 1 : 0.7 + 0.3 * Math.sin(v.t / 8);
  for (let k = 1; k <= 10; k++) {
    const x = heatCellX(k);
    const y = S.cellY;
    const lit = k <= heat;
    const resid = lit && k <= base;
    const cs = rows[k].stage;
    g.fillStyle = lit ? (resid ? DARK[cs] : FILL[cs]) : PAL[3];
    g.fillRect(x, y, S.cellW, S.cellH);
    if (lit && !resid) { g.fillStyle = PAL[31]; g.globalAlpha = 0.25; g.fillRect(x + 1, y + 1, S.cellW - 2, 2); g.globalAlpha = 1; }
    if (resid) { g.fillStyle = PAL[0]; for (let i = 0; i < S.cellW; i += 2) g.fillRect(x + i, y + 3 + (i & 2) / 2, 1, 1); } // 잔열: 점무늬
    if (k === heat) { g.fillStyle = PAL[31]; g.globalAlpha = 0.6 + 0.4 * pulse; g.fillRect(x - 1, y - 1, S.cellW + 2, 1); g.fillRect(x - 1, y + S.cellH, S.cellW + 2, 1); g.fillRect(x - 1, y, 1, S.cellH); g.fillRect(x + S.cellW, y, 1, S.cellH); g.globalAlpha = 1; } // 발광 1개
  }
  // 다음 던지기로 늘어날 칸(점선 외곽): 선택한 코인의 면별 최종 열기 범위
  const nx = v.nextHeat;
  if (nx && !v.locked && (v.reduceFx || Math.floor(v.t / 15) % 2 === 0)) {
    for (let k = heat + 1; k <= Math.min(10, nx.max); k++) {
      const x = heatCellX(k);
      g.fillStyle = k <= nx.min ? PAL[31] : PAL[29];
      for (let i = 0; i < S.cellW; i += 2) { g.fillRect(x + i, S.cellY, 1, 1); g.fillRect(x + i, S.cellY + S.cellH - 1, 1, 1); }
      for (let i = 0; i < S.cellH; i += 2) { g.fillRect(x, S.cellY + i, 1, 1); g.fillRect(x + S.cellW - 1, S.cellY + i, 1, 1); }
    }
  }
  hot.push({ ...touchRect(heatStripRect()), x: S.x, w: S.w, kind: 'gauge' });
}

/** 판 아래 정산 알약(왼쪽 3px 단계색 바): "피해 24 · 방어 6 · ×1.6" — 숫자는 lg, 라벨은 sm. 판이 비면 한 줄 안내. */
export function drawSettleLine(g, v, hot, { x = TABLE_PANEL.x, y = 236 } = {}) {
  const pv = v.previewShown;
  const rows = gaugeRows(v.heatTable);
  const heat = Math.max(0, Math.min(10, Math.round(v.heatShown)));
  const st = rows[heat].stage;
  const H = 18;
  const parts = []; // { label, num, color }
  const empty = v.disp.table.length === 0;
  if (!empty) {
    if (pv.damage > 0) parts.push({ label: '피해', num: `${Math.round(pv.damage)}`, color: C.orange_3 });
    if (pv.block > 0) parts.push({ label: '방어', num: `${Math.round(pv.block)}`, color: C.cyan_3 });
    if (pv.heal > 0) parts.push({ label: '회복', num: `${Math.round(pv.heal)}`, color: C.lime_3 });
    parts.push({ label: '', num: multText(rows[heat].mult), color: TEXT[st] });
  }
  let w;
  if (empty) w = measureText('판이 비었어요', 'sm') + 14;
  else w = 8 + parts.reduce((n, p) => n + (p.label ? measureText(p.label, 'sm') + 3 : 0) + measureText(p.num, 'lg'), 0) + (parts.length - 1) * 11 + 6;
  plate(g, x, y, w, H, 0.9, null);
  g.fillStyle = empty ? PAL[29] : FILL[st];
  g.fillRect(x, y, 3, H);
  let cx = x + 8;
  if (empty) drawText(g, '판이 비었어요', cx, y + 4, { font: 'sm', color: C.mauve_2 });
  else {
    parts.forEach((p, i) => {
      if (i) { drawText(g, '·', cx + 3, y + 3, { font: 'lg', color: C.mauve_1 }); cx += 11; }
      if (p.label) { drawText(g, p.label, cx, y + 5, { font: 'sm', color: C.mauve_2 }); cx += measureText(p.label, 'sm') + 3; }
      drawText(g, p.num, cx, y + 1, { font: 'lg', color: p.color });
      cx += measureText(p.num, 'lg');
    });
  }
  hot.push({ x, y: y - 1, w, h: H + 2, kind: 'settleLine' });
  return { x, w };
}

/** 주머니 버튼(왼쪽 아래): 중립 프레임(midnight + mauve_1). 더미 숫자는 보이지 않는다. */
export function drawPouchButton(g, v, hot) {
  const r = DRAW_PILE;
  const hov = v.hover && v.hover.kind === 'pile';
  g.fillStyle = hov ? PAL[2] : PAL[1];
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = hov ? PAL[30] : PAL[29];
  g.fillRect(r.x, r.y, r.w, 1); g.fillRect(r.x, r.y + r.h - 1, r.w, 1); g.fillRect(r.x, r.y, 1, r.h); g.fillRect(r.x + r.w - 1, r.y, 1, r.h);
  drawIcon(g, 'icon_res_pouch', r.x + 3, r.y + 2);
  drawText(g, '주머니', r.x + 21, r.y + 4, { font: 'sm', color: hov ? C.white : C.mauve_2 });
  hot.push({ ...touchRect(r, 36), kind: 'pile', pile: 'draw' });
}
