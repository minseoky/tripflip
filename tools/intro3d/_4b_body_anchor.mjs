// INTRO4B 진단(임시): 1500 f 전 프레임에서 카메라·눈(body)·어깨·팔꿈치·손목·손바닥·엄지의 월드/화면 좌표를 뽑아
// 컷 경계(및 임의 프레임 쌍)의 "몸 위치 점프"를 수치화한다. 렌더 없음, timeline_1500.json 만 읽음.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/_4b_body_anchor.mjs [--out out/intro4b/body_anchor.json]
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset, candyList } from '../../assets/intro3d/scene/actors.js';
import { placeCamera, ANAT } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
import { headState, BODY, bodyToWorld } from '../../assets/intro3d/scene/body.js';
import { CANDY_REST } from '../../assets/intro3d/scene/statics.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const out = opt('--out', 'out/intro4b/body_anchor.json');
const W = 960, Hh = 540;   // 러프 해상도(화면 좌표는 비율로도 저장)
const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline_1500.json', 'utf8'));
const P = (n, f) => evalTrack(tl.tracks[n], f);
const A = (n, f, d) => (tl.tracks[n] ? evalTrack(tl.tracks[n], f) : d);
const cam = new THREE.PerspectiveCamera(50, W / Hh, 0.03, 30);
const candies = candyList(tl).filter(Boolean);
const offs = candies.map((c) => pinchOffset(tl, CANDY_REST[c.id] || [-1.205, 0.7485, -1.035], c.attachFrame));
const offAt = (f) => { const i = candies.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]); return i >= 0 ? offs[i] : null; };
const restOffs = Object.fromEntries(tl.hands.map((hd) => [hd.id, restOffset(tl, hd)]));
const proj = (v) => { const p = v.clone().project(cam); return [+(p.x * 0.5 + 0.5).toFixed(4), +(1 - (p.y * 0.5 + 0.5)).toFixed(4), +p.z.toFixed(4)]; };
const r3 = (v) => (Array.isArray(v) ? v.map((x) => +x.toFixed(4)) : [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)]);

