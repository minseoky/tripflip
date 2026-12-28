// 전투 HUD v2(REDESIGN §8): 좌측 열기 게이지(10칸, 칸마다 `터짐%·×배수` 라벨), 현재 터질 확률 큰 글씨, "지금 정산하면" 합계, 주머니 버튼.
// 모조 구슬·행운 막대·콜 토글·더미 숫자는 없다. 상단 줄(체력·유물·소모품·메뉴)은 v1 hud.js 의 것을 그대로 쓴다.
import { drawIcon, drawPanel } from '../../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../../text.js';
import { drawHeatBadge } from '../../gfx/heaticon.js';
import { drawTopBar, drawRelicCell } from '../hud.js';
import { DRAW_PILE, touchRect } from '../geom.js';
import { bustStage, multText, gaugeRows } from './model.js';

export { drawTopBar, drawRelicCell };

export const GAUGE2 = Object.freeze({ x: 2, y: 36, w: 8, h: 9, pitch: 11, labelX: 13, rows: 11, hotW: 64 });
export const gaugeRowY = (k) => GAUGE2.y + (10 - k) * GAUGE2.pitch; // k = 열기 0..10(0 은 바닥 줄)
export const GAUGE_BOTTOM = GAUGE2.y + 10 * GAUGE2.pitch + GAUGE2.h; // 마지막 줄 아래

const FILL = [PAL[13], PAL[27], PAL[24], PAL[9]]; // 안전·주의·위험·극한
const DARK = [PAL[11], PAL[26], PAL[22], PAL[7]];
const TEXT = [C.cyan_3, C.yellow_3, C.orange_3, C.magenta_3];
export const stageText = (s) => TEXT[s];
export const stageFill = (s) => FILL[s];

/**
 * 열기 게이지. v = { disp, heatTable(heatView().table), heatShown, heatBase(잔열), reduceFx, t, nextHeat:{min,max}|null, locked }.
 * 칸 1..10 이 열기 1..10. 열기 이하 칸이 켜지고, 턴 시작부터 있던 잔열 칸은 어두운 색. 바닥 줄(열기 0)은 라벨만.
 */
export function drawHeatGauge(g, v, hot) {
  const rows = gaugeRows(v.heatTable);
  const heat = Math.max(0, Math.min(10, Math.round(v.heatShown)));
  const base = Math.max(0, Math.min(heat, v.heatBase || 0));
  g.globalAlpha = 0.5;
  g.fillStyle = PAL[0];
  g.fillRect(GAUGE2.x - 2, GAUGE2.y - 3, GAUGE2.hotW - 4, GAUGE_BOTTOM - GAUGE2.y + 7); // 라벨 가독성 뒤판
  g.globalAlpha = 1;
  const pulse = v.reduceFx ? 1 : 0.7 + 0.3 * Math.sin(v.t / 8);
  for (let k = 0; k <= 10; k++) {
    const r = rows[k];
    const y = gaugeRowY(k);
    const st = r.stage;
    const lit = k > 0 && k <= heat;
    const resid = lit && k <= base;
    if (k > 0) {
      g.fillStyle = PAL[0];
      g.fillRect(GAUGE2.x - 1, y - 1, GAUGE2.w + 2, GAUGE2.h + 2);
      g.fillStyle = lit ? (resid ? DARK[st] : FILL[st]) : PAL[3];
      g.fillRect(GAUGE2.x, y, GAUGE2.w, GAUGE2.h);
      if (lit && !resid) { g.fillStyle = PAL[31]; g.globalAlpha = k === heat ? 0.55 * pulse : 0.25; g.fillRect(GAUGE2.x + 1, y + 1, GAUGE2.w - 2, 2); g.globalAlpha = 1; }
      if (resid) { g.fillStyle = PAL[0]; for (let i = 0; i < GAUGE2.w; i += 2) g.fillRect(GAUGE2.x + i, y + 3 + (i & 2) / 2, 1, 1); } // 잔열: 점무늬
    } else {
      g.fillStyle = PAL[29];
      g.fillRect(GAUGE2.x, y + GAUGE2.h - 2, GAUGE2.w, 1);
    }
    const here = k === heat;
    const fut = k > heat;
    g.globalAlpha = fut ? 0.62 : 1;
    drawText(g, r.label, GAUGE2.labelX, y - 1, { font: 'sm', color: here ? C.white : TEXT[st], outline: PAL[0] });
    g.globalAlpha = 1;
    if (here && k > 0) { g.fillStyle = PAL[31]; g.fillRect(GAUGE2.x - 2, y + 3, 1, 3); } // 현재 칸 표식
    if (here) drawHeatBadge(g, GAUGE2.labelX + measureText(r.label, 'sm') + 3, y - 3, 'sm', k, { t: v.t, reduce: v.reduceFx }); // 현재 열기 배지(칸 옆)
  }
  // 다음 던지기로 늘어날 칸(점선 외곽): 선택한 코인의 면별 최종 열기 범위
  const nx = v.nextHeat;
  if (nx && !v.locked && (v.reduceFx || Math.floor(v.t / 15) % 2 === 0)) {
    for (let k = heat + 1; k <= Math.min(10, nx.max); k++) {
      const y = gaugeRowY(k);
      g.fillStyle = k <= nx.min ? PAL[31] : PAL[29];
      g.fillRect(GAUGE2.x, y, GAUGE2.w, 1); g.fillRect(GAUGE2.x, y + GAUGE2.h - 1, GAUGE2.w, 1);
      g.fillRect(GAUGE2.x, y, 1, GAUGE2.h); g.fillRect(GAUGE2.x + GAUGE2.w - 1, y, 1, GAUGE2.h);
    }
  }
  // 현재 터질 확률 큰 글씨 + 열기·배수
  const cur = rows[heat];
  const st = bustStage(cur.bust);
  const by = GAUGE_BOTTOM + 4;
  // FX29a: 게이지 쪽 확률은 "이 열기에서" 터지는 값 — 작은 속 빈 사각(■ 는 손패 배지)과 작은 글씨. "이번 토스 터짐"(손패 배지·막대)과 다른 말·다른 모양.
  g.fillStyle = TEXT[st];
  g.fillRect(3, by + 2, 5, 1); g.fillRect(3, by + 6, 5, 1); g.fillRect(3, by + 2, 1, 5); g.fillRect(7, by + 2, 1, 5);
  drawText(g, '이 열기에서', 10, by, { font: 'sm', color: C.mauve_2, outline: PAL[0] });
  drawText(g, `터짐 ${cur.bust}%`, 3, by + 11, { font: 'md', color: TEXT[st], outline: PAL[0] });
  drawHeatBadge(g, 3, by + 28, 'lg', heat, { t: v.t, reduce: v.reduceFx }); // 현재 열기: 큰 불꽃 배지 + 배수
  drawText(g, multText(cur.mult), 30, by + 37, { font: 'md', color: TEXT[st], outline: PAL[0] });
  hot.push({ x: 0, y: GAUGE2.y - 4, w: GAUGE2.hotW, h: by + 58 - (GAUGE2.y - 4), kind: 'gauge' });
}

