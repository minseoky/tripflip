// INTRO3B 진단: 프레임 f 에서 화면 안에 있는 손 정점 중 카메라에 가장 가까운 것(거리·화면 위치·손가락 tip 값)
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_near_probe.mjs 536
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { solveHand } from '../../assets/intro3d/scene/actors.js';
import { placeCamera } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';
const tl = resolveTimeline(JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8')));
const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.03, 30);
for (const f of process.argv.slice(2).map(Number)) {
  placeCamera(cam, (n, x) => evalTrack(tl.tracks[n], x), handheld(tl.handheld, f, 30), f, 16, 9);
  const st = solveHand(tl, tl.hands[0], f, null);
  let best = null;
  for (let i = 0; i < st.data.tip.length; i++) {
    if (st.data.tip[i] < -1.5) continue;
    const p = new THREE.Vector3(st.data.pos[3 * i], st.data.pos[3 * i + 1], st.data.pos[3 * i + 2]);
    const q = p.clone().project(cam);
    if (q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) continue;
    const d = p.distanceTo(cam.position);
    if (!best || d < best.d) best = { d: +d.toFixed(3), x: +(q.x * 0.5 + 0.5).toFixed(2), y: +(0.5 - q.y * 0.5).toFixed(2), tip: +st.data.tip[i].toFixed(2) };
  }
  console.log(f, JSON.stringify(best), 'pad', st.data.pinchPad.toArray().map((v) => v.toFixed(3)).join(','), 'cam', cam.position.toArray().map((v) => v.toFixed(3)).join(','));
}
