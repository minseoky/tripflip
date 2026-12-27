// 노드 맵 배경 4종(막별 전투 배경과 같은 세계의 밝기를 낮춘 변주). far = sky+bg3+bg2(불투명), mid = bg1(세로 360 주기 타일 → 가장자리를 건드리지 않는다).
// 가운데 열(x 192~440)에 노드 아이콘이 얹히므로 대비는 낮게, 모티프는 크게.
import { RAMPS, wedge, disc, rect, poly, rng, mushroom, spiralArm } from '../lib.js';

const BASE_PLANES = (v) => [
  { name: 'play', depth: 0, value: [8, 30] },
  { name: 'bg1', depth: 0.3, value: [8, 36] },
  { name: 'bg2', depth: 0.6, value: [8, 36] },
  { name: 'bg3', depth: 0.9, value: [8, 44] },
  { name: 'sky', depth: 1, value: [4, 24] },
];

function stars(add, r, n, tones, avoid) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * 630 + 4), y = Math.floor(r() * 340 + 8);
    if (avoid && avoid(x, y)) continue;
    add({ id: `st${i}`, plane: 'sky', shape: rect(x, y, 2, 2), material: { ramp: tones[i % tones.length], body: 1 } });
  }
}

function plan(shapes, o) {
  return {
    version: 1, size: [640, 360], seed: o.seed || 5, tones: 'local',
    palette: { colors: [], ramps: { ...RAMPS, sky: o.sky, ...(o.ramps || {}) } },
    planes: BASE_PLANES(),
    shapes,
    light: {
      key: o.key,
      fill: { near: 0.34, far: 0.4 },
      haze: { color: o.haze, from: 0.05, to: 0.3 },
      lamps: o.lamps || [],
      mirrors: [],
    },
    motion: [], regions: [],
    envPatch: { fog: { layers: { bg1: { amount: 0.08 }, bg2: { amount: 0.2 }, bg3: { amount: 0.32 } } } },
    ...(o.extra ? { extra: o.extra } : {}),
  };
}

