// 결과 화면 '자세히'(RS1): 코인별 토스 횟수 상위 · 최종 주머니 격자 · 유물 전체 이름 · 누적 피해/방어. 점수 패널 자리를 덮는다(패인 패널과 같은 자리).
import { drawPanel } from '../gfx/sprites.js';
import { drawMiniCoin } from '../gfx/coins.js';
import { drawText, wrapText, PAL, C } from '../text.js';
import { fmtNum } from '../meta/model.js';

const GRID = { x: 400, y: 86, cell: 22, cols: 10, rows: 3 };

/** 주머니 격자 칸 사각형 [{ x, y, w, h, coin }] — 그리기와 툴팁이 같은 자리를 쓴다. */
export function pouchCells(detail) {
  const max = GRID.cols * GRID.rows;
  return detail.pouch.slice(0, max).map((coin, i) => ({ x: GRID.x + (i % GRID.cols) * GRID.cell, y: GRID.y + Math.floor(i / GRID.cols) * GRID.cell, w: GRID.cell - 2, h: GRID.cell - 2, coin }));
}

/** detail = resultDetail(...), views = { [coinId]: coinView } */
export function drawDetailPanel(g, detail, views) {
  drawPanel(g, 'ui_frame_act_mauve', 220, 62, 408, 172);
  g.fillStyle = PAL[1];
  g.fillRect(224, 66, 400, 164);
  drawText(g, '코인별 토스', 232, 70, { font: 'md', color: C.yellow_3, shadow: true });
  if (!detail.uses.length) drawText(g, '기록이 없어요.', 232, 88, { font: 'sm', color: C.mauve_1, shadow: true });
  detail.uses.forEach((u, i) => {
    const y = 88 + i * 11;
    drawText(g, u.name, 232, y, { font: 'sm', color: C.white, shadow: true, maxWidth: 110 });
    drawText(g, `${u.n}번`, 358, y, { font: 'sm', align: 'right', color: C.cyan_3, shadow: true });
  });
  if (detail.usesMore > 0) drawText(g, `그 밖에 ${detail.usesMore}종`, 232, 88 + detail.uses.length * 11, { font: 'sm', color: C.mauve_2, shadow: true });
  drawText(g, `최종 주머니 ${detail.pouch.reduce((a, c) => a + c.n, 0)}장`, 400, 70, { font: 'md', color: C.yellow_3, shadow: true });
  const cells = pouchCells(detail);
  for (const c of cells) {
    const v = views[c.coin.id];
    if (v) drawMiniCoin(g, v, c.x, c.y, { rarityMark: false });
    if (c.coin.n > 1) drawText(g, `×${c.coin.n}`, c.x + 17, c.y + 11, { font: 'sm', align: 'right', color: C.yellow_3, shadow: true });
  }
  const hidden = detail.pouch.length - cells.length;
  if (hidden > 0) drawText(g, `외 ${hidden}종`, 620, 70, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
  drawText(g, '유물', 232, 167, { font: 'sm', color: C.mauve_2, shadow: true });
  const rel = wrapText(detail.relics.length ? detail.relics.join(', ') : '없어요', 350, 'sm');
  drawText(g, rel.slice(0, 3).join('\n'), 266, 167, { font: 'sm', color: C.white, shadow: true, lineHeight: 11 });
  g.fillStyle = PAL[3];
  g.fillRect(228, 203, 392, 1);
  drawText(g, `누적 피해 ${fmtNum(detail.damage)}`, 232, 211, { font: 'sm', color: C.orange_3, shadow: true });
  drawText(g, `누적 방어 ${fmtNum(detail.block)}`, 400, 211, { font: 'sm', color: C.cyan_3, shadow: true });
}
