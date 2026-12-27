// PX3 공용: trip32 램프(숫자), 도형 헬퍼. 화면 좌표는 640×360 픽셀, plan 은 비율을 쓰므로 fx/fy 로 변환한다.
export const W = 640, H = 360;
export const fx = (x) => x / W;
export const fy = (y) => y / H;

const h = (s) => parseInt(s, 16);
export const PAL = '05030f 120a2a 1d1446 2a1f6b 3b2d8f 4a1a5c 2b0f3a 7a1f6e c92c9a ff4fd8 ffa6ec 0f5a7a 1aa0c8 34f0ff 9af6ff 2a6a1f 5fbf1e a4f52a d9ff85 7a4fe0 a673ff cfb5ff 8a2a1a e0501e ff8a3a ffc48a d9a01a ffe03a fff7b0 5a5478 9a93b8 f2eefa'.split(' ').map(h);
const P = (...i) => i.map((k) => PAL[k]);

export const RAMPS = {
  bg: P(0, 1, 2, 3, 4),
  magenta: P(5, 7, 8, 9, 10),
  cyan: P(6, 11, 12, 13, 14),
  lime: P(6, 15, 16, 17, 18),
  violet: P(6, 4, 19, 20, 21),
  orange: P(5, 22, 23, 24, 25),
  yellow: P(22, 26, 27, 28),
  mauve: P(6, 29, 30, 31),
};

/** 중심 (cx,cy) 에서 각 ang(도) 방향, 반지름 r0..r1, 반각 half(도)의 쐐기/꽃잎 윤곽(비율 좌표). tipR: 바깥 끝을 뾰족/둥글게 하는 비율 */
export function wedge(cx, cy, r0, r1, ang, half, o = {}) {
  const pts = [];
  const n = o.n || 4;
  const a0 = ((ang - half) * Math.PI) / 180, a1 = ((ang + half) * Math.PI) / 180;
  const inner = o.inner ?? half;
  const ia0 = ((ang - inner) * Math.PI) / 180, ia1 = ((ang + inner) * Math.PI) / 180;
  for (let k = 0; k <= n; k++) { const a = ia0 + ((ia1 - ia0) * k) / n; pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  if (o.round) {
    // 바깥 둥근 끝
    const m = 6;
    for (let k = 0; k <= m; k++) { const a = a1 + ((a0 - a1) * k) / m; const rr = r1 - (o.round) * (1 - Math.cos(((k / m - 0.5) * Math.PI))) ; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  } else {
    pts.push([cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1]);
    if (o.tip) pts.push([cx + Math.cos((a0 + a1) / 2) * (r1 + o.tip), cy + Math.sin((a0 + a1) / 2) * (r1 + o.tip)]);
    pts.push([cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1]);
  }
  return pts.map(([x, y]) => [fx(x), fy(y)]);
}

/** 중심 cx,cy 반지름 r 의 원 박스 */
export const disc = (cx, cy, r, ry = r) => ({ box: [fx(cx - r), fy(cy - ry), fx(2 * r), fy(2 * ry)], kind: 'ellipse' });
export const rect = (x, y, w, h2) => ({ box: [fx(x), fy(y), fx(w), fy(h2)] });
export const poly = (pts) => ({ outline: pts.map(([x, y]) => [fx(x), fy(y)]) });

/** 시드 난수(mulberry32) */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 나선 팔(윤곽): r0→r1 으로 나가며 각이 turns 바퀴 돌고 폭이 w0→w1(px). */
export function spiralArm(cx, cy, a0, r0, r1, turns, w0, w1, n = 28) {
  const L = [], R = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, r = r0 + (r1 - r0) * t, a = ((a0 + turns * 360 * t) * Math.PI) / 180;
    const w = (w0 + (w1 - w0) * t) / 2 / Math.max(r, 1); // 반폭을 각도로
    L.push([cx + Math.cos(a - w) * r, cy + Math.sin(a - w) * r]);
    R.push([cx + Math.cos(a + w) * r, cy + Math.sin(a + w) * r]);
  }
  return [...L, ...R.reverse()].map(([x, y]) => [fx(x), fy(y)]);
}

/** 버섯 윤곽 묶음. base=발 y, h=전체 높이, w=갓 폭, lean=기울기 px. 반환 { stem, cap, gills, spots:[{x,y,r}] } (비율 좌표). */
export function mushroom(x, base, h, w, lean = 0, r = Math.random) {
  const capH = Math.max(8, h * 0.42), topY = base - h, capB = topY + capH * 0.78;
  const sw = Math.max(3, w * 0.14);
  const bx = x - lean * 0.2, tx = x + lean;
  const stem = [[bx - sw * 1.3, base], [tx - sw * 0.8, capB], [tx + sw * 0.8, capB], [bx + sw * 1.3, base]];
  const cap = [];
  const N = 14;
  for (let k = 0; k <= N; k++) {
    const a = Math.PI + (Math.PI * k) / N; // 왼→오 윗호
    cap.push([tx + Math.cos(a) * (w / 2), capB + Math.sin(a) * capH * 0.78 + (Math.abs(Math.cos(a)) > 0.9 ? 1 : 0)]);
  }
  cap.push([tx + w * 0.4, capB + capH * 0.2], [tx - w * 0.4, capB + capH * 0.2]);
  const gills = [[tx - w * 0.48, capB - 1], [tx + w * 0.48, capB - 1], [tx + w * 0.38, capB + capH * 0.22], [tx - w * 0.38, capB + capH * 0.22]];
  const spots = [];
  const ns = Math.max(2, Math.round(w / 22));
  for (let k = 0; k < ns; k++) spots.push({ x: tx + (r() - 0.5) * w * 0.62, y: capB - capH * (0.2 + r() * 0.4), r: 1.6 + r() * Math.max(1, w / 24) });
  return { stem: stem.map(([a, b]) => [fx(a), fy(b)]), cap: cap.map(([a, b]) => [fx(a), fy(b)]), gills: gills.map(([a, b]) => [fx(a), fy(b)]), spots };
}
