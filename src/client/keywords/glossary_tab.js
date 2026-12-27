// 도움말의 「키워드」 탭: 전체 키워드 목록(카테고리 필터·스크롤) + 선택 항목의 긴 설명. 도움말 씬과는 render/onInput/scroll 세 함수로만 만난다.
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawText, measureText, C, PAL } from '../text.js';
import { inRect, listClamp } from '../gfx/widgets.js';
import { kwIndex } from './index.js';
import { layoutKeywordText, drawKeywordLayout } from './draw.js';
import { STATUS_INFO } from '../battle/model.js';
import { CATEGORY_LABEL, CATEGORY_ORDER } from '../../shared/keywords.js';

export const GL = Object.freeze({
  panel: { x: 56, y: 40, w: 528, h: 262 },
  chipY: 46, chipH: 18,
  list: { x: 64, y: 70, w: 500, h: 150 },
  rowH: 25,
  detail: { x: 64, y: 226, w: 512, h: 70 },
});
export const FILTERS = Object.freeze([{ id: 'all', label: '전체' }, ...CATEGORY_ORDER.map((id) => ({ id, label: CATEGORY_LABEL[id] }))]);

/** v2(36항목): 키워드 사전의 group(core·status·coin·intent·run)으로 나눈다. */
export const GROUP_LABEL_V2 = Object.freeze({ core: '기본', status: '상태', coin: '코인', intent: '적 의도', run: '런' });
export const FILTERS_V2 = Object.freeze([{ id: 'all', label: '전체' }, ...Object.entries(GROUP_LABEL_V2).map(([id, label]) => ({ id, label }))]);

/** 필터에 맞는 항목(사전 순서 유지). byGroup = v2 그룹 필터. */
export const glossaryRows = (list, filter, byGroup = false) => list.filter((k) => filter === 'all' || (byGroup ? k.group : k.category) === filter);

/** 필터 칩 사각형(왼쪽부터). */
export function chipRects(x0 = GL.list.x, filters = FILTERS) {
  let x = x0;
  return filters.map((f) => { const w = measureText(f.label, 'sm') + 18; const r = { id: f.id, label: f.label, x, y: GL.chipY, w, h: GL.chipH }; x += w + 4; return r; });
}

const nameColor = (k) => (k.category === 'status' ? ((STATUS_INFO[k.statusKey] || {}).kind === 'buff' ? C.lime_3 : (STATUS_INFO[k.statusKey] || {}).kind === 'debuff' ? C.magenta_3 : C.cyan_3)
  : k.category === 'term' ? C.yellow_3 : k.category === 'tag' ? C.violet_3 : C.orange_3);