// ───────── 1막: 용해하는 버섯 달 ─────────
export function mapAct1() {
  const S = [], add = (s) => S.push(s), r = rng(101);
  add({ id: 'sky', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'sky', body: 2 } });
  stars(add, r, 70, [[0x7a4fe0, 0xcfb5ff], [0xa673ff, 0xcfb5ff], [0x1aa0c8, 0x9af6ff]], (x, y) => Math.hypot(x - 330, y - 120) < 120);
  // 달: 후광 + 원반 + 흘러내리는 방울 4줄
  const MX = 330, MY = 128;
  add({ id: 'halo', plane: 'bg3', shape: disc(MX, MY, 138), form: { kind: 'flat' }, material: { ramp: 'violet', body: 0, cast: 'none' } });
  add({ id: 'halo2', plane: 'bg3', shape: disc(MX, MY, 118), form: { kind: 'flat' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  add({ id: 'moon', plane: 'bg3', shape: disc(MX, MY, 104), form: { kind: 'round', of: 'sphere', bands: 6 }, material: { ramp: 'magenta', body: 3, cast: 'none' } });
  // 흘러내리는 방울: 달 아랫가장자리에서 가늘게 4줄(끝에 둥근 방울)
  for (const [k, [dx, len, w]] of [[-58, 70, 7], [-22, 118, 8], [20, 90, 9], [58, 58, 6]].entries()) {
    const top = MY + Math.sqrt(104 * 104 - dx * dx) - 10, bot = top + len;
    add({ id: `drip${k}`, plane: 'bg3', shape: poly([[MX + dx - w / 2, top], [MX + dx + w / 2, top], [MX + dx + w / 2 - 1.5, bot - 10], [MX + dx + w * 0.8, bot - 4], [MX + dx, bot + 5], [MX + dx - w * 0.8, bot - 4], [MX + dx - w / 2 + 1.5, bot - 10]]),
      form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'magenta', body: 2, cast: 'none' } });
  }
  for (const [x, y, rr] of [[298, 100, 15], [358, 150, 11], [314, 164, 8], [372, 98, 6], [292, 140, 5]]) {
    add({ id: `crater${x}`, plane: 'bg3', shape: disc(x, y, rr), form: { kind: 'round', of: 'dome' }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  }
  // 버섯 숲(두 줄)
  const row = (n, base, hMin, hMax, wMin, wMax, plane, seed, bodies) => {
    const rr = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (640 / n) + (rr() - 0.5) * 24, h = hMin + rr() * (hMax - hMin), w = wMin + rr() * (wMax - wMin);
      const m = mushroom(x, base, h, w, (rr() - 0.5) * 8, rr);
      add({ id: `${plane}${seed}s${i}`, plane, shape: { outline: m.stem }, form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'bg', body: 2, cast: 'none' } });
      add({ id: `${plane}${seed}c${i}`, plane, shape: { outline: m.cap }, form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: ['violet', 'magenta'][i % 2], body: bodies, cast: 'none' } });
    }
  };
  row(9, 318, 46, 100, 36, 62, 'bg2', 7, 1);
  add({ id: 'ground', plane: 'bg2', shape: poly([[0, 312], [110, 306], [250, 314], [390, 308], [520, 315], [640, 309], [640, 360], [0, 360]]), form: { kind: 'flat' }, material: { ramp: 'bg', body: 0, cast: 'none' } });
  // mid(타일): 떠다니는 작은 버섯과 포자
  const rm = rng(55);
  for (let i = 0; i < 9; i++) {
    const x = 40 + ((i * 73 + rm() * 40) % 560), y = 40 + i * 33 + rm() * 10;
    const m = mushroom(x, y + 20, 20 + rm() * 10, 14 + rm() * 8, 2, rm);
    add({ id: `fm${i}s`, plane: 'bg1', shape: { outline: m.stem }, form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
    add({ id: `fm${i}c`, plane: 'bg1', shape: { outline: m.cap }, form: { kind: 'round', of: 'dome' }, material: { ramp: i % 3 ? 'magenta' : 'cyan', body: 1, cast: 'none' } });
  }
  for (let i = 0; i < 14; i++) add({ id: `sp${i}`, plane: 'bg1', shape: disc(20 + rm() * 600, 20 + rm() * 320, 2), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'lime', body: 3, emis: 100, cast: 'none' } });
  return plan(S, {
    sky: [0x120a2a, 0x1d1446, 0x2a1f6b, 0x3b2d8f, 0x4a2a8a],
    key: { azimuth: 100, elevation: 45, behind: false, color: 0xe8d0ff, intensity: 1.0 },
    haze: 0x2a1f6b, lamps: [{ x: 0.52, y: 0.36, plane: 'bg3', color: 0xff4fd8, radius: 0.5 }],
  });
}

// ───────── 2막: 만화경 사막 ─────────
export function mapAct2() {
  const S = [], add = (s) => S.push(s), r = rng(202);
  add({ id: 'sky', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'sky', body: 2 } });
  stars(add, r, 56, [[0xd9a01a, 0xffe03a], [0xff8a3a, 0xffc48a], [0x1aa0c8, 0x9af6ff]], (x, y) => Math.hypot(x - 320, y - 120) < 130);
  const KX = 320, KY = 126;
  // 만화경 원: 12겹 꽃잎(주황/노랑) + 원반 + 보조 시안 점
  add({ id: 'kRing', plane: 'bg3', shape: disc(KX, KY, 150), form: { kind: 'flat' }, material: { ramp: 'orange', body: 0, cast: 'none' } });
  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    add({ id: `kp${i}`, plane: 'bg3', shape: { outline: wedge(KX, KY, 40, 140, a, 12.5, { inner: 3.5, tip: 6 }) },
      form: { kind: 'relief' }, material: { ramp: i % 2 ? 'orange' : 'yellow', body: i % 2 ? 2 : 1, cast: 'none' } });
    add({ id: `kq${i}`, plane: 'bg3', shape: { outline: wedge(KX, KY, 30, 92, a + 15, 6, { inner: 2.5, round: 8 }) },
      form: { kind: 'relief' }, material: { ramp: 'magenta', body: 2, cast: 'none' } });
  }
  for (let i = 0; i < 36; i++) {
    const a = i * 10;
    add({ id: `kt${i}`, plane: 'bg3', shape: { outline: wedge(KX, KY, 138, 152, a, 3.6, { inner: 3.6, tip: 7 }) }, form: { kind: 'relief' }, material: { ramp: i % 2 ? 'violet' : 'magenta', body: 2, cast: 'none' } });
  }
  add({ id: 'kCore', plane: 'bg3', shape: disc(KX, KY, 38), form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: 'orange', body: 1, cast: 'none' } });
  add({ id: 'kEye', plane: 'bg3', shape: disc(KX, KY, 15), form: { kind: 'round', of: 'sphere' }, material: { ramp: 'cyan', body: 1, cast: 'none' } });
  for (let i = 0; i < 6; i++) {
    const a = ((i * 60 + 30) * Math.PI) / 180;
    add({ id: `kc${i}`, plane: 'bg3', shape: disc(KX + Math.cos(a) * 118, KY + Math.sin(a) * 118, 4), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'cyan', body: 3, emis: 100, cast: 'none' } });
  }
  // 6겹 모래 언덕(전경으로 갈수록 어둡고 낮다)
  const dune = (id, plane, base, amp, ph, ramp, body) => {
    const pts = [];
    for (let x = 0; x <= 640; x += 16) pts.push([x, base - amp * (0.5 + 0.5 * Math.sin((x / 640) * Math.PI * 2 * 1.5 + ph)) - amp * 0.3 * Math.sin((x / 640) * Math.PI * 6 + ph * 2)]);
    pts.push([640, 360], [0, 360]);
    add({ id, plane, shape: poly(pts), form: { kind: 'plane', pitch: 62 }, material: { ramp, body, cast: 'none' } });
  };
  dune('d1', 'bg3', 286, 30, 0.4, 'orange', 2);
  dune('d2', 'bg2', 312, 26, 1.7, 'magenta', 1);
  dune('d3', 'bg2', 334, 20, 3.1, 'violet', 0);
  // mid(타일): 떠다니는 유리 파편·모래 구슬
  const rm = rng(66);
  for (let i = 0; i < 10; i++) {
    const x = 36 + rm() * 560, y = 36 + i * 32 + rm() * 8, s = 9 + rm() * 9, a = rm() * 3;
    add({ id: `gs${i}`, plane: 'bg1', shape: poly([[x, y - s], [x + s * 0.6, y], [x, y + s * 1.2], [x - s * 0.55, y + 2]].map(([px, py]) => [x + (px - x) * Math.cos(a) - (py - y) * Math.sin(a), y + (px - x) * Math.sin(a) + (py - y) * Math.cos(a)])),
      form: { kind: 'relief' }, material: { ramp: i % 3 ? 'orange' : 'cyan', body: 1, cast: 'none' } });
  }
  for (let i = 0; i < 12; i++) add({ id: `ms${i}`, plane: 'bg1', shape: disc(14 + rm() * 610, 14 + rm() * 330, 2), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'yellow', body: 2, emis: 100, cast: 'none' } });
  return plan(S, {
    sky: [0x120a2a, 0x2b0f3a, 0x4a1a5c, 0x6a2050, 0x8a2a3a],
    key: { azimuth: 80, elevation: 38, behind: false, color: 0xffd8a0, intensity: 1.05 },
    haze: 0x4a1a5c, lamps: [{ x: 0.5, y: 0.35, plane: 'bg3', color: 0xff8a3a, radius: 0.5 }],
  });
}

