// INTRO3D 진단: C4 끝(629) 상태와 스파이크 S3 트랙을 몸 틀로 옮긴 값을 출력(설계 확인용).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3d_probe.mjs [frames…]
import fs from 'node:fs';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { solveHand } from '../../assets/intro3d/scene/actors.js';

const tl0 = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
const R = resolveTimeline(tl0);
const r3 = (v) => (Array.isArray(v) ? v.map((x) => +x.toFixed(3)) : +v.toFixed(3));
const frames = process.argv.slice(2).map(Number);
for (const f of (frames.length ? frames : [600, 615, 629, 1110])) {
  const row = { f };
  for (const n of ['cam.pos', 'cam.target', 'cam.fov', 'cam.roll', 'hand.wrist', 'hand.shoulder', 'hand.pole', 'hand.pron', 'hand.flex', 'hand.dev', 'hand.pose', 'body.yaw', 'fog.density', 'post.ca', 'post.sat']) {
    if (R.tracks[n]) row[n] = r3(evalTrack(R.tracks[n], f));
  }
  const hd = R.hands.find((h) => h.id === 'R');
  if (R.tracks['hand.visible'] && evalTrack(R.tracks['hand.visible'], f) > 0.5) {
    const st = solveHand(R, hd, f, null, false);
    row.viol = st.viol; row.m = Object.fromEntries(Object.entries(st.m).filter(([k, v]) => typeof v === 'number').map(([k, v]) => [k, r3(v)]));
  }
  console.log(JSON.stringify(row));
}
