// INTRO3A 정지 렌더 카메라 겨냥용: 변형 timeline 의 프레임별 손목·손바닥 중심·손 축, 스파이크 카메라 키를 출력한다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3a_view_probe.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, pinchOffset, candyList } from '../../assets/intro3d/scene/actors.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { CANDY_REST } from '../../assets/intro3d/scene/statics.js';

const show = (file, frames) => {
  const tl = JSON.parse(fs.readFileSync(file, 'utf8'));
  const hd = tl.hands.find((h) => h.id === 'R');
  const cs = candyList(tl);
  for (const f of frames) {
    const i = cs.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]);
    const off = i >= 0 ? pinchOffset(tl, CANDY_REST[cs[i].id], cs[i].attachFrame) : null;
    const st = solveHand(tl, hd, f, off);
    const H = st.fr.H, c = new THREE.Vector3(0, 0.05, 0).applyMatrix4(H);
    const Y = new THREE.Vector3().setFromMatrixColumn(H, 1), Z = new THREE.Vector3().setFromMatrixColumn(H, 2);
    const r = (v) => v.toArray().map((x) => +x.toFixed(3));
    console.log(file.split('/').pop(), f, 'palm', r(c), 'fingersY', r(Y), 'dorsalZ', r(Z), 'cam', JSON.stringify(evalTrack(tl.tracks['cam.pos'], f).map((x) => +x.toFixed(3))), JSON.stringify(evalTrack(tl.tracks['cam.target'], f).map((x) => +x.toFixed(3))), evalTrack(tl.tracks['cam.fov'], f).toFixed(1));
  }
};
show('out/intro3/assets/guard/bag_hold.json', [215]);
show('out/intro3/assets/guard/pinch_bc.json', [5, 15]);
show('assets/intro3d/timeline.json', [10, 100, 158, 449]);