// ───────── 3막: 글리치 성당 ─────────
export function mapAct3() {
  const S = [], add = (s) => S.push(s), r = rng(303);
  add({ id: 'sky', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'sky', body: 2 } });
  const RX = 330, RY = 132;
  // 스캔라인 벽: 가로 띠
  for (let i = 0; i < 12; i++) add({ id: `scan${i}`, plane: 'sky', shape: rect(0, 10 + i * 30, 640, 8 + (i % 3) * 2), form: { kind: 'flat' }, material: { ramp: 'bg', body: 3 } });
  // 장미창: 12겹 유리 조각 + 눈알 중심
  add({ id: 'rRim', plane: 'bg3', shape: disc(RX, RY, 124), form: { kind: 'flat' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    add({ id: `rg${i}`, plane: 'bg3', shape: { outline: wedge(RX, RY, 30, 112, a, 13.5, { inner: 6 }) }, form: { kind: 'relief' },
      material: { ramp: ['cyan', 'lime', 'magenta'][i % 3], body: 1, cast: 'none' } });
    add({ id: `rh${i}`, plane: 'bg3', shape: { outline: wedge(RX, RY, 64, 104, a + 15, 6, { inner: 3, round: 6 }) }, form: { kind: 'relief' },
      material: { ramp: ['lime', 'magenta', 'cyan'][i % 3], body: 1, cast: 'none' } });
  }
  add({ id: 'rCore', plane: 'bg3', shape: disc(RX, RY, 28), form: { kind: 'round', of: 'dome' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  add({ id: 'rEye', plane: 'bg3', shape: disc(RX, RY, 13), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'cyan', body: 3, emis: 100, cast: 'none' } });
  add({ id: 'rPupil', plane: 'bg3', shape: disc(RX, RY, 5), form: { kind: 'flat' }, material: { ramp: 'bg', body: 0, cast: 'none' } });
  // 랜싯(뾰족 아치) 창 2: 장미창 양옆
  for (const [x, rp] of [[168, 'cyan'], [492, 'magenta']]) {
    add({ id: `lanc${x}`, plane: 'bg3', shape: poly([[x - 24, 318], [x - 24, 232], [x - 14, 200], [x, 182], [x + 14, 200], [x + 24, 232], [x + 24, 318]]), form: { kind: 'round', of: 'dome', bands: 3 }, material: { ramp: rp, body: 1, cast: 'none' } });
    add({ id: `lancM${x}`, plane: 'bg3', shape: rect(x - 2, 190, 4, 128), form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  }
  // 기둥 실루엣(bg2): 좌우 3쌍, 랜싯 창
  for (const [x, w] of [[20, 44], [80, 26], [560, 26], [620, 44]]) {
    add({ id: `col${x}`, plane: 'bg2', shape: rect(x - w / 2, 0, w, 360), form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'bg', body: 2, cast: 'none' } });
    add({ id: `cap${x}`, plane: 'bg2', shape: rect(x - w / 2 - 4, 308, w + 8, 10), form: { kind: 'flat' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  }
  add({ id: 'floor', plane: 'bg2', shape: rect(0, 326, 640, 34), form: { kind: 'plane', pitch: 70, horizon: 0.9 }, material: { ramp: 'bg', body: 1, cast: 'none', pattern: { kind: 'tiles', cell: 0.08 } } });
  // mid(타일): 떠다니는 깨진 유리 + 글리치 블록
  const rm = rng(77);
  for (let i = 0; i < 11; i++) {
    const x = 30 + rm() * 560, y = 30 + i * 29 + rm() * 8, w = 10 + rm() * 22, h = 4 + rm() * 8;
    add({ id: `gl${i}`, plane: 'bg1', shape: rect(x, y, w, h), form: { kind: 'flat' }, material: { ramp: ['cyan', 'lime', 'magenta'][i % 3], body: 2, cast: 'none' } });
    add({ id: `gk${i}`, plane: 'bg1', shape: poly([[x + w + 6, y - 4], [x + w + 16, y + 3], [x + w + 8, y + 12]]), form: { kind: 'relief' }, material: { ramp: ['magenta', 'cyan', 'lime'][i % 3], body: 1, cast: 'none' } });
  }
  return plan(S, {
    sky: [0x05030f, 0x0a0a22, 0x120a2a, 0x1d1446, 0x0f2a5a],
    ramps: {},
    key: { azimuth: 90, elevation: 42, behind: false, color: 0xc8f0ff, intensity: 1.05 },
    haze: 0x0f3a5a, lamps: [{ x: 0.51, y: 0.37, plane: 'bg3', color: 0x34f0ff, radius: 0.45 }],
  });
}

// ───────── 최종: 공허 카지노 ─────────
export function mapFinal() {
  const S = [], add = (s) => S.push(s), r = rng(404);
  add({ id: 'sky', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'sky', body: 2 } });
  stars(add, r, 50, [[0x4a1a5c, 0xff4fd8], [0x3b2d8f, 0xa673ff], [0xd9a01a, 0xffe03a]]);
  // 동심원 룰렛 바닥(원근 타원) — 중앙 아래
  const RX = 330, RY = 250;
  for (let k = 0; k < 7; k++) {
    const rx = 300 - k * 38, ry = rx * 0.34;
    add({ id: `ring${k}`, plane: 'bg3', shape: disc(RX, RY, rx, ry), form: { kind: 'flat' }, material: { ramp: k % 2 ? 'violet' : 'magenta', body: k % 2 ? 1 : 0, cast: 'none' } });
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i * 15) * Math.PI) / 180;
    add({ id: `tick${i}`, plane: 'bg3', shape: disc(RX + Math.cos(a) * 262, RY + Math.sin(a) * 262 * 0.34, 3, 2), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: i % 2 ? 'yellow' : 'magenta', body: 2, emis: 100, cast: 'none' } });
  }
  add({ id: 'hub', plane: 'bg3', shape: disc(RX, RY, 40, 14), form: { kind: 'round', of: 'dome' }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  // 네온 간판 선(위): 가는 가로 띠
  add({ id: 'neonL', plane: 'bg3', shape: rect(60, 46, 520, 3), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'magenta', body: 3, emis: 100, cast: 'none' } });
  add({ id: 'neonL2', plane: 'bg3', shape: rect(120, 54, 400, 2), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'violet', body: 3, emis: 90, cast: 'none' } });
  // 떠 있는 카드·칩(bg2)
  const rr = rng(9);
  for (let i = 0; i < 7; i++) {
    const x = 40 + i * 90 + rr() * 30, y = 90 + rr() * 120, w = 22 + rr() * 8, h = 32 + rr() * 8, a = (rr() - 0.5) * 0.7;
    const c = Math.cos(a), s = Math.sin(a), cx = x + w / 2, cy = y + h / 2;
    const P = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]);
    add({ id: `card${i}`, plane: 'bg2', shape: poly(P), form: { kind: 'relief' }, material: { ramp: i % 2 ? 'violet' : 'magenta', body: 1, cast: 'none' } });
  }
  // mid(타일): 칩과 별 조각
  const rm = rng(88);
  for (let i = 0; i < 12; i++) {
    const x = 30 + rm() * 580, y = 28 + i * 28 + rm() * 8, rad = 7 + rm() * 6;
    add({ id: `chip${i}`, plane: 'bg1', shape: disc(x, y, rad, rad * 0.7), form: { kind: 'round', of: 'dome' }, material: { ramp: ['yellow', 'magenta', 'cyan'][i % 3], body: 1, cast: 'none' } });
    add({ id: `chipc${i}`, plane: 'bg1', shape: disc(x, y - 1, rad * 0.45, rad * 0.3), form: { kind: 'flat' }, material: { ramp: 'bg', body: 1, cast: 'none' } });
  }
  return plan(S, {
    sky: [0x05030f, 0x07040f, 0x0a0618, 0x120a2a, 0x2b0f3a],
    key: { azimuth: 90, elevation: 40, behind: false, color: 0xffc8f0, intensity: 1.0 },
    haze: 0x2b0f3a, lamps: [{ x: 0.52, y: 0.69, plane: 'bg3', color: 0xff4fd8, radius: 0.45 }],
  });
}
