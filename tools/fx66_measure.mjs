// FX66: 도감 상세 패널 코인 그림 사각형 전수 측정. usage: node tools/fx66_measure.mjs [before|after]
// before = FX66 이전 codex.js 로직 재현(카드 높이에 따라 코인 1배/2배), after = 새 detailLayout.
// 논리 해상도는 640×360 고정이라 PC 1280·1366·터치 844 는 같은 사각형이다(브라우저 실측은 tools/fx66_audit.py).
import { mkdirSync, writeFileSync } from 'node:fs';
import { coinTipModel } from '../src/client/gfx/coins.js';
import { tipW } from '../src/client/gfx/tipfont.js';
import { detailLayout } from '../src/client/scenes/codex_panel.js';
import { contentV2 } from '../test/helpers/c1_v2.js';

const mode = process.argv[2] || 'after';
const DET = { x: 408, y: 92, w: 220, h: 258 };
const C = contentV2();
const coins = C.listCoins();
const ref = mode === 'before' ? { x: DET.x + ((DET.w - 64) >> 1) + 16, y: DET.y + 12 + 16, w: 32, h: 32 } : detailLayout(DET, tipW()).coin; // ??? 실루엣 자리(before = 이전 코드 기준, after = 새 고정 자리)
const rows = [];
for (const c of coins) {
  const view = C.coinView({ id: c.id });
  let rect;
  let extra = {};
  if (mode === 'before') {
    const maxH = DET.y + DET.h + 2 - 62;
    const m = coinTipModel(view, { level: 'detail', maxH });
    const y = Math.max(1, Math.min(DET.y + 76, DET.y + DET.h + 2 - m.h));
    const tall = y < DET.y + 76;
    const s = tall ? 1 : 2;
    rect = { x: DET.x + 8, y: DET.y + 8, w: 32 * s, h: 32 * s };
    extra = { tipH: m.h, tall };
  } else {
    rect = detailLayout(DET, tipW()).coin;
  }
  rows.push({ id: c.id, name: c.name, rarity: view.rarity, ...rect, ...extra });
}
const key = (r) => `${r.x},${r.y},${r.w},${r.h}`;
const kinds = {};
for (const r of rows) kinds[key(r)] = (kinds[key(r)] || 0) + 1;
const sizes = rows.map((r) => r.w);
const out = { mode, ref, count: rows.length, distinct: kinds, maxSizeDeviation: Math.max(...sizes) - Math.min(...sizes), maxPosDeviation: Math.max(...rows.map((r) => Math.abs(r.x - ref.x) + Math.abs(r.y - ref.y))), rows };
mkdirSync('out/fx66', { recursive: true });
writeFileSync(`out/fx66/${mode}_rects.json`, JSON.stringify(out, null, 1));
console.log(mode, 'coins', rows.length, 'distinct rects', JSON.stringify(kinds), 'maxSizeDev', out.maxSizeDeviation, 'maxPosDev(vs ??? ref)', out.maxPosDeviation);
