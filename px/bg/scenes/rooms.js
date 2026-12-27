// 실내 2종: 상점 부스(문어 딜러)와 휴식 라운지(별창). 가운데·UI 패널 뒤는 차분하게, 장식은 가장자리·빈틈에.
import { RAMPS, wedge, disc, rect, poly, rng, spiralArm } from '../lib.js';
import { stroke, tentacle } from '../lib2.js';

const PLANES = [
  { name: 'play', depth: 0, value: [8, 36] },
  { name: 'bg1', depth: 0.3, value: [8, 40] },
  { name: 'bg2', depth: 0.6, value: [8, 40] },
  { name: 'bg3', depth: 0.9, value: [8, 44] },
  { name: 'sky', depth: 1, value: [4, 26] },
];

const WOOD = [0x2b0f3a, 0x4a1a5c, 0x6a2a3a, 0x8a2a1a, 0xe0501e];
const BRASS = [0x4a1a5c, 0x8a2a1a, 0xd9a01a, 0xffe03a, 0xfff7b0];

function room(shapes, o) {
  return {
    version: 1, size: [640, 360], seed: o.seed, tones: 'local',
    palette: { colors: [], ramps: { ...RAMPS, wall: o.wall, wood: WOOD, brass: BRASS, ...(o.ramps || {}) } },
    planes: PLANES, shapes,
    light: { key: o.key, fill: o.fill || { near: 0.34, far: 0.4 }, haze: { color: o.haze, from: 0.05, to: 0.3 }, lamps: o.lamps, mirrors: [] },
    motion: [], regions: [],
    envPatch: { fog: { layers: { bg1: { amount: 0.04 }, bg2: { amount: 0.12 }, bg3: { amount: 0.22 } } } },
  };
}

/** 물결치는 세로 줄무늬 윤곽 */
function stripe(x0, w, k, amp = 7) {
  const L = [], R = [];
  for (let y = 0; y <= 360; y += 20) {
    const o = amp * Math.sin(y / 46 + k * 0.9);
    L.push([x0 + o, y]); R.push([x0 + w + o, y]);
  }
  return [...L, ...R.reverse()];
}

