// INTRO3D 진단: 스파이크 S3 트랙 값을 C4 끝 몸 틀(φe)로 옮긴 월드 값(intro3b_build 의 spikeToBody·bodyToWorld 와 같은 식).
import fs from 'node:fs';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { BODY, bodyToWorld } from '../../assets/intro3d/scene/body.js';

const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const D = Math.PI / 180;
const rotXZ = (v, phi) => { const c = Math.cos(phi), s = Math.sin(phi); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; };
const ES = [-0.08, 1.24, 0.14];
const phiE = 121.228 * D;
const T = (p) => bodyToWorld(BODY.E0.map((e, i) => e + rotXZ([p[0] - ES[0], p[1] - ES[1], p[2] - ES[2]], -90 * D)[i]), phiE);
const r3 = (v) => v.map((x) => +x.toFixed(3));
for (const s of [215, 226, 262, 300, 345, 360]) {
  console.log(s, 'cam', r3(T(evalTrack(tl.tracks['cam.pos'], s))), 'tgt', r3(T(evalTrack(tl.tracks['cam.target'], s))), 'wrist', r3(T(evalTrack(tl.tracks['hand.wrist'], s))), 'sh', r3(T(evalTrack(tl.tracks['hand.shoulder'], s))));
}
console.log('window centre', [0, 1.43, -2]);
