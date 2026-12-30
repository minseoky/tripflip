// INTRO3A 캔디 b·c 집기 포즈 풀이(콘티 §3 C3 2·3알째) — INTRO2 pinch_world_solve.mjs 규약 그대로:
//   엄지·검지 말단 캡슐이 캔디 구(8.5 mm)에 0–0.3 mm 로 닿음, 다른 마디는 캔디·책상·봉지·남은 캔디·휴대폰·영수증에서 떨어짐(0.4 mm 여유),
//   지문이 서로를 향함, 지문 간격 17 mm, 손목 타원 ≤ 0.85, 관절 한계·도달·팔꿈치 위반 0.
// 어깨·팔꿈치 방향(pole)은 앰버 집기(INTRO2 S2 attachFrame 158)와 같은 몸 자세로 고정하고, 손목 목표는 앰버 때의 '손목 − 캔디' 상대 위치에서 출발해
// 정렬 고정점 반복(pinchOffset)으로 지문 중점을 캔디 중심에 맞춘 뒤 그 값을 키로 쓴다(정렬 오프셋 ≈ 0 으로 넘겨줌).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/pinch_candy_solve.mjs [iters=3000] [--write]
//   --write → assets/intro3d/scene/candy_pinch.js(생성 파일) 갱신. 결과 JSON 은 stdout.
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, pinchOffset } from '../../assets/intro3d/scene/actors.js';
import { capsule, penCapsuleShape, sdBox } from '../../assets/intro3d/scene/collide.js';
import { LIMITS } from '../../assets/intro3d/scene/rig.js';
import { stream } from '../../assets/intro3d/scene/prng.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
import { pinchScene, CANDY_R, PINCH_GAP } from '../../assets/intro3d/scene/statics.js';

const base = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const iters = +(process.argv[2] || 3000);
const write = process.argv.includes('--write');
const L = LIMITS;
const F0 = base.candy.attachFrame;
const pinchIdx = base.handPoses.findIndex((p) => p.name === 'pinch');
const at = (n) => evalTrack(base.tracks[n], F0);
const shoulder = at('hand.shoulder'), pole = at('hand.pole');
const amberRest = [-1.205, 0.74 + 0.0085, -1.035];
const nrm = (S2) => new THREE.Vector3(0, 0, -1).transformDirection(S2);

// 고정 자세 timeline(트랙 = 상수 키 하나): 풀이·테스트가 같은 함수를 쓴다
export function poseTimeline(x, poseName = 'pinch_x') {
  const tl = structuredClone(base);
  const pf = structuredClone(base.handPoses[pinchIdx].fingers);
  pf.thumb = x.thumb; pf.index = [...x.index, -3];
  for (const f of ['middle', 'ring', 'pinky']) pf[f] = base.handPoses[pinchIdx].fingers[f].map((v, i) => (i < 3 ? Math.min(v * x.curl, [L.mcp, L.pip, L.dip][i][1] - 2) : v));
  tl.handPoses.push({ name: poseName, fingers: pf });
  const k = (v, interp = 'qh') => ({ interp, keys: [[0, v]] });
  Object.assign(tl.tracks, { 'hand.visible': k(1, 'step'), 'hand.wrist': k(x.wrist), 'hand.shoulder': k(shoulder), 'hand.pole': k(pole),
    'hand.pron': k(x.pron), 'hand.flex': k(x.flex), 'hand.dev': k(x.dev), 'hand.pose': k(tl.handPoses.length - 1), 'hand.tremor': k(0) });
  tl.candy = { ...tl.candy, attachFrame: 0 };
  return { tl, fingers: pf };
}

function evaluate(x, id) {
  const S = pinchScene(id);
  const { tl } = poseTimeline(x);
  const hd = tl.hands.find((h) => h.id === 'R');
  const off = pinchOffset(tl, S.candy, 0);
  const st = solveHand(tl, hd, 0, off);
  let pen = 0, touch = 0, worst = null;
  const contact = {}, cs = new THREE.Vector3(...S.candy), ball = { name: 'candy', sd: (p) => p.distanceTo(cs) - CANDY_R };
  for (const c of st.caps()) {
    const cap = capsule(c.name, c.a, c.b, c.r);
    for (const sh of S.obstacles) { const q = penCapsuleShape(cap, sh, 0.001).pen + 0.0004; if (q > pen) { pen = q; worst = `${c.name}~${sh.name}`; } }
    const pc = penCapsuleShape(cap, ball, 0.0005).pen;
    contact[c.name] = pc;
    if (c.name === 'thumb2' || c.name === 'index2') touch += ((pc - 0.00015) / 0.0002) ** 2;
    else touch += (Math.max(0, pc + 0.0003) / 0.0002) ** 2;
  }
  const gap = st.data.padGap, P = st.data.pads;
  const dir = P.thumb.clone().sub(P.index).normalize();
  const ti = fingerChain(st.fr.H, 'index', st.spec.pose.index, st.fr.s), tt = fingerChain(st.fr.H, 'thumb', st.spec.pose.thumb, st.fr.s);
  const aim = (1 - nrm(ti.seg[2]).dot(dir)) + (1 + nrm(tt.seg[2]).dot(dir));
  const wr = Math.hypot(x.flex >= 0 ? x.flex / L.wristFlex : x.flex / L.wristExt, x.dev >= 0 ? x.dev / L.wristUlnar : x.dev / L.wristRadial);
  const viol = st.viol.length;
  const prior = [[x.thumb[0], 38], [x.thumb[1], 25], [x.thumb[2], 18], [x.thumb[3], 15], [x.index[0], 40], [x.index[1], 45], [x.index[2], 22]].reduce((a, [v, p]) => a + ((v - p) / 20) ** 2, 0);
  const s = touch + 0.2 * ((gap - PINCH_GAP) / 0.0015) ** 2 + (Math.max(0, pen) / 0.0003) ** 2 + 3 * aim + 0.3 * prior + 40 * Math.max(0, wr - 0.85) ** 2
    + ((x.index[2] - 0.6 * x.index[1]) / 30) ** 2 + 50 * viol + (off.length() / 0.03) ** 2;
  return { s, gap, pen, aim, wr, viol, off, st, worst, contact };
}

