// lofi 단계가 바뀌는 프레임(내부 해상도·색 깊이)을 출력 — timeline.json intendedSteps 의 lofi_* 항목과 같아야 한다(lofi.test.mjs 가 검사).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/lofi_steps.mjs
import fs from 'node:fs';
import { lofiAt } from '../../assets/intro3d/scene/lofi.js';
const tl = JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8'));
let prev = null;
const out = [];
for (let f = 0; f < tl.meta.frames; f++) {
  const l = lofiAt(tl, f, 1920, 1080), key = `${l.ih}/${l.levels}`;
  if (prev && key !== prev) out.push({ frame: f, internalHeight: l.ih, levels: l.levels, from: prev });
  prev = key;
}
console.log(JSON.stringify(out));