// ───────── 상점 부스 ─────────
export function booth() {
  const S = [], add = (s) => S.push(s), r = rng(3030);
  add({ id: 'wall', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'wall', body: 2 } });
  // 벽지: 물결 줄무늬(원통 모양으로 빛을 받는다) + 별 문양
  for (let k = 0; k < 14; k++) {
    add({ id: `wp${k}`, plane: 'bg3', shape: { outline: stripe(k * 48 - 6, 26, k).map(([x, y]) => [x / 640, y / 360]) }, form: { kind: 'round', of: 'cylinder', bands: 3 },
      material: { ramp: k % 2 ? 'violet' : 'bg', body: k % 2 ? 0 : 2, cast: 'none' } });
  }
  const star = (cx, cy, R, id, ramp, body, emis) => {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * Math.PI / 180, rr = i % 2 ? R * 0.45 : R; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    add({ id, plane: 'bg3', shape: poly(pts), form: { kind: 'flat' }, role: 'accent', material: { ramp, body, emis, cast: 'none' } });
  };
  for (let i = 0; i < 10; i++) star(70 + ((i * 97) % 480), 60 + ((i * 53) % 230), 4 + (i % 3), `wst${i}`, i % 2 ? 'cyan' : 'yellow', 2, 95);
  // 딜러 뒤 스포트라이트 원(후광) — 왼쪽 아래 (딜러 스프라이트 x16~144, y158~286)
  add({ id: 'halo', plane: 'bg2', shape: disc(80, 226, 94), form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: 'magenta', body: 0, cast: 'none' } });
  add({ id: 'halo2', plane: 'bg2', shape: disc(80, 226, 72), form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  // 네온 문어 간판(오른쪽 위): 머리 링·눈·말린 다리 8개
  const SX = 566, SY = 108;
  add({ id: 'sgnBack', plane: 'bg2', shape: disc(SX, SY + 6, 62), form: { kind: 'round', of: 'dome', bands: 3 }, material: { ramp: 'violet', body: 0, cast: 'none' } });
  add({ id: 'sgnHead', plane: 'bg2', shape: disc(SX, SY - 10, 34, 30), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'cyan', body: 2, emis: 105, cast: 'none' } });
  add({ id: 'sgnHeadIn', plane: 'bg2', shape: disc(SX, SY - 10, 29, 25), form: { kind: 'flat' }, material: { ramp: 'violet', body: 0, cast: 'none' } });
  add({ id: 'sgnEyeL', plane: 'bg2', shape: disc(SX - 12, SY - 10, 5), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'yellow', body: 2, emis: 105, cast: 'none' } });
  add({ id: 'sgnEyeR', plane: 'bg2', shape: disc(SX + 12, SY - 10, 5), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'yellow', body: 2, emis: 105, cast: 'none' } });
  for (let i = 0; i < 8; i++) {
    const bx = SX - 21 + i * 6, side = i < 4 ? -1 : 1;
    add({ id: `sgnT${i}`, plane: 'bg2', shape: { outline: stroke(tentacle(bx, SY + 16, 44 + (i % 3) * 5, 6, side, i * 0.9), 4.5, 2) }, form: { kind: 'flat' }, role: 'accent',
      material: { ramp: i % 2 ? 'magenta' : 'cyan', body: 3, emis: 100, cast: 'none' } });
  }
  // 커튼(좌우): 원통 주름 여러 줄
  for (const [x0, n] of [[0, 3], [604, 3]]) {
    for (let k = 0; k < n; k++) {
      const fx0 = x0 + k * 12.4, ww = 13;
      add({ id: `drape${x0}_${k}`, plane: 'bg2', shape: poly([[fx0, 0], [fx0 + ww, 0], [fx0 + ww + (k % 2 ? 2 : -1), 360], [fx0 + (k % 2 ? 1 : -2), 360]]), form: { kind: 'round', of: 'cylinder', bands: 4 }, material: { ramp: 'magenta', body: k % 2 ? 1 : 0, cast: 'none' } });
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = i * 40;
    add({ id: `awn${i}`, plane: 'bg1', shape: poly([[x, 0], [x + 40, 0], [x + 40, 24], [x + 36, 34], [x + 28, 41], [x + 20, 43], [x + 12, 41], [x + 4, 34], [x, 24]]), form: { kind: 'round', of: 'cylinderX', bands: 3 },
      material: { ramp: i % 2 ? 'violet' : 'magenta', body: 2, cast: 'none' } });
  }
  for (let i = 0; i < 16; i++) add({ id: `bulb${i}`, plane: 'bg1', shape: disc(i * 40 + 20, 46, 3), form: { kind: 'round', of: 'sphere' }, role: 'light', material: { ramp: 'yellow', body: 2, emis: 110, cast: 'none' } });
  // 카운터(앞, play 층): 판자 + 윗면
  add({ id: 'counterTop', plane: 'play', shape: rect(0, 318, 640, 14), form: { kind: 'plane', pitch: 55 }, material: { ramp: 'wood', body: 3, cast: 'none', pattern: { kind: 'boards', cell: 0.06 } } });
  add({ id: 'counterFace', plane: 'play', shape: rect(0, 332, 640, 28), form: { kind: 'flat' }, material: { ramp: 'wood', body: 1, cast: 'none', pattern: { kind: 'boards', cell: 0.05 } } });
  return room(S, {
    seed: 31, wall: [0x05030f, 0x120a2a, 0x1d1446, 0x2a1f6b],
    key: { azimuth: 90, elevation: 48, behind: false, color: 0xffd0e8, intensity: 1.15 }, haze: 0x2a1f6b,
    lamps: [{ x: 0.125, y: 0.62, plane: 'bg3', color: 0xff4fd8, radius: 0.4 }, { x: 0.88, y: 0.29, plane: 'bg2', color: 0x34f0ff, radius: 0.3 }],
  });
}

