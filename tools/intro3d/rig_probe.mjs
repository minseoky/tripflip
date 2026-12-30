// 리그 미리보기(렌더 없이): 프레임별 관절각·위반·손 방향·지문 간격·최저점. 포즈·트랙 조정용.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/rig_probe.mjs 120,148,158,176,209,210,300
import fs from 'node:fs';
import * as THREE from 'three';
import { solveHand, handVisible, pinchOffset, restOffset } from '../../assets/intro3d/scene/actors.js';

const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const frames = (process.argv[2] || '120,158,209,210,300').split(',').map(Number);
const candy = [-1.205, 0.74 + 0.0085, -1.035];
const off = pinchOffset(tl, candy);
console.log('pinch align offset (m)', off.toArray().map((v) => v.toFixed(4)).join(','), '|', (off.length() * 1000).toFixed(1), 'mm');
const fmt = (v) => v.toArray().map((x) => x.toFixed(3)).join(',');
for (const hd of tl.hands) {
  const ro = restOffset(tl, hd);
  if (ro) console.log(hd.id, 'rest offset y', ro.y.toFixed(4));
  for (const f of frames) {
    if (!handVisible(tl, hd, f)) continue;
    const o = hd.id === 'R' && f >= tl.candy.align.range[0] && f <= tl.candy.align.range[1] ? off : ro;
    const st = solveHand(tl, hd, f, o);
    const H = st.fr.H;
    const Y = new THREE.Vector3().setFromMatrixColumn(H, 1), Z = new THREE.Vector3().setFromMatrixColumn(H, 2);
    let minY = Infinity, minArm = Infinity;
    for (let i = 0; i < st.data.tip.length; i++) { const y = st.data.pos[3 * i + 1]; if (st.data.tip[i] > -1.5) minY = Math.min(minY, y); else minArm = Math.min(minArm, y); }
    const m = st.m;
    const upP = Math.atan2(st.fr.V.y, st.fr.L.y) * 180 / Math.PI;   // 손등이 가장 위를 향하는 회내각
    console.log(`   pron for dorsal-up ${upP.toFixed(1)}  forearm ${fmt(st.fr.W.clone().sub(st.fr.E).normalize())}`);
    console.log(`${hd.id} f${f} flex ${m.flex.toFixed(1)} dev ${m.dev.toFixed(1)} pron ${m.pron.toFixed(1)} elbow ${m.elbow.toFixed(1)} reach ${(m.reach * 1000).toFixed(1)}mm | fingers ${fmt(Y)} dorsal ${fmt(Z)} | E ${fmt(st.fr.E)} | padGap ${(st.data.padGap * 1000).toFixed(1)}mm pinch ${fmt(st.data.pinchPad)} | minY hand ${minY.toFixed(4)} arm ${minArm.toFixed(4)} | viol ${st.viol.join('; ') || '-'}`);
  }
}