const rows = [];
for (let f = 0; f < tl.meta.frames; f++) {
  const hh = handheld(tl.handheld, f, tl.meta.fps);
  const { pos, tgt } = placeCamera(cam, P, hh, f, W, Hh);
  const dir = new THREE.Vector3(tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]).normalize();
  const yaw = Math.atan2(-dir.x, -dir.z) * 180 / Math.PI;   // three 관례: -z 가 앞
  const pitch = Math.asin(dir.y) * 180 / Math.PI;
  const row = { f, cam: { pos: r3(pos), tgt: r3(tgt), fov: +P('cam.fov', f).toFixed(2), roll: +P('cam.roll', f).toFixed(2), ortho: +A('cam.ortho', f, 0).toFixed(3), shake: +P('cam.shake', f).toFixed(2), yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2) } };
  // 보이지 않는 몸(의자 축 기준): 눈·입·어깨 월드
  const byaw = A('body.yaw', f, 0), lean = A('body.lean', f, 0);
  const hs = headState(byaw, lean);
  const phi = byaw * Math.PI / 180;
  row.body = { yaw: +byaw.toFixed(2), lean: +lean.toFixed(3), eye: r3(hs.eye), mouth: r3(hs.mouth), shoulderR: r3(bodyToWorld(BODY.shoulderR, phi)), shoulderL: r3(bodyToWorld(BODY.shoulderL, phi)) };
  row.body.camToEye_m = +Math.hypot(pos[0] - hs.eye[0], pos[1] - hs.eye[1], pos[2] - hs.eye[2]).toFixed(4);
  row.hands = {};
  for (const hd of tl.hands) {
    const vis = handVisible(tl, hd, f);
    const o = hd.id === 'R' ? offAt(f) : restOffs[hd.id];
    const st = solveHand(tl, hd, f, o, false);
    const { H, E, W: Wr, S, s } = st.fr;
    const palmC = new THREE.Vector3(0, 0.045, 0).applyMatrix4(H);
    const th = fingerChain(H, 'thumb', st.spec.pose.thumb, s);
    const thM = new THREE.Vector3().setFromMatrixPosition(th.seg[1]);
    const mid = fingerChain(H, 'middle', st.spec.pose.middle, s);
    const midTip = new THREE.Vector3().setFromMatrixPosition(mid.tip);
    const dorsal = new THREE.Vector3().setFromMatrixColumn(H, 2);
    const toCam = cam.position.clone().sub(palmC).normalize();
    row.hands[hd.id] = {
      visible: vis,
      shoulder: r3(S), elbow: r3(E), wrist: r3(Wr), palm: r3(palmC), thumbMcp: r3(thM), midTip: r3(midTip),
      scr: { shoulder: proj(S), elbow: proj(E), wrist: proj(Wr), palm: proj(palmC), thumbMcp: proj(thM), midTip: proj(midTip) },
      pron: +st.m.pron.toFixed(1), flex: +st.m.flex.toFixed(1), dev: +st.m.dev.toFixed(1), elbowAng: +st.m.elbow.toFixed(1),
      dorsalToCam: +dorsal.dot(toCam).toFixed(3),
      shoulderToCam_m: +S.distanceTo(cam.position).toFixed(4),
      wristToCam_m: +Wr.distanceTo(cam.position).toFixed(4),
      // 트랙 어깨 vs 몸 틀 어깨(의자 회전 반영) 차
      shoulderVsBody_m: +S.distanceTo(new THREE.Vector3(...(hd.id === 'R' ? row.body.shoulderR : row.body.shoulderL))).toFixed(4),
      pose: +P(`${hd.prefix}.pose`, f).toFixed(3),
    };
  }
  row.melt = +A('hand.melt', f, 0).toFixed(3);
  row.armMelt = +A('hand.armMelt', f, 0).toFixed(3);
  row.bag = { desk: +A('bag.desk', f, 1).toFixed(2), grab: +A('bag.grab', f, 0).toFixed(2), held: +A('bag.held', f, 0).toFixed(2) };
  rows.push(row);
}
fs.writeFileSync(out, JSON.stringify({ w: W, h: Hh, cutTable: tl.cutTable, shots: tl.shots.map((s) => [s.id, s.start, s.end, !!s.cutIn, !!s.jump]), rows }));

