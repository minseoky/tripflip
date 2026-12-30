// 왼손(S2, 책상 짚기) 배치 탐색: 카메라에서 다섯 손가락 끝이 화면에서 서로 떨어져 보이도록(이웃 손끝 화면 거리 최소값 최대화),
// 관절 한계·책상 위(손바닥 아래)·컵·영수증과 떨어짐을 지키는 손목 위치·회내·편위·굴곡을 찾는다. 결과를 timeline handL.* 에 옮긴다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/lefthand_search.mjs [iters]
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, restOffset } from '../../assets/intro3d/scene/actors.js';
import { placeCamera } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
import { stream } from '../../assets/intro3d/scene/prng.js';

const base = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const iters = +(process.argv[2] || 600);
const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
const set = (tl, k, v) => { for (const key of tl.tracks[k].keys) key[1] = Array.isArray(v) ? v.slice() : v; };
function score(x) {
  const tl = structuredClone(base);
  set(tl, 'handL.wrist', [x.wx, 0.765, x.wz]); set(tl, 'handL.pron', x.pron); set(tl, 'handL.dev', x.dev); set(tl, 'handL.flex', x.flex);
  const hd = tl.hands.find((h) => h.id === 'L');
  const off = restOffset(tl, hd);
  let worst = Infinity, pen = 0;
  for (const f of [120, 165, 209]) {
    placeCamera(cam, (n, g) => evalTrack(tl.tracks[n], g), handheld(tl.handheld, f, tl.meta.fps), f, W, H);
    const st = solveHand(tl, hd, f, off, false);
    if (st.viol.length) return { s: -1e9 };
    const pr = (v) => { const p = v.clone().project(cam); return new THREE.Vector2((p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H); };
    const tips = ['thumb', 'index', 'middle', 'ring', 'pinky'].map((n) => pr(new THREE.Vector3().setFromMatrixPosition(fingerChain(st.fr.H, n, st.spec.pose[n], st.fr.s).seg[2])));
    for (let i = 0; i < 4; i++) worst = Math.min(worst, tips[i].distanceTo(tips[i + 1]));
    const pc = pr(new THREE.Vector3(0, 0.045, 0).applyMatrix4(st.fr.H));
    if (pc.x < 80 || pc.x > W * 0.45 || pc.y < 120 || pc.y > H - 120) pen += 1;
    // 컵(-1.36,-0.62, r 0.06)·영수증(-1.42,-0.83) 에서 손바닥 중심 0.11 m 이상
    const p3 = new THREE.Vector3(0, 0.06, 0).applyMatrix4(st.fr.H);
    if (Math.hypot(p3.x + 1.36, p3.z + 0.62) < 0.12 || Math.hypot(p3.x + 1.42, p3.z + 0.83) < 0.14 || p3.x < -1.5 || p3.x > -1.06) pen += 1;
  }
  return { s: worst - 200 * pen, worst, pen };
}
let x = { wx: -1.10, wz: -0.80, pron: 60, dev: 10, flex: 0 }, best = score(x);
console.log('start', JSON.stringify(best));
const r = stream(5, 'lh');
const cl = (v, a, b) => Math.min(Math.max(v, a), b);
for (let it = 0; it < iters; it++) {
  const k = 1 - 0.8 * it / iters;
  const y = { wx: cl(x.wx + (r() - 0.5) * 0.08 * k, -1.2, -0.95), wz: cl(x.wz + (r() - 0.5) * 0.1 * k, -0.95, -0.55),
    pron: cl(x.pron + (r() - 0.5) * 20 * k, 40, 75), dev: cl(x.dev + (r() - 0.5) * 16 * k, -10, 28), flex: cl(x.flex + (r() - 0.5) * 16 * k, -15, 15) };   // 쉬는 손 범위(한계의 ~80% 안)
  const e = score(y);
  if (e.s > best.s) { best = e; x = y; }
}
console.log(JSON.stringify({ x: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, +v.toFixed(3)])), min_tip_px: +best.worst.toFixed(1), pen: best.pen }));
