// INTRO3B C3 왼손(책상 짚기) 자세 탐색: 낮춘 어깨 너머 카메라에서 손가락이 단축돼 실루엣 5 가 안 나옴(r4) → 손가락이 화면에서 길게 보이는 자세.
// 점수 = 손가락 4개의 화면 길이(MCP→끝) 최솟값 / 손바닥 화면 너비. 조건: 관절 한계 0, 손바닥이 화면 왼쪽 아래(x 0.06–0.3). 충돌은 collision_check 가 확인.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_lhand_search.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { solveHand, restOffset } from '../../assets/intro3d/scene/actors.js';
import { placeCamera } from '../../assets/intro3d/scene/rig.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';

const base = resolveTimeline(JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8')));
const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
const pr = (v) => { const p = v.clone().project(cam); return new THREE.Vector2((p.x * 0.5 + 0.5) * W, (0.5 - p.y * 0.5) * H); };
const hd = base.hands.find((h) => h.id === 'L');
const res = [];
for (const z of [-0.70, -0.76, -0.82]) for (const x of [-1.04, -1.08, -1.12]) for (const dev of [0, 15, 30]) for (const flex of [-25, -10]) for (const pron of [50, 70]) for (const sz of [-0.78]) for (const pole of [[0.2, -0.6, 0.8], [0.5, -0.2, 0.8], [0.3, 0.1, 0.9], [0.8, -0.3, 0.5], [0.6, 0.2, 0.6]]) {
  const tl = structuredClone(base);
  const set = (n, v) => { tl.tracks['handL.' + n] = { interp: 'step', keys: [[0, v]] }; };
  set('wrist', [x, 0.765, z]); set('dev', dev); set('flex', flex); set('pron', pron); set('shoulder', [-0.74, 1.04, sz]); set('pole', pole);
  const off = restOffset(tl, hd);
  let worst = null;
  for (const F of [330, 509]) {
  placeCamera(cam, (n, f) => evalTrack(base.tracks[n], f), {}, F, W, H);
  const st = solveHand(tl, hd, F, off, false);
  if (st.viol.length) { worst = null; break; }
  // 팔이 책상 모서리(x −1.02, y 0.74)를 넘을 때 소매(반지름 4.9 cm)가 위로 지나가게: 모서리 위치에서 팔 축 높이 ≥ 0.74 + 0.055
  { const E = st.fr.E, Wr = st.fr.W; const t = (-1.02 - Wr.x) / (E.x - Wr.x); if (t > 0 && t < 1) { const yAt = Wr.y + (E.y - Wr.y) * t; if (yAt < 0.795) { worst = null; break; } } else if (E.x < -1.02 && E.y < 0.80) { worst = null; break; } }
  const Hm = st.fr.H;
  // 이웃 손가락 사이 화면 틈(px): 중위 마디 가운데끼리 거리 − 두 손가락 폭(투영 반지름 2개). 엄지는 따로(검지와)
  const mid = (f) => { const ch = fingerChain(Hm, f, st.spec.pose[f], st.fr.s); const a = new THREE.Vector3().setFromMatrixPosition(ch.seg[1]), b = new THREE.Vector3().setFromMatrixPosition(ch.seg[2]); return a.add(b).multiplyScalar(0.5); };
  const pxPerM = pr(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm)).distanceTo(pr(new THREE.Vector3(0.01, 0.045, 0).applyMatrix4(Hm))) / 0.01;
  const fs4 = ['index', 'middle', 'ring', 'pinky'];
  const lens = [0, 1, 2].map((i) => pr(mid(fs4[i])).distanceTo(pr(mid(fs4[i + 1]))) - 2 * 0.0085 * pxPerM);
  const palmW = pr(new THREE.Vector3(-0.03 * st.fr.s, 0.085, 0).applyMatrix4(Hm)).distanceTo(pr(new THREE.Vector3(0.03 * st.fr.s, 0.08, 0).applyMatrix4(Hm)));
  const pc = pr(new THREE.Vector3(0, 0.045, 0).applyMatrix4(Hm));
  if (pc.x / W < 0.12 || pc.x / W > 0.32 || pc.y / H > 0.88) { worst = null; break; }
  const sc = Math.min(...lens);
  if (!worst || sc < worst.s) worst = { s: sc, pc, lens };
  }
  if (!worst) continue;
  { const { pc, lens } = worst;
  res.push({ s: +worst.s.toFixed(3), pole, x, z, dev, flex, pron, sz, off_y: +off.y.toFixed(4), palm: [+(pc.x / W).toFixed(2), +(pc.y / H).toFixed(2)], lens: lens.map((v) => Math.round(v)) }); }
}
res.sort((a, b) => b.s - a.s);
console.log(res.length);
for (const r of res.slice(0, 10)) console.log(JSON.stringify(r));
