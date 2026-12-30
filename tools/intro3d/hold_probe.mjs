// INTRO3A 진단: 손 로컬(H = 단위행렬)에서 포즈별 엄지·검지 지문·손바닥 캡슐 위치를 출력한다(봉지 쥐기 설계용).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/hold_probe.mjs '[abd,flex,mcp,ip]'
import * as THREE from 'three';
import { fingerChain, handCapsules } from '../../assets/intro3d/scene/hand.js';

const I = new THREE.Matrix4();
const thumb = JSON.parse(process.argv[2] || '[24,-12,6,5]');
const pose = { index: [5, 7, 4, -12], middle: [4, 6, 3, -2], ring: [6, 8, 4, 9], pinky: [9, 11, 6, 19], thumb };
const f = (v) => v.toArray().map((x) => +(x * 1000).toFixed(1));
const tc = fingerChain(I, 'thumb', thumb, 1);
const nrm = (m) => new THREE.Vector3(0, 0, -1).transformDirection(m);
console.log('thumb seg0', f(new THREE.Vector3().setFromMatrixPosition(tc.seg[0])), 'seg1', f(new THREE.Vector3().setFromMatrixPosition(tc.seg[1])), 'seg2', f(new THREE.Vector3().setFromMatrixPosition(tc.seg[2])), 'tip', f(new THREE.Vector3().setFromMatrixPosition(tc.tip)));
console.log('thumb pad', f(tc.pad), 'pad normal', nrm(tc.seg[2]).toArray().map((x) => +x.toFixed(3)));
for (const c of handCapsules(I, pose, 1)) console.log(c.name, f(c.a), f(c.b), 'r', +(c.r * 1000).toFixed(1));