/** 판 아래 합계 한 줄(우측 정렬): "지금 정산하면  피해 24 · 방어 6 · ×1.6" — 배수는 열기와 같은 색. 판이 비면 안내. */
export function drawSettleLine(g, v, hot, { right = 352, y = 236 } = {}) {
  const pv = v.previewShown;
  const rows = gaugeRows(v.heatTable);
  const heat = Math.max(0, Math.min(10, Math.round(v.heatShown)));
  const st = rows[heat].stage;
  const parts = [];
  if (v.disp.table.length === 0) parts.push({ text: '판이 비었어요 — 정산하면 턴이 끝나요', color: C.mauve_2 });
  else {
    parts.push({ text: '지금 정산하면 ', color: C.mauve_2 });
    if (pv.damage > 0) parts.push({ text: `피해 ${Math.round(pv.damage)}`, color: C.orange_3, big: true }, { text: ' · ', color: C.mauve_1, big: true });
    if (pv.block > 0) parts.push({ text: `방어 ${Math.round(pv.block)}`, color: C.cyan_3, big: true }, { text: ' · ', color: C.mauve_1, big: true });
    if (pv.heal > 0) parts.push({ text: `회복 ${Math.round(pv.heal)}`, color: C.lime_3, big: true }, { text: ' · ', color: C.mauve_1, big: true });
    parts.push({ text: multText(rows[heat].mult), color: TEXT[st], big: true });
  }
  // FX29a 위계 ②: 정산 결과 합계(피해·방어·회복·배수)는 큰 글씨(md), 앞 라벨·구분점·빈 판 안내는 작게. 뒤판 + 열기 단계 색 밑줄로 한 덩어리로 보이게.
  const fontOf = (p) => (p.big ? 'md' : 'sm');
  let w = 0;
  for (const p of parts) w += measureText(p.text, fontOf(p));
  let x = right - w;
  if (v.disp.table.length > 0) {
    g.globalAlpha = 0.6; g.fillStyle = PAL[0]; g.fillRect(x - 4, y - 3, w + 8, 16); g.globalAlpha = 1;
    g.fillStyle = TEXT[st]; g.fillRect(x - 4, y + 13, w + 8, 1);
  }
  for (const p of parts) { drawText(g, p.text, x, p.big ? y - 1 : y, { font: fontOf(p), color: p.color, outline: PAL[0] }); x += measureText(p.text, fontOf(p)); }
  hot.push({ x: right - w - 4, y: y - 3, w: w + 8, h: 17, kind: 'settleLine' });
  return { x: right - w, w };
}

/** 주머니 버튼(왼쪽 아래). 더미 숫자는 보이지 않는다. */
export function drawPouchButton(g, v, hot) {
  const r = DRAW_PILE;
  const hov = v.hover && v.hover.kind === 'pile';
  drawPanel(g, 'ui_badge_pill', r.x, r.y, r.w, r.h, { frame: hov ? 1 : 0, slice: 5 });
  drawIcon(g, 'icon_res_pouch', r.x + 3, r.y + 2);
  drawText(g, '주머니', r.x + r.w - 5, r.y + 3, { font: 'sm', align: 'right', color: C.white });
  hot.push({ ...touchRect(r, 36), kind: 'pile', pile: 'draw' });
}