function solve(id, seed) {
  const S = pinchScene(id);
  const p0 = base.handPoses[pinchIdx].fingers;
  const w0 = at('hand.wrist').map((v, i) => v - amberRest[i] + S.candy[i]);
  let x = { thumb: p0.thumb.slice(), index: p0.index.slice(0, 3), curl: 1.1, pron: at('hand.pron'), flex: at('hand.flex'), dev: at('hand.dev'), wrist: w0 };
  let best = evaluate(x, id);
  const r = stream(seed, 'pinch_' + id);
  const cl = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  for (let it = 0; it < iters; it++) {
    const k = 1 - 0.85 * it / iters;
    const y = {
      thumb: x.thumb.map((v, n) => cl(v + (r() - 0.5) * 10 * k, ...[L.thumbAbd, L.thumbFlex, L.thumbMcp, L.thumbIp][n])),
      index: x.index.map((v, n) => cl(v + (r() - 0.5) * 10 * k, ...[L.mcp, L.pip, L.dip][n])),
      curl: cl(x.curl + (r() - 0.5) * 0.1 * k, 0.9, 1.35),
      pron: cl(x.pron + (r() - 0.5) * 10 * k, -70, 80), flex: cl(x.flex + (r() - 0.5) * 10 * k, -50, 60), dev: cl(x.dev + (r() - 0.5) * 8 * k, -15, 30),
      wrist: x.wrist.map((v) => v + (r() - 0.5) * 0.02 * k),
    };
    const e = evaluate(y, id);
    if (e.s < best.s) { best = e; x = y; }
  }
  // 정렬 오프셋을 손목 키에 흡수(넘겨받는 쪽은 오프셋 ≈ 0)
  let wrist = x.wrist.slice(), fin = best;
  for (let k = 0; k < 4; k++) { wrist = wrist.map((v, i) => v + fin.off.getComponent(i)); fin = evaluate({ ...x, wrist }, id); }   // 고정점(손목 이동 → IK 자세 변화) 반복
  const R = (a, d = 1) => a.map((v) => +v.toFixed(d));
  const { fingers } = poseTimeline(x);
  return { id, candy: S.candy, pose: Object.fromEntries(Object.entries(fingers).map(([k, v]) => [k, R(v)])), wrist: R(wrist, 4), shoulder, pole,
    pron: +x.pron.toFixed(1), flex: +x.flex.toFixed(1), dev: +x.dev.toFixed(1),
    metrics: { thumb_contact_mm: +(fin.contact.thumb2 * 1000).toFixed(3), index_contact_mm: +(fin.contact.index2 * 1000).toFixed(3),
      other_candy_max_mm: +(Math.max(...Object.entries(fin.contact).filter(([k]) => k !== 'thumb2' && k !== 'index2').map(([, v]) => v)) * 1000).toFixed(2),
      gap_mm: +(fin.gap * 1000).toFixed(2), obstacle_pen_mm: +((fin.pen - 0.0004) * 1000).toFixed(2), obstacle_worst: fin.worst, aim: +fin.aim.toFixed(3), wrist_ellipse: +fin.wr.toFixed(3),
      limit_violations: fin.viol, residual_align_mm: +(fin.off.length() * 1000).toFixed(2), score: +fin.s.toFixed(3) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = { candy_b: solve('candy_b', 21), candy_c: solve('candy_c', 31) };
  console.log(JSON.stringify(out, null, 1));
  if (write) {
    const body = `// INTRO3A 캔디 b·c 집기 자세(생성: tools/intro3d/pinch_candy_solve.mjs --write — 손편집 금지, 풀이를 다시 돌린다).
// 각 항목: 손 포즈(timeline handPoses 'pinch_b'·'pinch_c' 와 같아야 함 — 테스트 고정), attach 프레임의 손목 목표·어깨·pole·회내·굴곡·편위.
// C3 담당(INTRO3B)은 attachFrame 키에 이 값을 넣고 candies[].align 구간을 잡는다(정렬 오프셋 ≈ 0 — residual_align_mm).
export const CANDY_PINCH = ${JSON.stringify(out, null, 1)};
`;
    fs.writeFileSync('assets/intro3d/scene/candy_pinch.js', body);
    console.error('wrote assets/intro3d/scene/candy_pinch.js');
  }
}