// ---- 컷 경계·지정 쌍의 점프 표 ----
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const d2 = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * Hh);
const angDiff = (a, b) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
const bounds = [];
for (const s of tl.shots) if (s.start > 0) bounds.push([s.start - 1, s.start, s.id]);
const lines = [];
lines.push('| 경계 | 프레임 | cam.pos 이동(m) | yaw/pitch 변화(°) | fov | 눈↔카메라(m) 전/후 | R 어깨 이동(m) | R 손목 이동(m) | R 손바닥 화면 이동(px@960) | R 보임 전/후 | L 보임 전/후 | 공간 |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [a, b, id] of bounds) {
  const ra = rows[a], rb = rows[b];
  const camMove = d3(ra.cam.pos, rb.cam.pos);
  const R0 = ra.hands.R, R1 = rb.hands.R, L0 = ra.hands.L, L1 = rb.hands.L;
  const shMove = d3(R0.shoulder, R1.shoulder), wrMove = d3(R0.wrist, R1.wrist);
  const palmPx = R0.visible && R1.visible ? d2(R0.scr.palm, R1.scr.palm).toFixed(0) : (R0.visible || R1.visible ? '(한쪽만 보임)' : '—');
  const space = camMove < 0.05 ? '같은 자리' : camMove < 0.6 ? '같은 방·다른 자리' : '다른 위치';
  lines.push(`| ${id} | ${a}→${b} | ${camMove.toFixed(3)} | ${angDiff(rb.cam.yaw, ra.cam.yaw).toFixed(1)} / ${(rb.cam.pitch - ra.cam.pitch).toFixed(1)} | ${ra.cam.fov}→${rb.cam.fov} | ${ra.body.camToEye_m}→${rb.body.camToEye_m} | ${shMove.toFixed(3)} | ${wrMove.toFixed(3)} | ${palmPx} | ${R0.visible ? '○' : '×'}/${R1.visible ? '○' : '×'} | ${L0.visible ? '○' : '×'}/${L1.visible ? '○' : '×'} | ${space} |`);
}
// 프레임 간 최대 이동(컷 내부) — 손바닥 화면 속도·카메라 yaw 속도
lines.push('');
lines.push('## 컷 내부 프레임 간 최대 변화(손이 보이는 프레임만)');
lines.push('| 컷 | R 손바닥 화면 속도 최대(px/f@960, 프레임) | cam yaw 속도 최대(°/f, 프레임) | cam pos 속도 최대(m/f, 프레임) | R 어깨 이동 합(m) | R 어깨↔몸틀 어깨 차 최대(m) |');
lines.push('|---|---|---|---|---|---|');
for (const c of tl.cutTable) {
  let pm = 0, pf = -1, ym = 0, yf = -1, cm = 0, cf = -1, shSum = 0, sbMax = 0;
  for (let f = c.start + 1; f <= c.end; f++) {
    const a = rows[f - 1], b = rows[f];
    if (a.hands.R.visible && b.hands.R.visible) { const v = d2(a.hands.R.scr.palm, b.hands.R.scr.palm); if (v > pm) { pm = v; pf = f; } shSum += d3(a.hands.R.shoulder, b.hands.R.shoulder); }
    const yv = Math.abs(angDiff(b.cam.yaw, a.cam.yaw)); if (yv > ym) { ym = yv; yf = f; }
    const cv = d3(a.cam.pos, b.cam.pos); if (cv > cm) { cm = cv; cf = f; }
    if (b.hands.R.visible) sbMax = Math.max(sbMax, b.hands.R.shoulderVsBody_m);
  }
  lines.push(`| ${c.id} ${c.start}–${c.end} | ${pm.toFixed(1)} (f${pf}) | ${ym.toFixed(2)} (f${yf}) | ${cm.toFixed(4)} (f${cf}) | ${shSum.toFixed(3)} | ${sbMax.toFixed(3)} |`);
}
// 1인칭 구간: 카메라 ↔ 눈 거리, 어깨 ↔ 카메라 상대 위치(카메라 로컬)
lines.push('');
lines.push('## 1인칭 구간(C4–C5) 샘플: 카메라 ↔ 몸 틀 눈 거리, R 어깨의 카메라 로컬 좌표(x 오른쪽·y 위·z 뒤, m)');
lines.push('| f | cam↔eye(m) | body.yaw | R 어깨 cam-local | R 손목 cam-local | R 손바닥 화면(x,y) | R 어깨 화면(x,y) | melt |');
lines.push('|---|---|---|---|---|---|---|---|');
for (const f of [510, 530, 545, 560, 582, 600, 615, 629, 630, 660, 700, 750, 800, 850, 866, 880, 899]) {
  const r = rows[f];
  placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, Hh);
  const inv = cam.matrixWorld.clone().invert();
  const loc = (p) => r3(new THREE.Vector3(...p).applyMatrix4(inv));
  lines.push(`| ${f} | ${r.body.camToEye_m} | ${r.body.yaw} | ${JSON.stringify(loc(r.hands.R.shoulder))} | ${JSON.stringify(loc(r.hands.R.wrist))} | ${r.hands.R.scr.palm.slice(0, 2)} | ${r.hands.R.scr.shoulder.slice(0, 2)} | ${r.melt} |`);
}
fs.writeFileSync(out.replace(/\.json$/, '.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
