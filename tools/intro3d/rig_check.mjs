// INTRO2 관절 가드 — 450프레임 전부, 손마다: 렌더 행렬에서 다시 잰 손목 굴곡/편위·전완 회내·팔꿈치·도달 + 손가락 관절 범위,
// 화면에서 본 전완–손 각(카메라 시점에서 '꺾여 보임'), 손의 화면 위치(좌/우)·엄지 방향, 손 크롭 상자(검토 시트용).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/rig_check.mjs [--out out/intro2/rig_check.json] [--w 1920 --h 1080]
// 위반 정의: rig.js limitViolations(관절 범위·타원 원뿔) + 화면 각 > SCREEN_LIMIT(손·전완이 둘 다 화면에서 충분히 길 때)
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../assets/intro3d/scene/actors.js';
import { placeCamera, ANAT } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { candyList } from '../../assets/intro3d/scene/actors.js';
import { CANDY_REST } from '../../assets/intro3d/scene/statics.js';

const SCREEN_LIMIT = 80, MIN_SEG_PX = 40;
const NEAR_MIN = 0.12;   // INTRO3B: 화면 안 손(팔 제외) 정점 ↔ 카메라 최소 거리(m) — near 0.03 보호·8각 단면 확대 방지(콘티 §3 C4)
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const out = opt('--out', 'out/intro2/rig_check.json');
const W = +opt('--w', 1920), Hh = +opt('--h', 1080);
// INTRO3: cuts[]·cN.* 가 있으면 렌더와 같은 해석본(scene/cuts.js)
const tl = resolveTimeline(JSON.parse(fs.readFileSync(opt('--timeline', 'assets/intro3d/timeline.json'), 'utf8')));
const [fa, fb] = opt('--frames', `0-${tl.meta.frames - 1}`).split('-').map(Number);
const P = (n, f) => evalTrack(tl.tracks[n], f);
const cam = new THREE.PerspectiveCamera(50, W / Hh, 0.03, 30);
// INTRO3A/3B: 캔디 여러 알(tl.candies[]) — 알마다 align 구간의 정렬 오프셋(main.js 와 같은 식)
const candies = candyList(tl).filter(Boolean);
const offs = candies.map((c) => pinchOffset(tl, CANDY_REST[c.id] || [-1.205, 0.7485, -1.035], c.attachFrame));
const offAt = (f) => { const i = candies.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]); return i >= 0 ? offs[i] : null; };
const off = offs[0] || new THREE.Vector3();
const restOffs = Object.fromEntries(tl.hands.map((hd) => [hd.id, restOffset(tl, hd)]));
const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * Hh, p.z]; };

