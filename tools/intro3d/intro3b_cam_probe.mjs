// INTRO3B C3 어깨 너머 카메라 탐색: 입(보이지 않는 머리)이 화면 밖(위·오른쪽)에 오고 캔디·왼손·봉지가 화면 안에 오는 카메라 후보.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_cam_probe.mjs [pos x,y,z target x,y,z fov]
import * as THREE from 'three';
import { BODY } from '../../assets/intro3d/scene/body.js';
import { CANDY_REST } from '../../assets/intro3d/scene/statics.js';

const W = 16, H = 9;
function project(pos, tgt, fov, p) {
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.03, 30);
  cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const q = new THREE.Vector3(...p).project(cam);
  return [+(q.x * 0.5 + 0.5).toFixed(3), +(0.5 - q.y * 0.5).toFixed(3), q.z < 1];
}
const pts = { mouth: BODY.mouth, headTop: [BODY.head.c[0], BODY.head.c[1] + 0.1, BODY.head.c[2]], amber: CANDY_REST.candy_pick, mag: CANDY_REST.candy_b, cyan: CANDY_REST.candy_c,
  bag: [-1.27, 0.76, -1.18], Lwrist: [-1.059, 0.765, -0.61], Lfinger: [-1.15, 0.75, -0.66], shoulderR: BODY.shoulderR, deskFarR: [-1.6, 0.74, -1.65], phone: [-1.4, 0.745, -1.08] };
const args = process.argv.slice(2).map(Number);
if (args.length >= 7) {
  const pos = args.slice(0, 3), tgt = args.slice(3, 6), fov = args[6];
  for (const [k, p] of Object.entries(pts)) console.log(k.padEnd(10), JSON.stringify(project(pos, tgt, fov, p)));
} else {
  const res = [];
  for (let x = -0.70; x <= -0.40; x += 0.04) for (let y = 1.30; y <= 1.62; y += 0.04) for (let z = -0.80; z <= -0.40; z += 0.04)
    for (const tx of [-1.12, -1.17, -1.22]) for (const ty of [0.66, 0.72, 0.78]) for (const tz of [-1.0, -1.06, -1.12]) for (const fov of [36, 40]) {
      const pos = [x, y, z], tgt = [tx, ty, tz];
      const P = Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, project(pos, tgt, fov, p)]));
      const inF = (v, m = 0.04) => v[2] && v[0] > m && v[0] < 1 - m && v[1] > m && v[1] < 1 - m;
      // 입이 화면 위(y<−0.06) 또는 오른쪽(x>1.06) 밖
      const mouthOut = !P.mouth[2] || P.mouth[1] < -0.06 || P.mouth[0] > 1.06;
      if (!mouthOut) continue;
      if (!['amber', 'mag', 'cyan', 'bag', 'phone'].every((k) => inF(P[k], 0.12))) continue;
      if (!inF(P.Lfinger, 0.02)) continue;
      const camHead = Math.hypot(x - BODY.head.c[0], y - BODY.head.c[1], z - BODY.head.c[2]);
      if (camHead < 0.22) continue;
      // 캔디 무리 가운데가 화면 가운데 근처·조금 오른쪽(손이 오른쪽에서 들어옴), 카메라는 스파이크에 가깝게
      const cx = (P.amber[0] + P.mag[0] + P.cyan[0]) / 3, cy = (P.amber[1] + P.mag[1] + P.cyan[1]) / 3;
      const spread = Math.hypot(P.cyan[0] - P.amber[0], P.cyan[1] - P.amber[1]);
      const s = Math.abs(cx - 0.55) + Math.abs(cy - 0.5) + 0.6 * Math.max(0, 0.18 - spread) + 0.8 * Math.hypot(x + 0.62, y - 1.36, z + 0.74);
      res.push({ s: +s.toFixed(3), pos: pos.map((v) => +v.toFixed(2)), tgt, fov, mouth: P.mouth, cand: [cx.toFixed(2), cy.toFixed(2)], spread: +spread.toFixed(3), L: P.Lfinger, camHead: +camHead.toFixed(2) });
    }
  res.sort((a, b) => a.s - b.s);
  console.log(res.length);
  for (const r of res.slice(0, 15)) console.log(JSON.stringify(r));
}
