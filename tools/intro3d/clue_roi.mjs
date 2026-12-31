// INTRO3B 단서 가독 검사 1단계: 프레임마다 봉투 더미 맨 위 장의 붉은 띠(사각형)와 뒤집힌 액자의 받침 다리(사각형)를
// 640×360 화면(게임 논리 격자)으로 투영한 다각형과 기하 두께(px)를 낸다. 2단계(실제 픽셀)는 frame_metrics.py --clues.
// 기하 두께 = 투영 사각형 넓이 / 긴 변 길이(띠는 폭 32 mm 방향, 받침은 폭 50 mm 방향이 짧은 변).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/clue_roi.mjs [--frames 0-329] [--out out/intro3/b/clue_roi.json]
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { placeCamera } from '../../assets/intro3d/scene/rig.js';
import { evalTrack, handheld } from '../../assets/intro3d/scene/timeline.js';
import { ENVELOPES, envelopeMatrix, PHOTO_FRAME, photoFrameMatrix, strutMatrix } from '../../assets/intro3d/scene/clues.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const tl = resolveTimeline(JSON.parse(fs.readFileSync(opt('--timeline', 'assets/intro3d/timeline.json'), 'utf8')));
const [fa, fb] = opt('--frames', '0-329').split('-').map(Number);
const W = 640, H = 360;
const E = ENVELOPES, top = E.sheets.length - 1, hv = E.W / 2, hu = E.L / 2;
const bandHi = hv - E.band.inset, bandLo = bandHi - E.band.w, u0 = -hu + E.margin, u1 = hu - E.margin;
const MB = envelopeMatrix(top);
const yTop = E.T + 0.0001;
const band = [[u0, yTop, bandLo], [u1, yTop, bandLo], [u1, yTop, bandHi], [u0, yTop, bandHi]].map((p) => new THREE.Vector3(...p).applyMatrix4(MB));
const st = PHOTO_FRAME.strut, MS = photoFrameMatrix().multiply(strutMatrix());
const strut = [[-st.w / 2, 0, st.t], [st.w / 2, 0, st.t], [st.w / 2, -st.len, st.t], [-st.w / 2, -st.len, st.t]].map((p) => new THREE.Vector3(...p).applyMatrix4(MS));
const cam = new THREE.PerspectiveCamera(50, W / H, 0.03, 30);
const P = (n, f) => evalTrack(tl.tracks[n], f);
function quad(pts) {
  const q = pts.map((p) => { const v = p.clone().project(cam); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H, v.z]; });
  if (q.some((v) => v[2] > 1 || v[2] < -1)) return null;
  let area = 0;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
  area = Math.abs(area) / 2;
  const e = (i) => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]);
  const long = Math.max((e(0) + e(2)) / 2, (e(1) + e(3)) / 2);
  const inView = q.some((v) => v[0] >= 0 && v[0] < W && v[1] >= 0 && v[1] < H);
  return { poly: q.map((v) => [+v[0].toFixed(1), +v[1].toFixed(1)]), thick_px: +(area / Math.max(long, 1e-6)).toFixed(2), long_px: +long.toFixed(1), in_view: inView };
}
const out = { w: W, h: H, frames: {} };
for (let f = fa; f <= fb; f++) {
  placeCamera(cam, P, handheld(tl.handheld, f, tl.meta.fps), f, W, H);
  out.frames[f] = { band: quad(band), strut: quad(strut) };
}
const o = opt('--out', 'out/intro3/b/clue_roi.json');
fs.writeFileSync(o, JSON.stringify(out));
const s = (k) => Object.entries(out.frames).filter(([, v]) => v[k] && v[k].in_view).map(([f, v]) => [+f, v[k].thick_px]);
for (const k of ['band', 'strut']) { const r = s(k); console.log(k, 'frames in view', r.length, 'geom thick px min/max', Math.min(...r.map((x) => x[1])).toFixed(2), Math.max(...r.map((x) => x[1])).toFixed(2)); }