export function createGlossaryTab(ctx, { gate = () => false } = {}) {
  /** gate() 가 참이면(v2) 아직 못 만난 키워드는 이름만 회색으로 보이고 설명은 잠근다. */
  const met = (k) => !gate() || !ctx.explain || ctx.explain.kwSeen(k.id);
  let filter = 'all';
  let scroll = 0;
  let sel = null;
  let down = null; // { x, y, row, moved }
  const chipsV1 = chipRects();
  const chipsV2 = chipRects(GL.list.x, FILTERS_V2);
  const chipsNow = () => (gate() ? chipsV2 : chipsV1);
  const rows = () => glossaryRows(kwIndex().list, filter, gate());
  const contentH = () => rows().length * GL.rowH;
  const clampScroll = () => { scroll = listClamp(scroll, contentH(), GL.list.h); };

  const api = {
    get filter() { return filter; },
    get selected() { return sel; },
    reset() { filter = 'all'; scroll = 0; sel = (rows()[0] || {}).id || null; },
    /** 이전/다음 버튼: 한 화면(행 6개)씩. 반환 { atStart, atEnd }. */
    page(d) {
      scroll = listClamp(scroll + d * (GL.rowH * 6), contentH(), GL.list.h);
      return api.edges();
    },
    edges() { return { atStart: scroll <= 0, atEnd: scroll >= Math.max(0, contentH() - GL.list.h) }; },
    setFilter(id) { filter = id; scroll = 0; const r = rows(); if (!r.some((k) => k.id === sel)) sel = (r[0] || {}).id || null; },
    render(g, hover) {
      const idx = kwIndex();
      const metN = rows().filter(met).length;
      drawText(g, gate() ? `키워드 ${rows().length}개 중 만난 것 ${metN}개(밝은 것) — 눌러서 자세히` : `키워드 ${rows().length}개 — 눌러서 자세히, 끌어서 스크롤`, 100, 16, { font: 'sm', color: C.mauve_2, shadow: true });
      drawPanel(g, 'ui_frame_panel', GL.panel.x, GL.panel.y, GL.panel.w, GL.panel.h);
      for (const c of chipsNow()) {
        const on = c.id === filter;
        g.fillStyle = on ? PAL[27] : inRect(c, hover.x, hover.y) ? PAL[4] : PAL[3];
        g.fillRect(c.x, c.y, c.w, c.h);
        drawText(g, c.label, c.x + (c.w >> 1), c.y + 4, { font: 'sm', align: 'center', color: on ? C.ink : C.white });
      }
      // 목록(클립)
      const L = GL.list;
      g.save();
      g.beginPath();
      g.rect(L.x, L.y, L.w, L.h);
      g.clip();
      const list = rows();
      const first = Math.max(0, Math.floor(scroll / GL.rowH));
      for (let i = first; i < list.length; i++) {
        const y = L.y + i * GL.rowH - scroll;
        if (y > L.y + L.h) break;
        const k = list[i];
        const r = { x: L.x, y, w: L.w - 8, h: GL.rowH - 2 };
        const isSel = k.id === sel;
        g.fillStyle = isSel ? PAL[4] : inRect(r, hover.x, hover.y) && inRect(L, hover.x, hover.y) ? PAL[3] : PAL[2];
        g.fillRect(r.x, r.y, r.w, r.h);
        if (isSel) { g.fillStyle = PAL[27]; g.fillRect(r.x, r.y, 2, r.h); }
        const on = met(k);
        g.globalAlpha = on ? 1 : 0.8;
        if (k.icon) drawIcon(g, k.icon, r.x + 6, r.y + 5);
        else { g.fillStyle = nameColor(k); g.fillRect(r.x + 10, r.y + 9, 4, 4); }
        drawText(g, k.name, r.x + 24, r.y + 6, { font: 'md', color: on ? nameColor(k) : C.mauve_2, shadow: on });
        g.globalAlpha = 1;
        drawText(g, on ? k.short : '아직 만나지 못했어요', r.x + 24 + 86, r.y + 8, { font: 'sm', color: on ? C.white : C.mauve_1 });
        drawText(g, gate() ? GROUP_LABEL_V2[k.group] || '' : CATEGORY_LABEL[k.category], r.x + r.w - 6, r.y + 8, { font: 'sm', align: 'right', color: C.mauve_2 });
      }
      g.restore();
      // 스크롤바
      const ch = contentH();
      if (ch > L.h) {
        const bh = Math.max(12, Math.round((L.h * L.h) / ch));
        const by = L.y + Math.round(((L.h - bh) * scroll) / (ch - L.h));
        g.fillStyle = PAL[3]; g.fillRect(L.x + L.w - 4, L.y, 3, L.h);
        g.fillStyle = PAL[27]; g.fillRect(L.x + L.w - 4, by, 3, bh);
      }
      // 상세
      const k = sel && idx.get(sel);
      const D = GL.detail;
      g.fillStyle = PAL[1]; g.fillRect(D.x, D.y, D.w, D.h);
      if (k) {
        if (k.icon) drawIcon(g, k.icon, D.x + 6, D.y + 6);
        drawText(g, k.name, D.x + 24, D.y + 6, { font: 'md', color: nameColor(k), shadow: true });
        if (met(k)) {
          drawText(g, k.short, D.x + 24 + measureText(k.name, 'md') + 10, D.y + 8, { font: 'sm', color: C.mauve_2 });
          drawKeywordLayout(g, layoutKeywordText(k.long, D.w - 24, 'md'), D.x + 12, D.y + 24, { font: 'md', color: C.white, lineHeight: 14 });
        } else drawText(g, '아직 만나지 못했어요. 게임 중에 만나면 설명이 밝아져요.', D.x + 12, D.y + 26, { font: 'md', color: C.mauve_2 });
      }
    },
    /** 입력 처리. 처리했으면 true. */
    onInput(ev) {
      if (ev.x === undefined) return false;
      const L = GL.list;
      if (ev.type === 'wheel' && inRect(L, ev.x, ev.y)) { scroll += Math.sign(ev.dy) * GL.rowH; clampScroll(); return true; }
      if (ev.type === 'pointerdown') {
        const chip = chipsNow().find((c) => inRect(c, ev.x, ev.y));
        if (chip) { down = { chip: chip.id }; return true; }
        down = inRect(L, ev.x, ev.y) ? { x: ev.x, y: ev.y, moved: false, y0: scroll } : null;
        return !!down;
      }
      if (ev.type === 'drag' && down && down.y0 !== undefined) {
        down.moved = down.moved || Math.abs(ev.y - down.y) > 4;
        if (down.moved) { scroll = down.y0 - (ev.y - down.y); clampScroll(); }
        return true;
      }
      if (ev.type === 'pointerup' && down) {
        const d = down; down = null;
        if (d.chip) { const c = chipsNow().find((x) => x.id === d.chip); if (c && inRect(c, ev.x, ev.y)) { api.setFilter(d.chip); ctx.audio.playSfx('sfx_ui_click'); } return true; }
        if (!d.moved && !ev.dragged && inRect(L, ev.x, ev.y)) {
          const i = Math.floor((ev.y - L.y + scroll) / GL.rowH);
          const k = rows()[i];
          if (k) { sel = k.id; ctx.audio.playSfx('sfx_ui_click'); }
        }
        return true;
      }
      return false;
    },
  };
  api.reset();
  return api;
}
