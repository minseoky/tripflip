// 계약 §16.2 — 정수 배율·레터박스·DPR·화면↔논리 좌표 변환(순수).
const LOGICAL_W = 640;
const LOGICAL_H = 360;

export function computeViewport(winW, winH, dpr = 1, forcedScale = null) {
  const fit = Math.min((winW * dpr) / LOGICAL_W, (winH * dpr) / LOGICAL_H);
  // forcedScale 이 숫자가 아니거나(예: "auto") fit 을 넘으면 자동 배율
  const scale = forcedScale && forcedScale <= fit ? forcedScale : fit >= 1 ? Math.floor(fit) : fit;
  const canvasW = Math.round(LOGICAL_W * scale);
  const canvasH = Math.round(LOGICAL_H * scale);
  const cssW = canvasW / dpr;
  const cssH = canvasH / dpr;
  return {
    scale,
    canvasW,
    canvasH,
    cssW,
    cssH,
    offsetX: Math.floor((winW - cssW) / 2),
    offsetY: Math.floor((winH - cssH) / 2),
  };
}

export function toLogical(clientX, clientY, vp) {
  const x = Math.floor(((clientX - vp.offsetX) * LOGICAL_W) / vp.cssW);
  const y = Math.floor(((clientY - vp.offsetY) * LOGICAL_H) / vp.cssH);
  if (x < 0 || x >= LOGICAL_W || y < 0 || y >= LOGICAL_H) return null;
  return { x, y };
}

export function toClient(x, y, vp) {
  return {
    clientX: vp.offsetX + (x * vp.cssW) / LOGICAL_W,
    clientY: vp.offsetY + (y * vp.cssH) / LOGICAL_H,
  };
}
