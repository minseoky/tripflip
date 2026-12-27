// 튜토리얼 패널 안에 끼우는 작은 그림들(게임 에셋·막대·글자). 모두 (g, rect) → 그리기. rect = 패널 안 예약 영역.
import { drawIcon } from '../gfx/sprites.js';
import { drawText, C, PAL } from '../text.js';

/** 런 흐름: 노드 아이콘 6개 + 라벨. */
export function drawNodeRow(g, r) {
  const items = [['battle', '전투'], ['elite', '정예'], ['event', '이벤트'], ['shop', '상점'], ['rest', '휴식'], ['boss', '보스']];
  const cell = Math.floor(r.w / items.length);
  items.forEach(([id, label], k) => {
    const cx = r.x + k * cell + (cell >> 1);
    drawIcon(g, `icon_node_${id}`, cx - 8, r.y);
    drawText(g, label, cx, r.y + 20, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
  });
}

/** 앞면·뒷면·가장자리 색·아이콘 범례. */
export function drawFaceKey(g, r) {
  const items = [['icon_face_h', '앞면 주황', C.orange_3], ['icon_face_t', '뒷면 청록', C.cyan_3], ['icon_face_e', '가장자리 노랑', C.yellow_3]];
  const cell = Math.floor(r.w / items.length);
  items.forEach(([icon, label, col], k) => {
    const x = r.x + k * cell;
    drawIcon(g, icon, x, r.y);
    drawText(g, label, x + 19, r.y + 4, { font: 'sm', color: col, shadow: true });
  });
}

/** 행운 막대 둘: 행운 0 vs 현재. */
export function drawLuckBars(g, r, { base, boosted, luck }) {
  const row = (y, label, pct, col) => {
    drawText(g, label, r.x, y, { font: 'sm', color: C.mauve_2, shadow: true });
    const bx = r.x + 64; const bw = r.w - 64 - 34;
    g.fillStyle = PAL[0]; g.fillRect(bx - 1, y - 1, bw + 2, 10);
    g.fillStyle = PAL[3]; g.fillRect(bx, y, bw, 8);
    g.fillStyle = col; g.fillRect(bx, y, Math.round((bw * pct) / 100), 8);
    drawText(g, `${pct}%`, r.x + r.w, y, { font: 'sm', align: 'right', color: C.white, shadow: true });
  };
  row(r.y + 2, '행운 0', base, C.mauve_2);
  row(r.y + 16, `행운 +${luck}`, boosted, C.orange_3);
}

/** 공명: 같은 면 n 연속 아이콘 + 보너스 글자. */
export function drawStreakRow(g, r, n = 3) {
  for (let k = 0; k < n; k++) drawIcon(g, 'icon_face_h', r.x + k * 20, r.y);
  const label = n >= 4 ? '+2 · 드로우 1 · 모조 +1' : n === 3 ? '+2 · 드로우 1' : '+2';
  drawText(g, `${n}연속 → ${label}`, r.x + n * 20 + 4, r.y + 4, { font: 'sm', color: C.yellow_4, shadow: true });
}

/** 안전선(4) 초과 트립 → 배드 트립 확률 표. */
export function drawTripTable(g, r, safe = 4) {
  const cells = [5, 6, 7, 8];
  const cw = Math.floor(r.w / (cells.length + 1));
  drawText(g, `안전선 ${safe}`, r.x + (cw >> 1), r.y + 2, { font: 'sm', align: 'center', color: C.lime_3, shadow: true });
  drawText(g, '0%', r.x + (cw >> 1), r.y + 14, { font: 'sm', align: 'center', color: C.lime_3, shadow: true });
  cells.forEach((trip, k) => {
    const pct = Math.min(95, (trip - safe) * 20);
    const x = r.x + (k + 1) * cw + (cw >> 1);
    const col = pct >= 60 ? C.magenta_3 : pct >= 40 ? C.orange_3 : C.yellow_3;
    drawText(g, `트립 ${trip}`, x, r.y + 2, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
    drawText(g, `${pct}%`, x, r.y + 14, { font: 'sm', align: 'center', color: col, shadow: true });
  });
}