const frames = [], viol = [];
for (let f = fa; f <= fb; f++) {
  placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, Hh);
  const row = { f, hands: {} };
  for (const hd of tl.hands) {
    if (!handVisible(tl, hd, f)) continue;
    const o = hd.id === 'R' ? offAt(f) : restOffs[hd.id];
    const st = solveHand(tl, hd, f, o);
    const { H, E, W: Wr, s } = st.fr;
    // 화면 각: 전완(팔꿈치→손목)과 손바닥(손목→중지 MCP)을 투영
    const mcp = new THREE.Vector3(0, ANAT.fingers.middle.mcp[1], 0).applyMatrix4(H);
    const e2 = proj(E), w2 = proj(Wr), m2 = proj(mcp);
    const a = [w2[0] - e2[0], w2[1] - e2[1]], b = [m2[0] - w2[0], m2[1] - w2[1]];
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    const scr = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / Math.max(la * lb, 1e-9)))) * 180 / Math.PI;
    const scrChecked = la > MIN_SEG_PX && lb > MIN_SEG_PX * 0.5 && e2[2] < 1 && w2[2] < 1;
    // 화면 위치·엄지 방향(손바닥 가운데 → 엄지 MCP)
    const palmC = new THREE.Vector3(0, 0.045, 0).applyMatrix4(H);
    const th = fingerChain(H, 'thumb', st.spec.pose.thumb, s);
    const thM = new THREE.Vector3().setFromMatrixPosition(th.seg[1]);
    const pc = proj(palmC), tm = proj(thM);
    const tdx = tm[0] - pc[0], tdy = tm[1] - pc[1];
    const thumbDir = Math.abs(tdx) >= Math.abs(tdy) ? (tdx < 0 ? 'left' : 'right') : (tdy < 0 ? 'up' : 'down');
    // 손등이 카메라를 보는가(손등 법선 · 카메라 방향)
    const dorsal = new THREE.Vector3().setFromMatrixColumn(H, 2);
    const toCam = cam.position.clone().sub(palmC).normalize();
    // 크롭 상자: 손(팔 제외) 정점 투영의 경계 + 여백
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, inView = 0, n = 0, nearMin = Infinity;
    for (let i = 0; i < st.data.tip.length; i += 3) {
      if (st.data.tip[i] < -1.5) continue;
      const pv = new THREE.Vector3(st.data.pos[3 * i], st.data.pos[3 * i + 1], st.data.pos[3 * i + 2]);
      const q = proj(pv);
      n++;
      if (q[2] > 1 || q[2] < -1) continue;
      if (q[0] >= 0 && q[0] <= W && q[1] >= 0 && q[1] <= Hh) nearMin = Math.min(nearMin, pv.distanceTo(cam.position));
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
      if (q[0] >= 0 && q[0] <= W && q[1] >= 0 && q[1] <= Hh) inView++;
    }
    // 손가락 상자(손가락 캡슐 끝점 투영) — S3 녹는 손끝 크롭용
    let f0 = [Infinity, Infinity], f1 = [-Infinity, -Infinity];
    for (const c of st.caps()) for (const v of [c.a, c.b]) { const q = proj(v); f0 = [Math.min(f0[0], q[0]), Math.min(f0[1], q[1])]; f1 = [Math.max(f1[0], q[0]), Math.max(f1[1], q[1])]; }
    const m = st.m;
    const h = {
      fingers_box: [Math.round(f0[0]), Math.round(f0[1]), Math.round(f1[0]), Math.round(f1[1])],
      flex: +m.flex.toFixed(2), dev: +m.dev.toFixed(2), align: +m.align.toFixed(2), pron: +m.pron.toFixed(2), elbow: +m.elbow.toFixed(2), reach_mm: +(m.reach * 1000).toFixed(2),
      screen_angle: +scr.toFixed(1), screen_checked: scrChecked, screen_side: pc[0] < W / 2 ? 'left' : 'right', palm_px: [Math.round(pc[0]), Math.round(pc[1])], elbow_px: [Math.round(e2[0]), Math.round(e2[1])],
      thumb_dir: thumbDir, dorsal_to_camera: +dorsal.dot(toCam).toFixed(3), in_view_frac: +(inView / Math.max(n, 1)).toFixed(3),
      box: Number.isFinite(x0) ? [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)] : null,
      viol: st.viol.slice(),
    };
    if (scrChecked && scr > SCREEN_LIMIT) h.viol.push(`screen wrist angle ${scr.toFixed(1)}`);
    h.near_cam_m = Number.isFinite(nearMin) ? +nearMin.toFixed(4) : null;
    if (nearMin < NEAR_MIN) h.viol.push(`near camera ${(nearMin * 100).toFixed(1)}cm`);
    for (const v of h.viol) viol.push({ frame: f, hand: hd.id, v });
    row.hands[hd.id] = h;
  }
  // 컵라면(젓가락 포함) 화면 상자 — S1·S2 젓가락 크롭용
  {
    let r0 = [Infinity, Infinity], r1 = [-Infinity, -Infinity], ok = true;
    for (const dx of [-0.12, 0.12]) for (const dz of [-0.12, 0.12]) for (const y of [0.74, 0.74 + 0.17]) {
      const q = proj(new THREE.Vector3(-1.36 + dx, y, -0.62 + dz));
      if (q[2] > 1 || q[2] < -1) ok = false;
      r0 = [Math.min(r0[0], q[0]), Math.min(r0[1], q[1])]; r1 = [Math.max(r1[0], q[0]), Math.max(r1[1], q[1])];
    }
    if (ok && r1[0] > 0 && r0[0] < W && r1[1] > 0 && r0[1] < Hh) row.ramen_box = [Math.round(r0[0]), Math.round(r0[1]), Math.round(r1[0]), Math.round(r1[1])];
  }
  frames.push(row);
}
const handFrames = frames.filter((r) => Object.keys(r.hands).length);
const ext = (id, k, fn) => { const xs = handFrames.map((r) => r.hands[id]).filter(Boolean).map((h) => h[k]); return xs.length ? +fn(...xs).toFixed(2) : null; };
const summary = {};
for (const hd of tl.hands) {
  summary[hd.id] = { handedness: hd.handedness, frames: handFrames.filter((r) => r.hands[hd.id]).length,
    flex: [ext(hd.id, 'flex', Math.min), ext(hd.id, 'flex', Math.max)], dev: [ext(hd.id, 'dev', Math.min), ext(hd.id, 'dev', Math.max)],
    pron: [ext(hd.id, 'pron', Math.min), ext(hd.id, 'pron', Math.max)], elbow: [ext(hd.id, 'elbow', Math.min), ext(hd.id, 'elbow', Math.max)],
    align_max: ext(hd.id, 'align', Math.max), screen_angle_max_checked: +Math.max(0, ...handFrames.map((r) => r.hands[hd.id]).filter((h) => h && h.screen_checked).map((h) => h.screen_angle)).toFixed(1) };
}
const res = { w: W, h: Hh, limits: { screen: SCREEN_LIMIT, near_cam_m: NEAR_MIN }, frames_range: [fa, fb], align_offsets_mm: Object.fromEntries(candies.map((c, i) => [c.id, +(offs[i].length() * 1000).toFixed(2)])), pinch_align_offset_mm: +(off.length() * 1000).toFixed(2), violations: viol.length, violation_frames: [...new Set(viol.map((v) => v.frame))], viol: viol.slice(0, 60), summary, frames };
fs.writeFileSync(out, JSON.stringify(res));
console.log(JSON.stringify({ violations: res.violations, violation_frames: res.violation_frames.slice(0, 30), first: viol.slice(0, 8), summary }, null, 1));
process.exitCode = viol.length ? 1 : 0;
