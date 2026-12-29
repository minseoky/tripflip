// 유물·소모품 목록(SCR_relic_view, push): 왼쪽 목록(스크롤) · 오른쪽 상세(확대 아이콘·설명·대가·플레이버) · 소모품 버리기.
// params: { tab: 'relic' | 'item', select?: index }
import { createUi } from '../gfx/widgets.js';
import { josaQ } from '../josa.js';
import { dimScreen } from './common.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawUseChip } from '../gfx/relicfx.js';
import { drawInflowChip } from '../runscreens/cards.js';
import { drawRelicChips, drawRelicAura, drawRelicFrame, relicRarity } from '../gfx/relicrarity.js';
import { drawText, wrapText, measureText, C } from '../text.js';
import { splitRelicText } from '../runscreens/model.js';
import { runAct } from '../runscreens/flow.js';
import { layoutKeywordText, drawKeywordLayout, drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

const KIND_LABEL = { starter: '시작 유물', common: '일반 유물', boss: '보스 유물', event: '이벤트 유물' };

export function createRelicViewScene(ctx) {
  let ui = null;
  let t = 0;
  let tab = 'relic';
  let list = null;
  let tabs = null;
  let sel = 0;
  let dropBtn = null;
  let rows = [];

  const run = () => ctx.state.run;

  function build() {
    const r = run();
    if (tab === 'relic') rows = r.relics.map((id) => ({ kind: 'relic', id, def: ctx.content.getRelic(id) }));
    else rows = r.items.map((id, slot) => ({ kind: 'item', id, slot, def: id ? ctx.content.getItem(id) : null }));
    sel = Math.min(sel, Math.max(0, rows.length - 1));
    list.items = rows;
    list.selected = sel;
    list.setScroll(0);
    syncDrop();
  }

  function syncDrop() {
    const cur = rows[sel];
    dropBtn.hidden = !(tab === 'item' && cur && cur.id);
    dropBtn.disabled = run().screen === 'battle';
  }

  function drawDetail(g) {
    const cur = rows[sel];
    const X = 248;
    drawPanel(g, 'ui_frame_dark', 240, 56, 348, 242);
    if (!cur || !cur.def) {
      drawText(g, tab === 'relic' ? '아직 유물이 없어요' : '비어 있는 칸이에요', X + 170, 160, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      if (tab === 'item') drawText(g, '전투 보상·상점에서 소모품을 얻어 전투 중에 한 번 쓸 수 있어요.', X + 170, 182, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 300 });
      return;
    }
    const d = cur.def;
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 16) * 2);
    drawPanel(g, 'ui_frame_neon', X, 64, 84, 84);
    if (cur.kind === 'relic') drawRelicAura(g, d, X + 42, 106 + bob, 72, { reduceFx: ctx.cycle.reduceFx, clip: { x: -42, y: -42, w: 84, h: 84 } });
    drawIcon(g, d.art, X + 6, 70 + bob, { scale: 3 });
    drawText(g, d.name, X + 96, 68, { font: 'lg', color: cur.kind === 'relic' ? C.yellow_3 : C.cyan_3, shadow: true });
    if (cur.kind === 'relic') { const cw = drawRelicChips(g, X + 100 + measureText(d.name, 'lg'), 72, d); drawInflowChip(g, X + 106 + measureText(d.name, 'lg') + cw, 72, d); }
    drawText(g, cur.kind === 'relic' ? KIND_LABEL[d.kind] || d.kind : `소모품 · 가격 ${d.price}`, X + 96, 90, { font: 'sm', color: C.mauve_2, shadow: true });
    let y = 156;
    if (cur.kind === 'relic') {
      const { gain, cost } = splitRelicText(d.text);
      const gl = layoutKeywordText(gain.join(', ') || d.text, 320, 'md');
      drawKeywordLayout(g, gl, X + 6, y, { font: 'md', color: C.white, shadow: true, lineHeight: 14 });
      y += gl.lines.length * 14 + 4;
      if (cost.length) { drawKeywordText(g, `대가: ${cost.join(', ')}`, X + 6, y, { font: 'md', color: C.orange_3, shadow: true, maxWidth: 320, lineHeight: 14 }); y += 18; }
    } else {
      const il = layoutKeywordText(d.text, 320, 'md');
      drawKeywordLayout(g, il, X + 6, y, { font: 'md', color: C.white, shadow: true, lineHeight: 14 });
      y += il.lines.length * 14 + 4;
      drawText(g, '전투 중 소모품 칸을 눌러 사용해요.', X + 6, y, { font: 'sm', color: C.mauve_2, shadow: true });
      y += 14;
    }
    drawKeywordPanel(g, keywordsFor([d.text]), null, null, { at: { x: X + 4, y: y + 2, w: 330, maxH: 258 - y } });
    if (d.flavor) drawText(g, d.flavor, X + 6, Math.max(y + 6, 264), { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 330 });
  }

  return {
    enter(_c, p) {
      t = 0;
      tab = (p && p.tab) || 'relic';
      sel = (p && p.select) || 0;
      ui = createUi(ctx);
      list = ui.list({
        x: 24, y: 64, w: 204, h: 232, rowH: 34, items: [],
        renderRow(g, row, x, y, w, h, st) {
          const on = st.selected;
          drawPanel(g, on ? 'ui_frame_warm' : st.hover ? 'ui_frame_neon' : 'ui_frame_act_mauve', x, y + 1, w + 2, h - 2);
          if (row.def) {
            if (row.kind === 'relic') drawRelicFrame(g, x + 4, y + 4, relicRarity(row.def), { manual: !!row.def.manual });
            drawIcon(g, row.def.art, x + 5, y + 5);
            drawText(g, row.def.name, x + 34, y + 10, { font: 'md', color: row.kind === 'relic' ? C.white : C.cyan_3, shadow: true });
            if (row.kind === 'relic' && row.def.manual) drawUseChip(g, x + 38 + measureText(row.def.name, 'md'), y + 11);
          } else drawText(g, `빈 칸 ${row.slot + 1}`, x + 34, y + 10, { font: 'md', color: C.mauve_1 });
        },
        onSelect: (item, i) => { sel = i; syncDrop(); },
      });
      tabs = ui.tabs({ x: 24, y: 36, items: [{ id: 'relic', label: `유물 ${run().relics.length}` }, { id: 'item', label: `소모품 ${run().items.filter(Boolean).length}/${run().items.length}` }], active: tab === 'item' ? 1 : 0, onChange: (id) => { tab = id; sel = 0; build(); } });
      dropBtn = ui.button({ x: 248, y: 304, w: 110, h: 28, label: '버리기', variant: 'danger', font: 'sm', hidden: true, onClick: () => {
        const cur = rows[sel];
        if (!cur || !cur.id) return;
        ui.modal({ title: '소모품 버리기', body: `${josaQ(cur.def.name, '을/를')} 버릴까요?`, buttons: [{ label: '버리기', variant: 'danger', onClick: () => { if (runAct(ctx, { type: 'discardItem', slot: cur.slot })) { ctx.audio.playSfx('sfx_remove'); build(); tabs.items[1].label = `소모품 ${run().items.filter(Boolean).length}/${run().items.length}`; } } }, { label: '취소' }] });
      } });
      ui.button({ x: 524, y: 304, w: 76, h: 28, label: '닫기', font: 'sm', onClick: () => ctx.scenes.pop(null) });
      build();
    },
    update() { if (ui) { t++; ui.update(); } },
    render(g) {
      if (!ui) return;
      dimScreen(g);
      drawPanel(g, 'ui_frame_act_mauve', 12, 6, 616, 346);
      drawPanel(g, 'ui_frame_dark', 20, 60, 212, 240, { alpha: 0.62 });
      drawDetail(g);
      ui.render(g);
    },
    onInput(ev) {
      if (!ui) return;
      if (ev.type === 'keydown' && ev.key === 'Escape' && !ui.hasModal()) { ctx.scenes.pop(null); return; }
      ui.onInput(ev);
    },
    exit() { ui = null; },
  };
}
