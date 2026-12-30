// 엄지 사슬 위치 확인(손 로컬, 오른손). usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/thumb_probe.mjs "45,30,20,15" ...
import * as THREE from 'three';
import { fingerChain } from '../../assets/intro3d/scene/hand.js';
const H = new THREE.Matrix4();
const f3 = (v) => v.toArray().map((x) => x.toFixed(3)).join(',');
for (const a of process.argv.slice(2)) {
  const p = a.split(',').map(Number);
  const c = fingerChain(H, 'thumb', p, 1);
  const pos = (m) => new THREE.Vector3().setFromMatrixPosition(m);
  const n = new THREE.Vector3(0, 0, -1).transformDirection(c.seg[2]);
  console.log(a, '| mcp', f3(pos(c.seg[1])), 'ip', f3(pos(c.seg[2])), 'tip', f3(pos(c.tip)), 'pad', f3(c.pad), 'padN', f3(n));
}
const ix = fingerChain(H, 'index', [38, 44, 20, -3], 1);
console.log('index pinch tip', f3(new THREE.Vector3().setFromMatrixPosition(ix.tip)), 'pad', f3(ix.pad), 'padN', f3(new THREE.Vector3(0, 0, -1).transformDirection(ix.seg[2])));
