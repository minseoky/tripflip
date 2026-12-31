// 원룸(토요일 밤) — 절차적 로우폴리. 단위 m, +Y 위, 방 바닥 중심이 원점, 안쪽 벽(창문) = z -2.0.
// 반환하는 objects[] 는 이름·접힘 가능 여부·접힘 중심을 가진다(timeline.json fold 목록과 id 가 맞아야 한다).
import * as THREE from 'three';
import { Builder, M } from './geom.js';
import { makeMaterial } from './materials.js';
import { stream } from './prng.js';
import { RAMEN, lidPoint, chopAxis } from './props.js';
import { CANDY_REST } from './statics.js';
import { ENVELOPES, envelopeMatrix, envelopeSheet, photoFrameMatrix, photoFrameMesh, PHOTO_FRAME } from './clues.js';

// INTRO3C 글림 마커 배율(높이 ≈ 0.31·k m) — intro3c 정지 렌더로 C8 스프라이트 실루엣 높이에 맞춤
export const GLIM_MARKER = { k: 3.4 };
export const SHELF_BOOKS_Z0 = -1.21;   // INTRO3A: 책은 선반 −z 끝에서 29 cm 비워 둠(뒤집힌 액자 자리, clues.js PHOTO_FRAME)

// INTRO3A 꺼진 휴대폰 화면 반사 띠(화면 로컬 z: −0.068..0.068, +z = 사람 쪽). skew = x +0.032 쪽이 −z 로 밀린 양(비스듬한 띠).
// 굵은 띠 하나 + 가는 띠 하나(형광등 관이 유리에 비친 모양). 색 = 꺼진 화면보다 몇 단계 밝은 남회색
export const PHONE_REFLECT = { bands: [{ z0: 0.010, z1: 0.034, color: 0x2a3340 }, { z0: 0.042, z1: 0.047, color: 0x1e2530 }], skew: 0.07, color: 0x2a3340 };
export const ROOM = { x0: -1.6, x1: 1.6, z0: -2.0, z1: 2.0, h: 2.4 };
export const DESK = { x0: -1.6, x1: -1.02, z0: -1.65, z1: -0.35, top: 0.74, th: 0.03 };
export const COL = {
  wall: 0x828b95, wallLow: 0x6c747e, ceil: 0x9ea3a8, floorA: 0x5a5148, floorB: 0x544b43,
  wood: 0x6e5d4c, woodDark: 0x54473b, metal: 0x2c2d31, white: 0xd3d6d8,
  bedFrame: 0x4a4038, mattress: 0xa9abb0, blanket: 0x4e6172, pillow: 0xc8c5bc,
  glass: 0x16223a, city: 0x22314d, lit: 0xd9b46a, blind: 0xb7bbbf,
  cup: 0xe6e2da, cupBand: 0xbd7440, foil: 0xc4c8ce, chop: 0xc4a678, paper: 0xebe8e1,
  phone: 0x18191d, screen: 0x0c0e13, laundry: 0x3f4752, laundry2: 0x56505a,
  bagA: 0xe27aa8, bagB: 0x58c3d3, bagIn: 0x3a2a3a, coin: 0xe6a92a, coinDark: 0x2a1a10,
  candyM: 0xe0459a, candyC: 0x3cc8e0, candyA: 0xf0b030,
  tube: 0xfff1c4, housing: 0xd2d4d2, books: [0x56606c, 0x7a5a4a, 0x4f5a4a, 0x8a8478, 0x3c4452],
  neonA: 0xffc04a, neonM: 0xe0459a, neonC: 0x34d8f0, marker: 0x0a0812,
};

function mesh(G, b, opts, id, extra = {}) {
  const mat = makeMaterial(G, { side: THREE.DoubleSide, ...opts });
  const m = new THREE.Mesh(b.geometry(), mat);
  m.name = id;
  m.userData = { id, ...extra };
  return m;
}