// ───────── 휴식 라운지 ─────────
export function lounge() {
  const S = [], add = (s) => S.push(s), r = rng(4040);
  add({ id: 'wall', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'wall', body: 2 } });
  for (let k = 0; k < 14; k++) {
    add({ id: `wp${k}`, plane: 'bg3', shape: { outline: stripe(k * 48 + 8, 24, k + 3).map(([x, y]) => [x / 640, y / 360]) }, form: { kind: 'round', of: 'cylinder', bands: 3 },
      material: { ramp: k % 2 ? 'violet' : 'bg', body: k % 2 ? 0 : 2, cast: 'none' } });
  }
  // 별창(왼쪽): 놋쇠 창틀 + 안쪽 소용돌이 은하
  const WX = 96, WY = 150;
  add({ id: 'winFrame', plane: 'bg2', shape: disc(WX, WY, 64), form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: 'brass', body: 2, cast: 'none' } });
  add({ id: 'winGlass', plane: 'bg2', shape: disc(WX, WY, 55), form: { kind: 'flat' }, material: { ramp: 'violet', body: 0, cast: 'none' } });
  for (let k = 0; k < 3; k++) add({ id: `winArm${k}`, plane: 'bg2', shape: { outline: spiralArm(WX, WY, k * 120, 4, 54, 0.7, 7, 22) }, form: { kind: 'flat' }, material: { ramp: k % 2 ? 'cyan' : 'magenta', body: 1, cast: 'none' } });
  add({ id: 'winCore', plane: 'bg2', shape: disc(WX, WY, 6), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'yellow', body: 2, emis: 105, cast: 'none' } });
  add({ id: 'winBarV', plane: 'bg2', shape: rect(WX - 2, WY - 55, 4, 110), form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'brass', body: 2, cast: 'none' } });
  add({ id: 'winBarH', plane: 'bg2', shape: rect(WX - 55, WY - 2, 110, 4), form: { kind: 'round', of: 'cylinderX' }, material: { ramp: 'brass', body: 2, cast: 'none' } });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; add({ id: `rivet${i}`, plane: 'bg2', shape: disc(WX + Math.cos(a) * 60, WY + Math.sin(a) * 60, 2), form: { kind: 'round', of: 'sphere' }, material: { ramp: 'brass', body: 4, cast: 'none' } }); }
  // 눈(오른쪽): 벽에 걸린 거대한 눈알 창
  const EX = 566, EY = 110;
  add({ id: 'eyeLid', plane: 'bg2', shape: disc(EX, EY, 32, 17), form: { kind: 'round', of: 'dome', bands: 3 }, material: { ramp: 'violet', body: 2, cast: 'none' } });
  add({ id: 'eyeW', plane: 'bg2', shape: disc(EX, EY, 27, 12), form: { kind: 'round', of: 'dome', bands: 3 }, material: { ramp: 'mauve', body: 2, cast: 'none' } });
  add({ id: 'eyeI', plane: 'bg2', shape: disc(EX + 4, EY, 11), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: 'cyan', body: 2, emis: 100, cast: 'none' } });
  add({ id: 'eyeP', plane: 'bg2', shape: disc(EX + 4, EY, 5), form: { kind: 'flat' }, material: { ramp: 'bg', body: 0, cast: 'none' } });
  // 선반과 병(오른쪽 아래)
  add({ id: 'shelf', plane: 'bg2', shape: rect(500, 214, 124, 6), form: { kind: 'plane', pitch: 40 }, material: { ramp: 'wood', body: 3, cast: 'none' } });
  for (let i = 0; i < 3; i++) {
    add({ id: `jar${i}`, plane: 'bg2', shape: rect(512 + i * 36, 188, 26, 26), form: { kind: 'round', of: 'cylinder' }, material: { ramp: ['cyan', 'lime', 'magenta'][i], body: 1, cast: 'none' } });
    add({ id: `jarLid${i}`, plane: 'bg2', shape: rect(515 + i * 36, 184, 20, 5), form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'orange', body: 3, cast: 'none' } });
    for (let k = 0; k < 3; k++) add({ id: `jarBit${i}${k}`, plane: 'bg2', shape: disc(520 + i * 36 + k * 6, 196 + (k % 2) * 8, 2), form: { kind: 'flat' }, role: 'accent', material: { ramp: 'yellow', body: 3, emis: 100, cast: 'none' } });
  }
  // 양끝 큰 버섯 램프 기둥(어두운 실루엣)
  for (const [x, w] of [[14, 26], [626, 26]]) {
    add({ id: `post${x}`, plane: 'bg1', shape: rect(x - w / 2, 120, w, 240), form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'violet', body: 0, cast: 'none' } });
    add({ id: `postCap${x}`, plane: 'bg1', shape: disc(x, 120, 36, 24), form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  }
  // 가랜드(별 전구): 위쪽 처짐 곡선
  for (let i = 0; i < 22; i++) {
    const x = 20 + i * 28, y = 22 + 12 * Math.sin((i / 21) * Math.PI);
    add({ id: `gar${i}`, plane: 'bg1', shape: disc(x, y + 6, 3), form: { kind: 'round', of: 'sphere' }, role: 'light', material: { ramp: ['yellow', 'cyan', 'magenta'][i % 3], body: 2, emis: 110, cast: 'none' } });
  }
  // 바닥 러그(앞, play 층): 큰 타원 두 겹
  add({ id: 'floor', plane: 'play', shape: rect(0, 300, 640, 60), form: { kind: 'plane', pitch: 70, horizon: 0.78 }, material: { ramp: 'wood', body: 1, cast: 'none', pattern: { kind: 'boards', cell: 0.05 } } });
  add({ id: 'rug', plane: 'play', shape: disc(320, 338, 250, 26), form: { kind: 'plane', pitch: 75 }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  add({ id: 'rug2', plane: 'play', shape: disc(320, 338, 190, 19), form: { kind: 'plane', pitch: 75 }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  return room(S, {
    seed: 41, wall: [0x05030f, 0x120a2a, 0x1d1446, 0x2a1f6b],
    key: { azimuth: 100, elevation: 50, behind: false, color: 0xe8d0ff, intensity: 1.0 }, haze: 0x2a1f6b,
    lamps: [{ x: 0.5, y: 0.5, plane: 'bg3', color: 0xff8a3a, radius: 0.62, intensity: 1.6 }, { x: 0.15, y: 0.42, plane: 'bg2', color: 0x34f0ff, radius: 0.4, intensity: 1.3 }, { x: 0.88, y: 0.3, plane: 'bg2', color: 0x9af6ff, radius: 0.25, intensity: 1.0 }],
  });
}
