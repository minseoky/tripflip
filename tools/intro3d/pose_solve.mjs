// 집기(pinch) 포즈 풀이: 엄지·검지 지문 접촉점 간격 = 캔디 두께, 두 지문이 서로 마주 보게(법선 반대), 관절 한계 안.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/pose_solve.mjs [gap_mm=17]
// 결과를 timeline.json handPoses.pinch 에 옮긴다(엄지 [abd,flex,mcp,ip], 검지 [mcp,pip,dip,spread]).
import fs from 'node:fs';
import * as THREE from 'three';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
import { LIMITS, ANAT } from '../../assets/intro3d/scene/rig.js';
import { stream } from '../../assets/intro3d/scene/prng.js';

const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const gap = (+(process.argv[2] || 17)) / 1000;
const base = tl.handPoses.find((p) => p.name === 'pinch').fingers;
const H = new THREE.Matrix4();
const nrm = (S2) => new THREE.Vector3(0, 0, -1).transformDirection(S2);
function score(th, ix) {
  const t = fingerChain(H, 'thumb', th, 1), i = fingerChain(H, 'index', ix, 1);
  const d = t.pad.clone().sub(i.pad), g = d.length();
  const nt = nrm(t.seg[2]), ni = nrm(i.seg[2]);
  const face = 1 + nt.dot(ni);                        // 0 = 정반대
  const aim = 1 - ni.dot(d.clone().normalize());       // 검지 지문 법선이 엄지 쪽을 향함
  const aimT = 1 + nt.dot(d.clone().normalize());
  // 자연스러움: DIP ≈ 0.6·PIP(협응), 엄지 IP 과굽힘 억제
  // + 사전 자세(손 모양 문헌의 끝-끝 집기: 엄지 손바닥 벌림 30–45°·MCP 15–25°·IP 10–25°, 검지 MCP 35–50°·PIP 40–60°)에서 멀어지는 벌점
  const prior = [[th[0], 38], [th[1], 25], [th[2], 20], [th[3], 18], [ix[0], 42], [ix[1], 50], [ix[2], 25]].reduce((a, [v, p]) => a + ((v - p) / 18) ** 2, 0);
  const nat = ((ix[2] - 0.6 * ix[1]) / 40) ** 2 + 0.35 * prior;
  // 엄지 끝이 검지 끝보다 손바닥 쪽·요측에서 들어오도록(엄지가 검지 밑으로 파고들지 않게)
  const under = Math.max(0, t.pad.x - i.pad.x - 0.004) / 0.004;
  return ((g - gap) / 0.002) ** 2 + 1 * face + 4 * aim + 4 * aimT + nat + under * under;
}
const L = LIMITS;
const clamp = (v, [lo, hi]) => Math.min(Math.max(v, lo), hi);
// --roll: 엄지 축 회전 기본값(ANAT.thumb.roll0) 후보도 훑는다(해부 결합 상수 조정용)
const rolls = process.argv.includes('--roll') ? [40, 55, 70, 85, 100, 115] : [ANAT.thumb.roll0];
let th, ix, best = Infinity, bestRoll;
for (const r0 of rolls) {
  ANAT.thumb.roll0 = r0;
  let t1 = base.thumb.slice(), i1 = base.index.slice(), b1 = score(t1, i1);
  const r = stream(7, 'solve');
  for (let it = 0; it < 40000; it++) {
    const k = 1 - it / 40000;
    const t2 = t1.map((v, n) => clamp(v + (r() - 0.5) * 12 * k, [L.thumbAbd, L.thumbFlex, L.thumbMcp, L.thumbIp][n]));
    const i2 = i1.map((v, n) => (n === 3 ? v : clamp(v + (r() - 0.5) * 12 * k, [L.mcp, L.pip, L.dip][n])));
    const s = score(t2, i2);
    if (s < b1) { b1 = s; t1 = t2; i1 = i2; }
  }
  if (rolls.length > 1) console.log('roll0', r0, 'score', b1.toFixed(3));
  if (b1 < best) { best = b1; th = t1; ix = i1; bestRoll = r0; }
}
ANAT.thumb.roll0 = bestRoll;
console.log('roll0', bestRoll);
const t = fingerChain(H, 'thumb', th, 1), i = fingerChain(H, 'index', ix, 1);
console.log(JSON.stringify({ thumb: th.map((v) => +v.toFixed(1)), index: ix.map((v) => +v.toFixed(1)), gap_mm: +(t.pad.distanceTo(i.pad) * 1000).toFixed(2),
  facing_dot: +nrm(t.seg[2]).dot(nrm(i.seg[2])).toFixed(3), score: +best.toFixed(4) }));
