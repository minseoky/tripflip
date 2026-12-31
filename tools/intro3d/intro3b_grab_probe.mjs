// INTRO3B 진단: C4 집기 접근(f) 오른손 캡슐 ↔ 책상 봉지 껍질 침투와 가장 깊은 점의 봉지 로컬 좌표(u·v·면 높이)
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_grab_probe.mjs 576 579 580 581 582
import fs from 'node:fs';
import * as THREE from 'three';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { solveHand } from '../../assets/intro3d/scene/actors.js';
import { capsule, penCapsuleShape } from '../../assets/intro3d/scene/collide.js';
import { deskBagShell, deskBagMatrix, DESK_BAG } from '../../assets/intro3d/scene/desk_bag.js';
const tl = resolveTimeline(JSON.parse(fs.readFileSync('assets/intro3d/timeline.json', 'utf8')));
const sh = deskBagShell(), inv = deskBagMatrix().invert();
for (const f of process.argv.slice(2).map(Number)) {
  const st = solveHand(tl, tl.hands[0], f, null);
  const rows = [];
  for (const c of st.caps()) {
    const r = penCapsuleShape(capsule(c.name, c.a, c.b, c.r), sh, 0.0005);
    if (r.pen > -0.002) { const l = r.at.clone().applyMatrix4(inv); rows.push(`${c.name} ${(r.pen * 1000).toFixed(1)}mm u=${(l.x / DESK_BAG.W + 0.5).toFixed(2)} v=${(l.y / DESK_BAG.H).toFixed(2)} z=${(l.z * 1000).toFixed(1)}mm`); }
  }
  console.log(f, rows.join(' | '));
}
