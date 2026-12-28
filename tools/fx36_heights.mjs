// FX36: 코인 상세/기본 툴팁 높이 분포(보통/크게). usage: node tools/fx36_heights.mjs
import { coinTipModel, coinTipModelBasic } from '../src/client/gfx/coins.js';
import { setTipSize } from '../src/client/gfx/tipfont.js';
import { contentV2, loadRawV2 } from '../test/helpers/c1_v2.js';
const C = contentV2();
const raw = loadRawV2();
const ids = (Array.isArray(raw.coins) ? raw.coins : raw.coins.coins).map((c) => c.id);
for (const lv of ['normal', 'large']) {
  setTipSize(lv);
  const rows = ids.map((id) => { const v = C.coinView({ id, up: { H: 0, T: 0 }, merged: false }); const d = coinTipModel(v, { odds: { pH: 50, pJ: 2 } }); const b = coinTipModelBasic(v, {}); return { id, d: d.h, df: d.f.body, b: b.h }; });
  rows.sort((a, b) => b.d - a.d);
  console.log(lv, 'detail max', rows.slice(0, 4).map((r) => `${r.id}:${r.d}(${r.df})`).join(' '), 'basic max', Math.max(...rows.map((r) => r.b)), 'folded', rows.filter((r) => r.df === 'md').length);
}
