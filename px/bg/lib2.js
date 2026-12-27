// PX3 보조 도형: 굵은 선, 촉수
import { fx, fy } from './lib.js';

/** 점 열(px) 을 따라 폭이 w0→w1 로 변하는 굵은 선의 윤곽(비율 좌표). */
export function stroke(pts, w0, w1) {
  const L = [], R = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return [...L, ...R.reverse()].map(([x, y]) => [fx(x), fy(y)]);
}

/** 늘어진 촉수 경로: (x0,y0) 에서 아래로 len, 좌우로 sin 물결 amp, 끝은 side 쪽으로 말린다. */
export function tentacle(x0, y0, len, amp, side, phase = 0, n = 22) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = y0 + len * t * (1 - 0.25 * t * t);
    let x = x0 + amp * Math.sin(t * Math.PI * 2 + phase) * (0.3 + t);
    if (t > 0.72) { const u = (t - 0.72) / 0.28; x += side * 7 * u * u; }   // 끝 말림
    pts.push([x, t > 0.8 ? y - (t - 0.8) * len * 0.35 : y]);
  }
  return pts;
}
