// 전투 화면 공용 그리기 도구(정수 좌표·trip32 팔레트만).
import { drawPanel, drawAsset } from '../gfx/sprites.js';
import { drawText, PAL, C } from '../text.js';

/** 1px 테두리 사각형. */
export function strokeRect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x, y, 1, h);
  g.fillRect(x + w - 1, y, 1, h);
}

/** 정수 브레젠험 선(1px). */
export function pxLine(g, x0, y0, x1, y1, color) {
  g.fillStyle = color;
  let dx = Math.abs(x1 - x0);
  const sx = x0 < x1 ? 1 : -1;
  let dy = -Math.abs(y1 - y0);
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let n = 0; n < 400; n++) {
    g.fillRect(x, y, 1, 1);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  void dx; void dy;
}

/** 채운 픽셀 타원. */
export function fillEllipse(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.5) * (ry + 0.5)))));
    g.fillRect(cx - half, cy + j, half * 2 + 1, 1);
  }
}

/**
 * 막대(ui_bar_* 9-slice). kind = hp|block|mojo|luck|trip. frac 0~1. ghost = 잔상 비율(체력 감소 시 천천히 따라옴).
 * 채움은 clip 으로 자른다(9-slice 를 억지로 늘리지 않는다).
 */
export function drawBar(g, kind, x, y, w, h, frac, { ghost = null, ghostColor = PAL[24] } = {}) {
  const id = `ui_bar_${kind}`;
  drawPanel(g, id, x, y, w, h, { frame: 0, slice: 3 });
  const inner = Math.max(0, w - 2);
  const gf = ghost == null ? 0 : Math.max(0, Math.min(1, ghost));
  const f = Math.max(0, Math.min(1, frac));
  if (gf > f) {
    g.fillStyle = ghostColor;
    g.fillRect(x + 1 + Math.round(inner * f), y + 1, Math.round(inner * gf) - Math.round(inner * f), Math.max(1, h - 2));
  }
  const fw = Math.round(inner * f);
  if (fw > 0) {
    g.save();
    g.beginPath();
    g.rect(x + 1, y, fw, h);
    g.clip();
    drawPanel(g, id, x, y, w, h, { frame: 1, slice: 3 });
    g.restore();
  }
}

/** 외곽선 글자(가독성 우선: 숫자 팝업·의도 숫자). */
export function outlined(g, text, x, y, o = {}) {
  return drawText(g, text, x, y, { font: 'md', color: C.white, outline: C.void, ...o });
}

/** 면 색(앞 orange_3 / 뒤 cyan_3 / 에지 yellow_3). */
export const FACE_COL = Object.freeze({ H: PAL[24], T: PAL[13], E: PAL[27] });
export const FACE_ICON = Object.freeze({ H: 'icon_face_h', T: 'icon_face_t', E: 'icon_face_e' });

/** 알약 배경(ui_badge_pill 9-slice) 위 텍스트. */
export function pill(g, text, cx, y, { font = 'sm', color = C.yellow_3, frame = 0, minW = 24, padX = 6 } = {}, measure) {
  const tw = measure ? measure(text, font) : text.length * 6;
  const w = Math.max(minW, tw + padX * 2);
  drawPanel(g, 'ui_badge_pill', cx - (w >> 1), y, w, 16, { frame, slice: 5 });
  drawText(g, text, cx, y + 3, { font, align: 'center', color });
  return w;
}

export { drawAsset };
