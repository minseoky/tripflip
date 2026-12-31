// INTRO3 해석본 출력: cuts[] + cN.* 트랙을 이어 붙인 유효 타임라인(scene/cuts.js — 렌더와 같은 함수)을 JSON 으로.
// 파이썬 도구(frame_metrics·review_sheets·silhouette)와 가드(--timeline)가 이 파일을 읽는다.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/resolve_timeline.mjs --out out/intro3/b/timeline_resolved.json [--in assets/intro3d/timeline.json] [--upto 629]
import fs from 'node:fs';
import path from 'node:path';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const tl = resolveTimeline(JSON.parse(fs.readFileSync(opt('--in', 'assets/intro3d/timeline.json'), 'utf8')));
const upto = opt('--upto', null);
if (upto != null) {
  // 일부 구간만 렌더·검사할 때: 프레임 수를 줄이고 그 뒤에서 시작하는 샷·목록 항목은 뺀다
  const n = +upto + 1;
  tl.meta = { ...tl.meta, frames: Math.min(tl.meta.frames, n) };
  tl.shots = tl.shots.filter((s) => s.start < n).map((s) => ({ ...s, end: Math.min(s.end, n - 1) }));
  const first = (x) => (Array.isArray(x.frames) ? x.frames[0] : x.frame ?? x.from ?? x.attachFrame ?? 0);
  for (const k of ['flicker', 'intendedChanges', 'intendedSteps', 'audioCues', 'textHooks', 'drips']) if (tl[k]) tl[k] = tl[k].filter((x) => first(x) < n);
  if (tl.holdFrames) tl.holdFrames = tl.holdFrames.filter((f) => f < n);
}
const out = opt('--out', 'out/intro3/timeline_resolved.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(tl));
console.log(JSON.stringify({ out, frames: tl.meta.frames, shots: tl.shots.map((s) => `${s.id}:${s.start}-${s.end}`), tracks: Object.keys(tl.tracks).length }));
