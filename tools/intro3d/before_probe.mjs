// INTRO2 결함 재현(수정 전 리그·지오메트리, git HEAD 판 scene/*.js 기준): 손목 각·젓가락-뚜껑 침투를 프레임별로 계산.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/before_probe.mjs <scene_dir> > out/intro2/defects_before.json
import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.resolve(process.argv[2] || 'assets/intro3d/scene');
const tl = JSON.parse(fs.readFileSync(path.join(dir, '..', 'timeline.json'), 'utf8'));
const { evalTrack } = await import(pathToFileURL(path.join(dir, 'timeline.js')).href);
const { handMatrix, armMatrix } = await import(pathToFileURL(path.join(dir, 'hand.js')).href);
const P = (n, f) => evalTrack(tl.tracks[n], f);
const D = 180 / Math.PI;
const rows = [];
for (let f = 120; f <= 383; f++) {
  const H = handMatrix(P('hand.wrist', f), P('hand.fwd', f), P('hand.dorsal', f));
  const A = armMatrix(H, P('hand.arm', f));
  const col = (m, i) => new THREE.Vector3().setFromMatrixColumn(m, i);
  const Yh = col(H, 1), Xa = col(A, 0), Ya = col(A, 1), Za = col(A, 2);
  const x = Yh.dot(Xa), y = Yh.dot(Ya), z = Yh.dot(Za);
  rows.push({ f, flex: +(Math.atan2(-z, y) * D).toFixed(1), dev_ulnar: +(Math.atan2(x, y) * D).toFixed(1), total: +(Math.acos(Math.min(1, y)) * D).toFixed(1) });
}
// 젓가락(상자 2개) vs 젖힌 뚜껑 원판(반지름 0.052, 두께 0.003) vs 컵 테(r 0.054, y 0.105) — room.js 수정 전 변환 그대로
const M = (...ms) => ms.reduce((a, b) => a.clone().multiply(b));
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const lidInv = M(T(-0.02, 0.106, 0), new THREE.Matrix4().makeRotationZ(1.15)).invert();
const chop = M(T(0, 0.11, 0), new THREE.Matrix4().makeRotationY(0.5), new THREE.Matrix4().makeRotationZ(-0.06));
let lidPen = 0, rimPen = 0;
for (const zc of [-0.008, 0.008]) {
  const yc = zc > 0 ? 0.002 : 0;
  for (let s = -0.105; s <= 0.105; s += 0.0005) {
    const p = new THREE.Vector3(s, yc, zc).applyMatrix4(chop);
    const q = p.clone().applyMatrix4(lidInv);
    const rho = Math.hypot(q.x, q.z);
    if (rho < 0.052) {
      // 원판 두께 구간 [0,0.003] 과 젓가락 반폭 0.003 의 겹침
      const pen = Math.min(q.y + 0.003, 0.003 - q.y + 0.003);
      lidPen = Math.max(lidPen, pen);
    }
    const r = Math.hypot(p.x, p.z);
    if (Math.abs(r - 0.054) < 0.002) rimPen = Math.max(rimPen, 0.105 - (p.y - 0.003));
  }
}
const bad = rows.filter((r) => r.flex > 70 || r.flex < -60 || r.dev_ulnar > 35 || r.dev_ulnar < -20);
console.log(JSON.stringify({ wrist: { limits: { flex: 70, ext: -60, ulnar: 35, radial: -20 }, violations: bad.length, frames: bad.map((r) => r.f), worst: rows.reduce((a, b) => (b.total > a.total ? b : a)), sample: rows.filter((r) => r.f % 10 === 0 || r.f === 176 || r.f === 158) },
  chopsticks: { lid_penetration_mm: +(lidPen * 1000).toFixed(2), rim_penetration_mm: +(rimPen * 1000).toFixed(2) } }, null, 1));
