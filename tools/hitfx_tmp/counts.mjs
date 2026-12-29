import fs from 'node:fs';
import { buildHitTimeline } from '../../src/client/battle/v2/hitfx/timeline.js';
import { drawHitFrame } from '../../src/client/battle/v2/hitfx/render.js';
import { FX_IDS } from '../../src/client/battle/v2/hitfx/archetypes.js';

const TABLE = JSON.parse(fs.readFileSync(new URL('../../data/v2/hit_fx.json', import.meta.url), 'utf8'));
const T1 = { id: 'e1', cx: 500, cy: 172, hy: 108, fy: 236 };
const g = { globalAlpha: 1, fillStyle: '', fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {} };
const env = { actorOf: () => ({ art: 'x', x: 500, y: 236, scale: 2 }), drawActor: () => {}, makeCanvas: (w, h) => ({ width: w, height: h, getContext: () => ({ fillRect() {} }) }) };
const rows = [];
for (const fx of FX_IDS) for (const tone of TABLE.archetypes[fx].tones) {
  if (fx === 'chaos' && tone === 'pick') continue;
  for (const lv of ['normal', 'crit']) {
    const t = buildHitTimeline({ fx, tone, level: lv, targets: [T1] });
    let worst = 0; let at = 0; let sum = 0;
    for (let k = 0; k < t.length; k++) { const n = drawHitFrame(g, t, k, env); sum += n; if (n > worst) { worst = n; at = k; } }
    rows.push([worst, `${fx}.${tone}.${lv}@${at}`, Math.round(sum / t.length)]);
  }
}
rows.sort((a, b) => b[0] - a[0]);
console.log(rows.slice(0, Number(process.argv[2] || 25)).map((r) => r.join('  ')).join('\n'));
