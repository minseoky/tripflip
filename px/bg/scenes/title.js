// 타이틀: 버섯 달 만다라(로고 뒤 후광) + 버섯 숲 + 젖은 바닥. 로고 영역(x160~480,y26~122)·메뉴(x150~490,y180~250)는 평평/어둡게.
import { RAMPS, wedge, disc, rect, poly, rng, spiralArm, mushroom, fx, fy } from '../lib.js';

const CX = 320, CY = 148, FLOOR = 270;

export function title({ ph = 0 } = {}) {
  const shapes = [];
  const add = (s) => shapes.push(s);
  const r = rng(11);

  add({ id: 'sky', plane: 'sky', shape: { box: [0, 0, 1, 1] }, material: { ramp: 'sky', body: 2 } });
  // 별(2px 덩어리, 면적 0.1%)
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(r() * 620 + 10), y = Math.floor(r() * 200 + 6);
    if (Math.hypot(x - CX, y - CY) < 150) continue;
    add({ id: `star${i}`, plane: 'sky', shape: rect(x, y, 2, 2), material: { ramp: ['sky', 'cyan', 'violet'][i % 3] === 'sky' ? [0x7a4fe0, 0xcfb5ff] : (i % 3 === 1 ? [0x1aa0c8, 0x9af6ff] : [0xa673ff, 0xcfb5ff]), body: 1 } });
  }

  // 방사 빛줄기(후광 뒤) — 낮은 대비
  for (let i = 0; i < 24; i++) {
    const a = i * 15 + 7.5;
    add({ id: `ray${i}`, plane: 'bg3', shape: { outline: wedge(CX, CY, 60, 640, a, 3.4, { inner: 0.6 }) },
      form: { kind: 'flat' }, material: { ramp: 'violet', body: i % 2 ? 1 : 2, cast: 'none' } });
  }
  // 바깥 장식 고리: 가는 뾰족 살 24개(시안 어두움) + 구슬 고리(발광)
  for (let i = 0; i < 24; i++) {
    const a = i * 15 + 7.5;
    add({ id: `spike${i}`, plane: 'bg3', shape: { outline: wedge(CX, CY, 196, 236, a, 1.7, { inner: 1.0, tip: 14 }) },
      form: { kind: 'relief' }, material: { ramp: 'cyan', body: 1, cast: 'none' } });
  }
  // 안쪽 꽃잎 고리(24) — 마젠타/바이올렛 교대
  for (let i = 0; i < 24; i++) {
    const a = i * 15 - 30 * ph, up = Math.max(0, Math.cos(((a - 270) * Math.PI) / 180)), body = Math.max(0, (i % 2 ? 2 : 3) - Math.round(up * 3.2));
    add({ id: `petal${i}`, plane: 'bg3', shape: { outline: wedge(CX, CY, 104, 190, a, 7.2, { inner: 3.5, round: 12 }) },
      form: { kind: 'relief' }, material: { ramp: i % 2 ? 'magenta' : 'violet', body, cast: 'none' } });
  }
  // 꽃잎 위 작은 눈(밝은 점) — 각 꽃잎 끝의 둥근 마디
  for (let i = 0; i < 24; i++) {
    const a = ((i * 15 - 30 * ph) * Math.PI) / 180, rr = 172;
    add({ id: `bead${i}`, plane: 'bg3', shape: disc(CX + Math.cos(a) * rr, CY + Math.sin(a) * rr, 3), form: { kind: 'round', of: 'sphere' },
      role: 'accent', material: { ramp: i % 2 ? 'yellow' : 'cyan', body: 2, emis: 110, cast: 'none' } });
  }
  add({ id: 'ringO', plane: 'bg3', shape: disc(CX, CY, 126), form: { kind: 'flat' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
  add({ id: 'ringM', plane: 'bg3', shape: disc(CX, CY, 120), form: { kind: 'flat' }, material: { ramp: 'magenta', body: 1, cast: 'none' } });
  // 달 원반: 돔 + 소용돌이 팔 3개(저대비)
  add({ id: 'moon', plane: 'bg3', shape: disc(CX, CY, 114), form: { kind: 'round', of: 'dome', bands: 5 }, material: { ramp: 'violet', body: 2, cast: 'none' } });
  for (let k = 0; k < 3; k++) {
    add({ id: `arm${k}`, plane: 'bg3', shape: { outline: spiralArm(CX, CY, k * 120 + 120 * ph, 6, 108, 0.62, 10, 34) },
      form: { kind: 'relief' }, material: { ramp: 'violet', body: 1, cast: 'none' } });
    add({ id: `armH${k}`, plane: 'bg3', shape: { outline: spiralArm(CX, CY, k * 120 + 40 + 120 * ph, 10, 106, 0.62, 3, 8) },
      form: { kind: 'flat' }, material: { ramp: 'violet', body: 3, cast: 'none' } });
  }
  add({ id: 'moonEye', plane: 'bg3', shape: disc(CX, CY, 10), form: { kind: 'round', of: 'sphere' }, material: { ramp: 'bg', body: 3, cast: 'none' } });

  // 먼 버섯 숲(두 줄, 낮은 대비)
  const place = (n, y, hMin, hMax, wMin, wMax, plane, ramps, seed) => {
    const rr = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (640 / n) + (rr() - 0.5) * 20, h = hMin + rr() * (hMax - hMin), w = wMin + rr() * (wMax - wMin), lean = (rr() - 0.5) * 8;
      const m = mushroom(x, y, h, w, lean, rr);
      const ramp = ramps[i % ramps.length];
      add({ id: `${plane}s${i}`, plane, shape: { outline: m.stem }, form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'bg', body: 3, cast: 'none' } });
      add({ id: `${plane}g${i}`, plane, shape: { outline: m.gills }, form: { kind: 'flat' }, material: { ramp: 'bg', body: 1, cast: 'none' } });
      add({ id: `${plane}c${i}`, plane, shape: { outline: m.cap }, form: { kind: 'round', of: 'dome', bands: 4 }, material: { ramp, body: 2, cast: 'none' } });
      for (const [k, sp] of m.spots.entries()) add({ id: `${plane}p${i}_${k}`, plane, shape: disc(sp.x, sp.y, sp.r), form: { kind: 'flat' }, material: { ramp: 'bg', body: 4, cast: 'none' } });
    }
  };
  place(11, FLOOR - 2, 40, 92, 30, 52, 'bg2', ['violet', 'magenta', 'cyan'], 21);
  add({ id: 'horizon', plane: 'bg2', shape: poly([[0, FLOOR - 2], [90, FLOOR - 9], [200, FLOOR - 5], [320, FLOOR - 8], [440, FLOOR - 4], [560, FLOOR - 9], [640, FLOOR - 4], [640, FLOOR + 5], [560, FLOOR + 2], [440, FLOOR + 6], [320, FLOOR + 3], [200, FLOOR + 7], [90, FLOOR + 2], [0, FLOOR + 6]]), form: { kind: 'flat' }, material: { ramp: 'bg', body: 1, cast: 'none' } });

  // 가장자리의 큰 버섯(mid 층): 알리엔이 서는 곳 뒤
  for (const [x, h, w, lean, ramp] of [[44, 232, 104, 6, 'magenta'], [112, 150, 60, -3, 'cyan'], [598, 218, 100, -5, 'magenta'], [534, 140, 56, 4, 'violet']]) {
    const m = mushroom(x, 336, h, w, lean, r);
    add({ id: `bigs${x}`, plane: 'bg1', shape: { outline: m.stem }, form: { kind: 'round', of: 'cylinder' }, material: { ramp: 'violet', body: 0, cast: 'none' } });
    add({ id: `bigg${x}`, plane: 'bg1', shape: { outline: m.gills }, form: { kind: 'flat' }, material: { ramp: 'bg', body: 1, cast: 'none' } });
    add({ id: `bigc${x}`, plane: 'bg1', shape: { outline: m.cap }, form: { kind: 'round', of: 'dome', bands: 5 }, material: { ramp, body: 2, cast: 'none' } });
    for (const [k, sp] of m.spots.entries()) add({ id: `bigp${x}_${k}`, plane: 'bg1', shape: disc(sp.x, sp.y, sp.r + 1), form: { kind: 'round', of: 'sphere' }, role: 'accent', material: { ramp: k % 2 ? 'lime' : 'cyan', body: 3, emis: 105, cast: 'none' } });
  }
  add({ id: 'groundFront', plane: 'bg1', shape: poly([[0, 338], [90, 334], [150, 346], [320, 352], [490, 346], [550, 334], [640, 338], [640, 360], [0, 360]]), form: { kind: 'flat' }, material: { ramp: 'bg', body: 0, cast: 'none' } });

  return {
    version: 1, size: [640, 360], seed: 11, tones: 'local', loop: 8, loopRegion: [128, 0, 384, 340],
    palette: { colors: [], ramps: { ...RAMPS, sky: [0x120a2a, 0x1d1446, 0x2a1f6b, 0x3b2d8f, 0x4a2a8a] } },
    planes: [
      { name: 'play', depth: 0, value: [10, 40] },
      { name: 'bg1', depth: 0.3, value: [10, 40] },
      { name: 'bg2', depth: 0.6, value: [10, 40] },
      { name: 'bg3', depth: 0.9, value: [10, 60] },
      { name: 'sky', depth: 1, value: [5, 30] },
    ],
    shapes,
    light: {
      key: { azimuth: 100, elevation: 50, behind: false, color: 0xe0d0ff, intensity: 1.5 },
      fill: { near: 0.36, far: 0.44 },
      haze: { color: 0x2a1f6b, from: 0.05, to: 0.3 },
      lamps: [{ x: 0.5, y: 0.42, plane: 'bg3', color: 0xff4fd8, radius: 0.5 }],
      mirrors: [],
    },
    motion: [], regions: [],
    envPatch: { fog: { layers: { bg1: { amount: 0.06 }, bg2: { amount: 0.16 }, bg3: { amount: 0.28 } } } },
    // 바닥: bg3 에 칠하고(반사가 같은 평면의 달·후광을 비춘다) 맨 위 버섯/지평선이 그 위를 덮는다
    extra: (PX) => [{ name: 'pool', paint(ctx) {
      const pb = ctx.layers.bg3, z = ctx.defs.bg3.z;
      pb.brush({ z, occ: 0, emis: 0, nx: 0, ny: 0 });
      const shape = PX.shapeRect(0, FLOOR - 6, pb.w, pb.h - (FLOOR - 6));
      const form = PX.formPlane({ origin: [pb.w / 2, pb.h], horizon: FLOOR - 40, pitch: 74 });
      PX.paintSurface(pb, shape, form, { ramp: [0x120a2a, 0x1d1446, 0x2a1f6b], body: 1, occ: 0, light: { reflect: 0.55, receive: 0.5, gloss: 0.5 } }, { z, ztest: false });
      PX.bakeReflection(pb, pb, { axis: 'y', line: FLOOR - 6, onMat: true, gap: 0.35, jitter: 1, stretch: 1.8, row: 2, tone: (c, under) => PX.mixHex(under, c, 0.42) });
    } }],
  };
}