export function buildRoom(G, seed) {
  const objs = [];
  const R = (n) => stream(seed, n);
  const add = (m) => { objs.push(m); return m; };

  // ---- 방 껍데기: 벽 패널(세로 띠 벽지), 걸레받이, 천장, 장판 ----
  {
    const b = new Builder(R('shell'), 0.025);
    const { x0, x1, z0, z1, h } = ROOM;
    const strip = 0.4;
    // 안쪽 벽(z0): 창 구멍 x -0.62..0.62, y 0.98..1.88
    const wx0 = -0.62, wx1 = 0.62, wy0 = 0.98, wy1 = 1.88;
    // 창 벽: 띠 경계 + 창 테두리(x)와 창 위아래(y)로 나눈 격자 — 모든 칸이 이웃과 변 전체를 공유(T-접합 0, r4 틈선 결함)
    const rs = R('strips'), tones = [];
    for (let i = 0; i < 12; i++) tones.push(new THREE.Color(COL.wall).multiplyScalar(1 + (rs() - 0.5) * 0.05).getHex());
    const this_strip_tone = (xa) => tones[Math.min(11, Math.floor((xa - x0) / strip + 1e-6))];  // 띠마다 같은 명도(창 옆 조각도 같은 띠 색)
    const xs = [];
    for (let x = x0; x < x1 - 1e-6; x += strip) xs.push(x);
    xs.push(x1, wx0, wx1);
    xs.sort((p, q) => p - q);
    const ys = [0.1, wy0, wy1, h];
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1];
      if (xb - xa < 1e-6) continue;
      const tone = this_strip_tone(xa);
      for (let j = 0; j < 3; j++) {
        if (j === 1 && xa >= wx0 - 1e-6 && xb <= wx1 + 1e-6) continue;  // 창 구멍
        b.quad([xa, ys[j], z0], [xb, ys[j], z0], [xb, ys[j + 1], z0], [xa, ys[j + 1], z0], tone, 0);
      }
    }
    // 왼벽(x0), 오른벽(x1), 뒷벽(z1)
    for (let z = z0; z < z1 - 1e-6; z += strip) {
      const za = z, zb = Math.min(z + strip, z1);
      b.quad([x0, 0.1, zb], [x0, 0.1, za], [x0, h, za], [x0, h, zb], COL.wall);
      b.quad([x1, 0.1, za], [x1, 0.1, zb], [x1, h, zb], [x1, h, za], COL.wall);
    }
    // 걸레받이
    const bb = 0.012;
    b.box([0, 0.05, z0 + bb], [x1 - x0, 0.1, bb * 2], COL.wallLow);
    b.box([x0 + bb, 0.05, 0], [bb * 2, 0.1, z1 - z0], COL.wallLow);
    b.box([x1 - bb, 0.05, 0], [bb * 2, 0.1, z1 - z0], COL.wallLow);
    // 장판: 폭 0.16 널, 엇갈린 이음, 널마다 시드 명도(±4%) — 체커처럼 보이지 않게 차이를 작게
    const rp = R('planks');
    let k = 0;
    // 널은 방 길이 전체 한 장(가로 이음 없음 → T-접합 0, r4 틈선 결함)
    void rp;
    for (let x = x0; x < x1 - 1e-6; x += 0.16, k++) {
      b.quad([x, 0, z1], [Math.min(x + 0.16, x1), 0, z1], [Math.min(x + 0.16, x1), 0, z0], [x, 0, z0], COL.floorA, 0.04);
    }
    // 받침면: 널·벽지 띠의 T-접합 서브픽셀 틈으로 배경이 깜빡이지 않게 같은 색 면을 바로 뒤에 깐다(INTRO1 r1 결함)
    const e = 0.004;
    b.quad([x0, -e, z1], [x1, -e, z1], [x1, -e, z0], [x0, -e, z0], COL.floorA, 0);
    for (const [qa, qb, qc, qd] of [[x0, 0, x1, wy0], [x0, wy1, x1, h], [x0, wy0, wx0, wy1], [wx1, wy0, x1, wy1]]) {
      b.quad([qa, qb, z0 - e], [qc, qb, z0 - e], [qc, qd, z0 - e], [qa, qd, z0 - e], COL.wall, 0);  // 창 구멍은 비운다
    }
    b.quad([x0 - e, 0, z1], [x0 - e, 0, z0], [x0 - e, h, z0], [x0 - e, h, z1], COL.wall, 0);
    b.quad([x1 + e, 0, z0], [x1 + e, 0, z1], [x1 + e, h, z1], [x1 + e, h, z0], COL.wall, 0);
    add(mesh(G, b, {}, 'room_shell', { foldable: false }));
    // 뒷벽(z +2.0, 카메라 뒤): 직교 하이앵글에서 카메라 뒤·아래가 near 평면 앞에 들어오므로 천장과 함께 S4 에서 페이드
    const bw = new Builder(R('backwall'), 0.025);
    for (let x = x0; x < x1 - 1e-6; x += strip) bw.quad([x + strip, 0.1, z1], [x, 0.1, z1], [x, h, z1], [x + strip, h, z1], COL.wall);
    bw.box([0, 0.05, z1 - bb], [x1 - x0, 0.1, bb * 2], COL.wallLow);
    bw.quad([x1, 0, z1 + e], [x0, 0, z1 + e], [x0, h, z1 + e], [x1, h, z1 + e], COL.wall, 0);
    add(mesh(G, bw, {}, 'wall_back', { foldable: false }));
    // 천장(S4 에서 페이드아웃)
    const cb = new Builder(R('ceil'), 0.02);
    for (let x = x0; x < x1 - 1e-6; x += 0.8) for (let z = z0; z < z1 - 1e-6; z += 0.8) {
      cb.quad([x, h, z + 0.8], [x + 0.8, h, z + 0.8], [x + 0.8, h, z], [x, h, z], COL.ceil);
    }
    add(mesh(G, cb, { noShadow: true }, 'ceiling', { foldable: false }));
  }

  // ---- 창문: 틀·유리 밖 밤 도시·블라인드 ----
  {
    const b = new Builder(R('window'), 0.02);
    const z = ROOM.z0, x0 = -0.62, x1 = 0.62, y0 = 0.98, y1 = 1.88, fr = 0.045, dep = 0.12;
    b.box([0, y0 + fr / 2, z + 0.01], [x1 - x0, fr, dep], COL.white);
    b.box([0, y1 - fr / 2, z + 0.01], [x1 - x0, fr, dep], COL.white);
    b.box([x0 + fr / 2, (y0 + y1) / 2, z + 0.01], [fr, y1 - y0, dep], COL.white);
    b.box([x1 - fr / 2, (y0 + y1) / 2, z + 0.01], [fr, y1 - y0, dep], COL.white);
    b.box([0, (y0 + y1) / 2, z + 0.01], [0.03, y1 - y0, dep * 0.6], COL.white);
    // 창턱
    b.box([0, y0 - 0.015, z + 0.08], [x1 - x0 + 0.1, 0.03, 0.16], COL.white);
    add(mesh(G, b, {}, 'window_frame', { foldable: false }));

    const o = new Builder(R('city'), 0.0);
    // 밖: 하늘 판 + 먼 건물 상자 + 불 켜진 창
    o.quad([-2.4, 0.2, z - 2.6], [2.4, 0.2, z - 2.6], [2.4, 3.2, z - 2.6], [-2.4, 3.2, z - 2.6], COL.city);
    const rr = R('bldg');
    for (let i = 0; i < 9; i++) {
      const bx = -1.9 + i * 0.48 + (rr() - 0.5) * 0.1;
      const bh = 0.9 + rr() * 1.1;
      const bz = z - 2.0 + rr() * 0.4;
      o.box([bx, bh / 2 + 0.3, bz], [0.4, bh, 0.3], 0x101a2c, {}, 0.08);
      const fz = bz + 0.151;
      for (let wy = 0.5; wy < bh + 0.2; wy += 0.16) for (let wx = -0.12; wx <= 0.121; wx += 0.12) {
        if (rr() < 0.2) o.quad([bx + wx - 0.03, wy, fz], [bx + wx + 0.03, wy, fz], [bx + wx + 0.03, wy + 0.06, fz], [bx + wx - 0.03, wy + 0.06, fz], COL.lit, 0.15);
      }
    }
    add(mesh(G, o, { unlit: true, noShadow: true }, 'outside', { foldable: false }));

    // 블라인드: 위쪽 절반을 덮은 가로 날개(살짝 기울어짐)
    const bl = new Builder(R('blind'), 0.03);
    for (let y = y1 - fr - 0.02; y > y0 + 0.42; y -= 0.032) {
      bl.push(M.t(0, y, z + 0.075)).push(M.rx(0.35));
      bl.box([0, 0, 0], [x1 - x0 - 2 * fr - 0.01, 0.007, 0.026], COL.blind);
      bl.pop().pop();
    }
    bl.box([0, y1 - fr - 0.01, z + 0.075], [x1 - x0 - 2 * fr, 0.02, 0.035], COL.white);
    add(mesh(G, bl, {}, 'blinds', { foldable: true, center: [0, 1.6, z + 0.075] }));

    // 포털 = 카지노 입구 마키: 바깥 시안 네온 · 앰버 전구 줄 · 안쪽 마젠타 네온 · 위 코인-눈 엠블럼(글자 없음)
    const n = new Builder(R('neon'), 0.0);
    const rectLine = (hx, y0r, y1r, hex, zoff, w) => {
      const c = 0.05; // 모서리 깎기
      const pts = [[-hx + c, y0r], [hx - c, y0r], [hx, y0r + c], [hx, y1r - c], [hx - c, y1r], [-hx + c, y1r], [-hx, y1r - c], [-hx, y0r + c], [-hx + c, y0r]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w;
        n.quad([ax - nx, ay - ny, z + zoff], [bx - nx, by - ny, z + zoff], [bx + nx, by + ny, z + zoff], [ax + nx, ay + ny, z + zoff], hex, 0);
      }
    };
    rectLine(0.86, 0.80, 2.06, COL.neonC, 0.035, 0.014);
    rectLine(0.69, 0.93, 1.93, COL.neonM, 0.04, 0.011);
    // 전구: 둘레를 고르게 나눈 8각 원판
    const bx0 = 0.775, by0 = 0.865, by1 = 1.995, per = 2 * (2 * bx0 + (by1 - by0)), nb = 44;
    for (let i = 0; i < nb; i++) {
      let d = (i + 0.5) / nb * per, x, y;
      if (d < 2 * bx0) { x = -bx0 + d; y = by0; } else if ((d -= 2 * bx0) < by1 - by0) { x = bx0; y = by0 + d; }
      else if ((d -= by1 - by0) < 2 * bx0) { x = bx0 - d; y = by1; } else { d -= 2 * bx0; x = -bx0; y = by1 - d; }
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, r = 0.019;
        n.tri([x, y, z + 0.045], [x + Math.cos(a0) * r, y + Math.sin(a0) * r, z + 0.045], [x + Math.cos(a1) * r, y + Math.sin(a1) * r, z + 0.045], COL.neonA, 0);
      }
    }
    // 엠블럼: 앰버 코인 + 흰 눈 + 어두운 동공(봉지 도안과 같은 모티프)
    const ex = 0, ey = 2.2, disc = (r, ry, hex, zz, seg) => {
      for (let k = 0; k < seg; k++) {
        const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
        n.tri([ex, ey, z + zz], [ex + Math.cos(a0) * r, ey + Math.sin(a0) * ry, z + zz], [ex + Math.cos(a1) * r, ey + Math.sin(a1) * ry, z + zz], hex, 0);
      }
    };
    disc(0.13, 0.13, COL.neonA, 0.04, 14);
    disc(0.075, 0.042, 0xfff4d8, 0.042, 10);
    disc(0.03, 0.03, 0x1a0a08, 0.044, 8);
    add(mesh(G, n, { unlit: true, transparent: true }, 'portal_neon', { foldable: false, center: [0, 1.4, z + 0.04] }));

    // 붉은 카펫(입구 → 앞), portal.glow 로 벽에서 앞으로 펼쳐진다
    const cp = new Builder(R('carpet'), 0.03);
    cp.quad([-0.42, 0.004, 1.5], [0.42, 0.004, 1.5], [0.42, 0.004, 0], [-0.42, 0.004, 0], 0x8a2a1a, 0.03);
    cp.quad([-0.46, 0.003, 1.5], [-0.42, 0.003, 1.5], [-0.42, 0.003, 0], [-0.46, 0.003, 0], 0xd9a01a, 0);
    cp.quad([0.42, 0.003, 1.5], [0.46, 0.003, 1.5], [0.46, 0.003, 0], [0.42, 0.003, 0], 0xd9a01a, 0);
    const cm = mesh(G, cp, { noShadow: true, emissive: 0x8a2a1a, emissiveK: 0.35 }, 'carpet', { foldable: false });  // 어두운 평면 조명에서도 붉은색 유지
    cm.position.set(0, 0, z + 0.02);
    add(cm);

    // 포털 안쪽 빛판(창 유리 자리, glow 로 밝아진다)
    const pg = new Builder(R('pglass'), 0.0);
    pg.quad([x0 + fr, y0 + fr, z - 0.02], [x1 - fr, y0 + fr, z - 0.02], [x1 - fr, y1 - fr, z - 0.02], [x0 + fr, y1 - fr, z - 0.02], 0xffffff, 0);
    add(mesh(G, pg, { unlit: true, color: 0x000000, transparent: true }, 'portal_glass', { foldable: false }));
  }

  // ---- 형광등(천장, x 방향) ----
  {
    const b = new Builder(R('lamp'), 0.0);
    b.box([0, ROOM.h - 0.03, -0.4], [1.24, 0.05, 0.16], COL.housing);
    add(mesh(G, b, { noShadow: true }, 'lamp_housing', { foldable: false }));
    const t = new Builder(R('tube'), 0.0);
    t.push(M.t(0, ROOM.h - 0.075, -0.4)).push(M.rz(Math.PI / 2));
    t.lathe([[0.016, -0.58], [0.016, 0.58]], 6, COL.tube);
    t.pop().pop();
    add(mesh(G, t, { unlit: true, color: COL.tube }, 'lamp_tube', { foldable: false }));
  }

  // ---- 책상 + 선반 + 의자 ----
  {
    const b = new Builder(R('desk'), 0.03);
    const d = DESK, cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
    b.box([cx, d.top - d.th / 2, cz], [d.x1 - d.x0, d.th, d.z1 - d.z0], COL.wood);
    for (const [lx, lz] of [[d.x0 + 0.04, d.z0 + 0.04], [d.x1 - 0.04, d.z0 + 0.04], [d.x0 + 0.04, d.z1 - 0.04], [d.x1 - 0.04, d.z1 - 0.04]]) {
      b.box([lx, (d.top - d.th) / 2, lz], [0.035, d.top - d.th, 0.035], COL.metal);
    }
    // 서랍 상자
    b.box([cx + 0.02, 0.56, d.z1 - 0.22], [0.5, 0.3, 0.36], COL.woodDark);
    b.box([d.x1 + 0.001, 0.56, d.z1 - 0.22], [0.004, 0.02, 0.12], COL.metal);
    // 선반(벽)
    b.box([d.x0 + 0.13, 1.36, cz], [0.24, 0.022, 1.0], COL.wood);
    const rb = R('books');
    let z = SHELF_BOOKS_Z0;
    while (z < cz + 0.2) {
      const w = 0.03 + rb() * 0.03, hh = 0.16 + rb() * 0.08;
      b.box([d.x0 + 0.12, 1.371 + hh / 2, z + w / 2], [0.17, hh, w], COL.books[Math.floor(rb() * COL.books.length)], {}, 0.05);
      z += w + 0.004;
    }
    b.box([d.x0 + 0.13, 1.371 + 0.05, cz + 0.34], [0.2, 0.1, 0.18], 0x8d8274);
    add(mesh(G, b, {}, 'desk', { foldable: true, center: [cx, 0.5, cz] }));

    const c = new Builder(R('chair'), 0.03);
    const chx = -0.66, chz = -0.95;
    c.push(M.t(chx, 0, chz)).push(M.ry(0.3));
    c.lathe([[0.03, 0.05], [0.03, 0.45]], 6, COL.metal, {});
    for (let i = 0; i < 5; i++) { c.push(M.ry(i * Math.PI * 2 / 5)); c.box([0.14, 0.05, 0], [0.28, 0.03, 0.04], COL.metal); c.pop(); }
    c.box([0, 0.48, 0], [0.46, 0.07, 0.46], 0x30343b);
    c.box([0.2, 0.82, 0], [0.06, 0.56, 0.42], 0x30343b);
    c.pop().pop();
    add(mesh(G, c, {}, 'chair', { foldable: true, center: [chx, 0.5, chz] }));
  }

  // ---- 침대 + 이불(울퉁불퉁) + 베개 ----
  {
    const b = new Builder(R('bed'), 0.03);
    const x0 = 0.62, x1 = 1.58, z0 = -1.96, z1 = 0.05;
    b.box([(x0 + x1) / 2, 0.15, (z0 + z1) / 2], [x1 - x0, 0.3, z1 - z0], COL.bedFrame);
    b.box([(x0 + x1) / 2, 0.36, (z0 + z1) / 2], [x1 - x0 - 0.04, 0.12, z1 - z0 - 0.04], COL.mattress);
    b.box([(x0 + x1) / 2, 0.47, z0 + 0.22], [0.6, 0.1, 0.32], COL.pillow);
    // 이불: 격자 높이장 + 시드 흔들림
    const nx = 7, nz = 10, rb = R('blanket');
    const hgt = [];
    for (let i = 0; i <= nx; i++) { hgt.push([]); for (let j = 0; j <= nz; j++) hgt[i].push(0.43 + rb() * 0.07 + (i > 0 && i < nx ? 0.04 : -0.02)); }
    const X = (i) => x0 - 0.03 + (i / nx) * (x1 - x0 + 0.06), Z = (j) => z0 + 0.45 + (j / nz) * (z1 - z0 - 0.42);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = (a, c) => [X(a), hgt[a][c], Z(c)];
      b.tri(p(i, j), p(i + 1, j + 1), p(i + 1, j), COL.blanket, 0.06);
      b.tri(p(i, j), p(i, j + 1), p(i + 1, j + 1), COL.blanket, 0.06);
    }
    // 이불 옆 늘어짐
    for (let j = 0; j < nz; j++) {
      b.quad([X(0), 0.26, Z(j)], [X(0), 0.26, Z(j + 1)], [X(0), hgt[0][j + 1], Z(j + 1)], [X(0), hgt[0][j], Z(j)], COL.blanket, 0.06);
    }
    add(mesh(G, b, {}, 'bed', { foldable: true, center: [(x0 + x1) / 2, 0.3, (z0 + z1) / 2] }));

    // 바닥 빨래 더미
    const l = new Builder(R('laundry'), 0.08);
    l.push(M.t(0.35, 0.0, 0.55));
    l.lathe([[0.22, 0.0], [0.2, 0.07], [0.12, 0.13], [0.02, 0.15]], 7, COL.laundry, { jitter: 0.5, capBottom: false });
    l.pop();
    l.push(M.t(0.5, 0.0, 0.42)).push(M.ry(0.7));
    l.lathe([[0.12, 0.0], [0.1, 0.06], [0.03, 0.09]], 6, COL.laundry2, { jitter: 0.5, capBottom: false });
    l.pop().pop();
    add(mesh(G, l, {}, 'laundry', { foldable: true, center: [0.4, 0.07, 0.5] }));
  }

  // ---- 벽시계(숫자 없음, 11시 52분) ----
  {
    const b = new Builder(R('clock'), 0.0);
    const cz = -0.9, cy = 1.78, x = ROOM.x1 - 0.012;
    b.push(M.t(x, cy, cz)).push(M.rz(Math.PI / 2));
    b.lathe([[0.13, -0.012], [0.13, 0.012]], 12, 0x2a2c30);
    b.pop().pop();
    b.push(M.t(x - 0.014, cy, cz)).push(M.rz(Math.PI / 2));
    b.lathe([[0.115, 0.0], [0.115, 0.002]], 12, 0xdedad0);
    b.pop().pop();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      b.box([x - 0.018, cy + Math.cos(a) * 0.098, cz + Math.sin(a) * 0.098], [0.002, i % 3 ? 0.008 : 0.018, 0.006], 0x2a2c30);
    }
    const hand = (ang, len, w) => {
      b.push(M.t(x - 0.02, cy, cz)).push(M.rx(-ang));
      b.box([0, len / 2, 0], [0.002, len, w], 0x1a1b1e);
      b.pop().pop();
    };
    hand((11 + 52 / 60) / 12 * Math.PI * 2, 0.062, 0.008);
    hand(52 / 60 * Math.PI * 2, 0.09, 0.005);
    add(mesh(G, b, {}, 'clock', { foldable: true, center: [x, cy, cz] }));
  }

  // ---- 책상 위 물건 ----
  const top = DESK.top;
  {
    // 컵라면(빈 컵, 말린 테, 반쯤 벗겨 젖힌 뚜껑, 열린 쪽 테에 걸쳐 둔 나무젓가락) — 형상 정의는 props.js(충돌 검사와 공유)
    const b = new Builder(R('ramen'), 0.03);
    const { cx, cz } = RAMEN;
    b.push(M.t(cx, top, cz));
    b.lathe(RAMEN.outer, 12, COL.cup, { capTop: false, colors: [COL.cup, COL.cupBand, COL.cup] });
    b.lathe(RAMEN.lip, 12, COL.cup, { capTop: false, capBottom: false });
    // 안쪽 벽은 바깥을 향한 면이 안쪽(r 감소 → 법선 반전)이 되도록 위→아래 순서, 바닥은 국물 자국 색
    b.lathe(RAMEN.inner, 12, 0x7a6a58, { capTop: false, capBottom: true });
    // 뚜껑: u 띠로 잘라 lidPoint 로 접고(붙은 쪽 들뜸·날개 2단), 윗면·아랫면·가장자리를 만든다(두께 0.6 mm)
    {
      const L = RAMEN.lid, cuts = [];
      for (let u = -L.R; u < L.crease - 0.0185; u += 0.0095) cuts.push(u);
      for (let u = L.crease - 0.018; u < L.crease - 1e-6; u += 0.003) cuts.push(u);
      cuts.push(L.crease);
      let acc = L.crease;
      for (const seg of L.flap) {
        const end = Math.min(acc + seg.len, L.R);
        const n = Math.max(1, Math.round((end - acc) / 0.008));
        for (let k = 1; k <= n; k++) cuts.push(acc + (end - acc) * k / n);
        acc = end;
        if (acc >= L.R - 1e-6) break;
      }
      const vh = (u) => Math.sqrt(Math.max(L.R * L.R - u * u, 0));
      const P = (u, v, s) => lidPoint(u, v, s);
      for (let i = 0; i < cuts.length - 1; i++) {
        const u0 = cuts[i], u1 = cuts[i + 1], v0 = vh(u0), v1 = vh(u1);
        b.quad(P(u0, -v0, 1), P(u0, v0, 1), P(u1, v1, 1), P(u1, -v1, 1), COL.white, 0.02);   // 윗면(인쇄 면)
        b.quad(P(u0, -v0, -1), P(u1, -v1, -1), P(u1, v1, -1), P(u0, v0, -1), COL.foil, 0.02);  // 아랫면(은박)
        for (const sg of [-1, 1]) b.quad(P(u0, sg * v0, -1), P(u1, sg * v1, -1), P(u1, sg * v1, 1), P(u0, sg * v0, 1), COL.foil, 0.0);  // 가장자리
      }
    }
    // 나무젓가락 한 쌍: 6각 테이퍼 기둥, 아랫면이 평평하게(테에 면으로 얹힘), 끝면은 조금 어둡게
    for (const st of RAMEN.chop.sticks) {
      const ax = chopAxis(st);
      const A = new THREE.Vector3(...ax.a), B = new THREE.Vector3(...ax.b);
      const d = B.clone().sub(A).normalize();
      const upv = new THREE.Vector3(0, 1, 0).sub(d.clone().multiplyScalar(d.y)).normalize();
      const side = new THREE.Vector3().crossVectors(d, upv);
      const ring = (c, r) => Array.from({ length: 6 }, (_, k) => {
        const a = k * Math.PI / 3;
        return c.clone().add(side.clone().multiplyScalar(Math.cos(a) * r)).add(upv.clone().multiplyScalar(Math.sin(a) * r)).toArray();
      });
      const ra = ring(A, ax.rA), rb = ring(B, ax.rB);
      for (let k = 0; k < 6; k++) { const j = (k + 1) % 6; b.quad(ra[k], ra[j], rb[j], rb[k], COL.chop, 0.04); }
      for (let k = 1; k < 5; k++) { b.tri(ra[0], ra[k + 1], ra[k], 0xa98d64, 0); b.tri(rb[0], rb[k], rb[k + 1], 0xa98d64, 0); }
    }
    b.pop();
    add(mesh(G, b, {}, 'ramen', { foldable: true, center: [cx, top + 0.06, cz] }));
  }
  {
    // 영수증 더미(얇은 판 여러 장 + 말린 긴 영수증)
    const b = new Builder(R('receipts'), 0.04);
    const rr = R('receipts_layout');
    const cx = -1.42, cz = -0.83;  // 손이 캔디를 집는 경로 밖(r5: 손가락이 영수증을 관통)
    for (let i = 0; i < 7; i++) {
      b.push(M.t(cx + (rr() - 0.5) * 0.08, top + 0.001 + i * 0.0016, cz + (rr() - 0.5) * 0.06)).push(M.ry((rr() - 0.5) * 1.6));
      const w = 0.055, l = 0.09 + rr() * 0.06;
      b.quad([-w / 2, 0, l / 2], [w / 2, 0, l / 2], [w / 2, 0.004, -l / 2], [-w / 2, 0.004, -l / 2], COL.paper);
      b.pop().pop();
    }
    // 말린 영수증
    b.push(M.t(cx + 0.05, top, cz + 0.07)).push(M.ry(0.9));
    let px = 0, py = 0.0, ang = 0;
    for (let i = 0; i < 9; i++) {
      const seg = 0.022, na = ang + (i > 4 ? 0.2 : 0.03);  // 끝만 살짝 말림(r1: 고리처럼 말려 흰 상자로 보임)
      const nx = px + Math.cos(na) * seg, ny = py + Math.sin(na) * seg;
      b.quad([px, py + 0.002, -0.028], [nx, ny + 0.002, -0.028], [nx, ny + 0.002, 0.028], [px, py + 0.002, 0.028], COL.paper);
      px = nx; py = ny; ang = na;
    }
    b.pop().pop();
    add(mesh(G, b, {}, 'receipts', { foldable: true, center: [cx, top + 0.01, cz] }));
  }
  {
    // INTRO3A 삶의 단서 ①: 독촉 고지서 봉투 더미(DL 창 봉투 4장, 붉은 띠, 맨 위 한 장만 뜯겨 편지가 삐져나옴, 글자 0) — 형상 정의 clues.js
    // 장 사이 0.2 mm·편지 두께 0.4 mm 의 얇은 겹면이라 정점 스냅 제외(noSnap: INTRO2B §13 한계 ② — 얇은 겹면은 noSnap)
    const b = new Builder(R('envelopes'), 0.0);
    for (let k = 0; k < ENVELOPES.sheets.length; k++) { b.push(envelopeMatrix(k)); envelopeSheet(b, k); b.pop(); }
    add(mesh(G, b, { noSnap: true }, 'envelopes', { foldable: true, center: [ENVELOPES.cx, top + 0.004, ENVELOPES.cz] }));
  }
  {
    // INTRO3A 삶의 단서 ②: 뒤집힌 사진 액자(선반 −z 끝, 앞면을 선반에 대고 엎음 — 뒤판·받침 다리만 보임, 사진·얼굴 0) — clues.js
    const b = new Builder(R('photo_frame'), 0.0);
    b.push(photoFrameMatrix()); photoFrameMesh(b); b.pop();
    add(mesh(G, b, {}, 'photo_frame', { foldable: true, center: [PHOTO_FRAME.cx, 1.40, PHOTO_FRAME.cz] }));
  }
  {
    // 휴대폰(화면 위)
    const b = new Builder(R('phone'), 0.0);
    const cx = -1.4, cz = -1.08;
    b.push(M.t(cx, top + 0.005, cz)).push(M.ry(0.32));
    b.box([0, 0, 0], [0.072, 0.009, 0.15], COL.phone);
    b.pop().pop();
    add(mesh(G, b, { noSnap: true }, 'phone', { foldable: true, center: [cx, top, cz] }));   // 화면(데칼)과 같은 기준으로 — 둘 다 스냅 제외
    const s = new Builder(R('screen'), 0.0);
    s.push(M.t(cx, top + 0.0108, cz)).push(M.ry(0.32));   // INTRO2: 휴대폰 윗면(top+0.0095) 위 1.3 mm(0.3 mm 는 lofi 정점 스냅에서 z-fighting)
    s.quad([-0.032, 0, 0.068], [0.032, 0, 0.068], [0.032, 0, -0.068], [-0.032, 0, -0.068], 0xffffff);
    s.pop().pop();
    add(mesh(G, s, { unlit: true, color: COL.screen, noSnap: true }, 'phone_screen', { foldable: true, center: [cx, top, cz], foldWith: 'phone' }));
    // INTRO3A 꺼진 화면의 반사(콘티 §3 C1·C2 ③ "화면 꺼짐, 반사만"): 글자·아이콘 0, 천장 형광등이 비스듬히 비친 띠 하나.
    // 화면 위 0.5 mm 의 평행사변형(무조명, 스냅 제외). 알림 빛(phone.glow)이 켜지면 main.js 가 화면과 같은 색으로 맞춰 띠가 사라진다.
    const rf = new Builder(R('phone_reflect'), 0.0);
    rf.push(M.t(cx, top + 0.0113, cz)).push(M.ry(0.32));
    const B = PHONE_REFLECT;
    for (const bd of B.bands) {
      const k = new THREE.Color(bd.color).r / new THREE.Color(B.color).r;   // 띠별 밝기 = 정점색 배율(재질 uColor = B.color)
      rf.quad([-0.032, 0, bd.z1], [0.032, 0, bd.z1 - B.skew], [0.032, 0, bd.z0 - B.skew], [-0.032, 0, bd.z0], new THREE.Color(k, k, k).getHex());
    }
    rf.pop().pop();
    add(mesh(G, rf, { unlit: true, color: B.color, noSnap: true }, 'phone_reflect', { foldable: true, center: [cx, top, cz], foldWith: 'phone' }));
  }
  {
    // 「트립 캔디」 봉지 — 반쯤 열린 파우치(위쪽 톱니 찢김), 앞면에 코인-눈 도안(글자 없음)
    const b = new Builder(R('bag'), 0.02);
    const cx = -1.27, cz = -1.18;
    b.push(M.t(cx, top + 0.002, cz)).push(M.ry(-0.5)).push(M.rx(-1.38));
    const W = 0.11, H = 0.15, nu = 6, nv = 7;
    const puff = (u, v) => 0.016 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(v / 0.9, 1));
    const P = (u, v, side) => {
      const tear = v > 0.92 ? 0 : 0;
      const zz = side * puff(u, v) + (side > 0 && v > 0.8 ? 0.012 * (v - 0.8) / 0.2 : 0);
      return [(u - 0.5) * W, v * H + tear, zz];
    };
    const colAt = (v, u) => (v < 0.5 ? COL.bagA : COL.bagB);
    for (const side of [1, -1]) {
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
        const c = colAt((v0 + v1) / 2, (u0 + u1) / 2);
        if (side > 0) b.quad(P(u0, v0, side), P(u1, v0, side), P(u1, v1, side), P(u0, v1, side), c, 0.04);
        else b.quad(P(u1, v0, side), P(u0, v0, side), P(u0, v1, side), P(u1, v1, side), c, 0.04);
      }
      // 찢긴 윗변(톱니)
      for (let i = 0; i < nu; i++) {
        const u0 = i / nu, u1 = (i + 1) / nu, um = (u0 + u1) / 2;
        const a = P(u0, 1, side), c = P(u1, 1, side), m = P(um, 1, side);
        m[1] += side > 0 ? 0.012 : 0.006;
        b.tri(a, c, m, COL.bagB, 0.04);
      }
    }
    // 안쪽(어두운 입구)
    b.quad(P(0.08, 0.98, -0.6), P(0.92, 0.98, -0.6), P(0.92, 0.98, 0.9), P(0.08, 0.98, 0.9), COL.bagIn, 0);
    // 앞면 도안: 코인 원판 + 눈(동공) — 상표 연상 없는 기하 도형
    const cxv = 0, cyv = H * 0.42, zf = 0.0175;
    const seg = 12;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      b.tri([cxv, cyv, zf], [cxv + Math.cos(a0) * 0.03, cyv + Math.sin(a0) * 0.03, zf * 0.92], [cxv + Math.cos(a1) * 0.03, cyv + Math.sin(a1) * 0.03, zf * 0.92], COL.coin, 0.03);
    }
    for (let i = 0; i < 6; i++) {
      const a0 = i / 6 * Math.PI * 2, a1 = (i + 1) / 6 * Math.PI * 2;
      b.tri([cxv, cyv, zf + 0.001], [cxv + Math.cos(a0) * 0.017, cyv + Math.sin(a0) * 0.009, zf + 0.0006], [cxv + Math.cos(a1) * 0.017, cyv + Math.sin(a1) * 0.009, zf + 0.0006], 0xf6f0e0, 0);
    }
    for (let i = 0; i < 6; i++) {
      const a0 = i / 6 * Math.PI * 2, a1 = (i + 1) / 6 * Math.PI * 2;
      b.tri([cxv, cyv, zf + 0.0016], [cxv + Math.cos(a0) * 0.007, cyv + Math.sin(a0) * 0.007, zf + 0.0012], [cxv + Math.cos(a1) * 0.007, cyv + Math.sin(a1) * 0.007, zf + 0.0012], COL.coinDark, 0);
    }
    b.pop().pop().pop();
    add(mesh(G, b, {}, 'bag', { foldable: true, center: [cx, top + 0.02, cz] }));
  }

  // 캔디 3알(봉지 밖 2, 봉지 입구 1) — 저폴리 보석. 하나(candy_pick)는 손이 집는다.
  // 위치 정본 = statics.js CANDY_REST(충돌 가드·집기 풀이와 공유). INTRO3A: candy_c 는 봉지 입구 밖 책상(집을 수 있는 자리)
  const candies = [
    { id: 'candy_pick', pos: CANDY_REST.candy_pick.slice(), col: COL.candyA, rot: 0.3 },
    { id: 'candy_b', pos: CANDY_REST.candy_b.slice(), col: COL.candyM, rot: 1.1 },
    { id: 'candy_c', pos: CANDY_REST.candy_c.slice(), col: COL.candyC, rot: 2.0 },
  ];
  for (const c of candies) {
    const g = new THREE.IcosahedronGeometry(0.0095, 0);
    g.scale(1, 0.82, 1);
    const n = g.attributes.position.count, cols = [];
    const rc = R(c.id);
    for (let i = 0; i < n; i += 3) { const k = 0.9 + rc() * 0.2; const cc = new THREE.Color(c.col); for (let j = 0; j < 3; j++) cols.push(cc.r * k, cc.g * k, cc.b * k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = makeMaterial(G, { side: THREE.DoubleSide, emissive: c.col, emissiveK: 0.12 });
    const m = new THREE.Mesh(g, mat);
    m.position.set(...c.pos);
    m.rotation.set(c.rot, c.rot * 1.7, 0.2);
    m.name = c.id;
    m.userData = { id: c.id, foldable: true, center: c.pos, rest: c.pos.slice(), restRot: [c.rot, c.rot * 1.7, 0.2] };
    add(m);
  }

  // 글림 실루엣 위치 마커(화면 중앙 하단, INTRO3C — CHAR1 §2.3: 둥근 머리 + 짧은 몸 + 안테나 둘, 별 끝). marker.form 으로 웅덩이→서기.
  // 크기는 C8 글림 스프라이트(게임 격자 ×GLIM_MARKER.k)와 실루엣 높이가 맞게 — 1380 에 2D 실루엣으로 교체될 때 크기가 튀지 않게
  {
    const K = GLIM_MARKER.k;
    const b = new Builder(R('marker'), 0.0);
    b.push(M.s(K));
    // 몸(아래 넓은 8각 기둥) + 다리 둘
    b.lathe([[0.075, 0.03], [0.085, 0.06], [0.075, 0.1], [0.05, 0.115]], 8, COL.marker, { capBottom: true, capTop: false });
    b.box([-0.035, 0.015, 0], [0.04, 0.03, 0.05], COL.marker);
    b.box([0.035, 0.015, 0], [0.04, 0.03, 0.05], COL.marker);
    // 둥근 머리(8각 lathe 구 근사): 중심 y 0.20, 반지름 0.105
    const hc = 0.2, hr = 0.105, ring = [];
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + Math.PI * i / 6; ring.push([Math.max(Math.cos(a) * hr, 0.0), hc + Math.sin(a) * hr]); }
    b.lathe(ring, 8, COL.marker, { capBottom: false, capTop: false });
    // 안테나 둘: 정수리 양옆에서 바깥 위로(가는 상자) + 끝 별(작은 상자 둘 겹침)
    for (const s of [-1, 1]) {
      b.push(M.t(s * 0.045, hc + 0.085, 0)).push(M.rz(-s * 0.45));
      b.box([0, 0.045, 0], [0.012, 0.09, 0.012], COL.marker);
      b.box([0, 0.095, 0], [0.034, 0.016, 0.012], COL.marker);
      b.box([0, 0.095, 0], [0.016, 0.034, 0.012], COL.marker);
      b.pop().pop();
    }
    b.pop();
    const m = mesh(G, b, { unlit: true, color: 0xffffff }, 'glim_marker', { foldable: false });
    m.position.set(0, 0.006, -0.6);
    add(m);
    const p = new Builder(R('puddle'), 0.0);
    p.lathe([[0.16, 0.0], [0.14, 0.004], [0.0, 0.005]], 10, 0xffffff, { capBottom: false, capTop: false, jitter: 0.25 });
    const pm = mesh(G, p, { unlit: true, color: 0xffffff, transparent: true }, 'puddle', { foldable: false });
    pm.position.set(0, 0.005, -0.6);
    add(pm);
  }
  return objs;
}
