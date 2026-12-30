// 카메라 구도 미리보기(렌더 없이): 프레임별 어깨·팔꿈치·손바닥·캔디·컵라면의 화면 좌표(1920×1080 기준, 화면 밖이면 표시).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/frame_probe.mjs 120,158,209 ['{"cam.pos":[...],"cam.target":[...],"cam.fov":40}']
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../assets/intro3d/scene/actors.js';
import { placeCamera } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';

const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const ov = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const W = 1920, H = 1080, cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
const P = (n, f) => (n in ov ? ov[n] : evalTrack(tl.tracks[n], f));
const off = pinchOffset(tl, [-1.205, 0.7485, -1.035]);
const ro = Object.fromEntries(tl.hands.map((h) => [h.id, restOffset(tl, h)]));
for (const f of process.argv[2].split(',').map(Number)) {
  placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, H);
  const pr = (v) => { const p = v.clone().project(cam); const x = Math.round((p.x * 0.5 + 0.5) * W), y = Math.round((1 - (p.y * 0.5 + 0.5)) * H); return `${x},${y}${x < 0 || x > W || y < 0 || y > H || p.z > 1 ? '(out)' : ''}`; };
  const parts = [`f${f}`];
  for (const hd of tl.hands) {
    if (!handVisible(tl, hd, f)) continue;
    const o = hd.id === 'R' && f >= tl.candy.align.range[0] && f <= tl.candy.align.range[1] ? off : ro[hd.id];
    const st = solveHand(tl, hd, f, o, false);
    parts.push(`${hd.id}: S ${pr(st.fr.S)} E ${pr(st.fr.E)} palm ${pr(new THREE.Vector3(0, 0.045, 0).applyMatrix4(st.fr.H))}`);
  }
  parts.push(`candy ${pr(new THREE.Vector3(-1.205, 0.7485, -1.035))} ramen ${pr(new THREE.Vector3(-1.36, 0.8, -0.62))}`);
  console.log(parts.join(' | '));
}
