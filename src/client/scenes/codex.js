// 도감(push): 코인/유물/소모품/적/종족/업적 탭, 미발견 = 실루엣 + ???, 클릭 → 상세 카드, 검색·필터, 완성률.
import { enemyDisplayHp } from '../enemyhp.js';
import { plainVibe } from '../plain_v2.js';
import { spinOpts } from '../coinrender.js';
import { createBackdrop, drawHeader, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { drawRelicChips, drawRelicAura } from '../gfx/relicrarity.js';
import { drawCoin, drawCoinTip } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, wrapText, measureText, PAL, C } from '../text.js';
import {
  CODEX_TABS, KIND_LABEL, buildCodex, completion, filterEntries, chunkRows, groupChoices, achProgress, rewardText,
} from '../meta/model.js';
import { layoutKeywordText, drawKeywordLayout, drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { drawEntryIcon, drawAchBadge, drawBar, rainbowAt, RARITY_COLOR } from '../meta/draw.js';
import { drawTagIcon, drawJobStar } from '../gfx/stratchip.js';
import { STRAT_META, stratName } from '../strat.js';
import { STRAT_TAGS } from '../../shared/v2/constants.js';
import { tipW } from '../gfx/tipfont.js';

const GRID = { x: 12, y: 92, w: 388, h: 258 };
const DET = { x: 408, y: 92, w: 220, h: 258 };
const GEOM = {
  coins: { cell: 40, cols: 9 }, relics: { cell: 40, cols: 9 }, items: { cell: 40, cols: 9 },
  enemies: { cell: 68, cols: 5 }, species: { cell: 68, cols: 5 }, achievements: { cell: 38, cols: 1 },
};

export function createCodexScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.55, seed: 51, motes: 10 });
  let ui = null;
  let tab = 'coins';
  let group = 'all';
  let seen = 'all';
  let strat = 'all';
  let jobOnly = false;
  let stratW = [];
  let query = '';
  let entries = [];
  let filtered = [];
  let sel = null;
  let page = 0;
  let listW = null;
  let groupW = null;
  let seenW = null;
  let loreBtn = null;
  let actor = null;
  let t = 0;
  let mouse = { x: -1, y: -1 };
  let overall = { found: 0, total: 0, pct: 0 };

  const save = () => ctx.state.save;
  const geom = () => GEOM[tab];

  function refresh(keepSel) {
    entries = buildCodex((ctx.viewContent || ctx.content), save(), tab);
    filtered = filterEntries(entries, { query, group, seen, strat, jobOnly });
    const g = geom();
    const top = tab === 'coins' && stratW.length ? GRID.y + 20 : GRID.y; // 코인 탭: 전략 태그 필터 줄만큼 격자를 내린다
    listW.y = top;
    listW.h = GRID.h - (top - GRID.y);
    for (const w of stratW) w.hidden = tab !== 'coins';
    listW.rowH = g.cell + 2;
    listW.w = tab === 'achievements' ? 616 : GRID.w;
    listW.hit = { x: listW.x, y: listW.y, w: listW.w, h: listW.h };
    listW.items = tab === 'achievements' ? filtered.map((e) => [e]) : chunkRows(filtered, g.cols);
    listW.setScroll(0);
    listW.selected = -1;
    if (!keepSel || !filtered.includes(sel)) pick(filtered[0] || null);
  }

  function pick(e) {
    sel = e;
    page = 0;
    actor = null;
    if (e && e.discovered && (e.tab === 'enemies' || e.tab === 'species')) actor = new AlienActor({ id: e.art, x: DET.x + 46, y: DET.y + 80, scale: 1, seed: 3 });
    loreBtn.hidden = !(e && e.discovered && (e.tab === 'enemies' || e.tab === 'species'));
    loreBtn.label = '로어 ▶';
  }

  function setTab(id) {
    tab = id;
    group = 'all';
    rebuildGroupTabs();
    refresh(false);
  }

  function rebuildGroupTabs() {
    if (groupW) ui.widgets().splice(ui.widgets().indexOf(groupW), 1);
    const ch = groupChoices(tab);
    groupW = ch.length > 1
      ? ui.tabs({ x: 12, y: 68, items: ch.map(([id, label]) => ({ id, label })), active: 0, font: 'sm', h: 18, onChange: (id) => { group = id; refresh(false); } })
      : null;
  }

  function askSearch() {
    let v = null;
    try { v = window.prompt('이름 검색 (비우면 해제)', query); } catch { v = null; }
    if (v !== null) { query = v.trim(); refresh(false); }
  }

  function cellAt(x, y) {
    const r = listW.rowAt(x, y);
    if (r < 0) return null;
    const g = geom();
    const c = Math.floor((x - listW.x) / (g.cell + 2));
    return listW.items[r][c] || null;
  }

  function renderRow(g, row, x, y, w, h, st) {
    const gm = geom();
    row.forEach((e, c) => {
      const cx = x + c * (gm.cell + 2);
      if (tab === 'achievements') { renderAch(g, e, x, y, w, h, st.hover); return; }
      const hov = st.hover && mouse.x >= cx && mouse.x < cx + gm.cell + 2;
      const on = e === sel;
      const size = gm.cell;
      drawPanel(g, on ? 'ui_frame_neon' : 'ui_frame_dark', cx, y, size, size, { slice: 5 });
      drawEntryIcon(g, ctx, e, cx, y, size, { t, hover: hov || on });
      if (!e.discovered) drawText(g, e.locked ? '?' : '???', cx + (size >> 1), y + size - 12, { font: 'sm', align: 'center', color: C.mauve_1 });
      else if (e.rarity) { // UIQ4: 희귀도는 우상단 4px 보석만(링·오라는 호버/선택에서만)
        const gx = cx + size - 8;
        g.fillStyle = PAL[RARITY_COLOR[e.rarity] ?? 31];
        g.fillRect(gx + 1, y + 3, 2, 4); g.fillRect(gx, y + 4, 4, 2);
      }
      if (on) { g.fillStyle = PAL[rainbowAt(ctx, c, 20)]; g.fillRect(cx, y - 1, size, 1); g.fillRect(cx, y + size, size, 1); }
    });
  }

  let achHover = null;
  function renderAch(g, e, x, y, w, h, hover) {
    drawPanel(g, 'ui_frame_dark', x, y, w, h - 2, { slice: 5 });
    drawAchBadge(g, x + 6, y + 5, { done: e.discovered, t, reduceFx: ctx.cycle.reduceFx });
    const a = e.ref;
    drawText(g, a.name, x + 38, y + 5, { font: 'md', color: e.discovered ? C.yellow_3 : C.mauve_2, shadow: true });
    drawKeywordText(g, a.text, x + 38, y + 20, { font: 'sm', color: e.discovered ? C.white : C.mauve_1, shadow: true, maxWidth: 290, hi: e.discovered ? undefined : C.cyan_2 });
    if (hover) achHover = { texts: [a.text], rect: { x, y, w, h } };
    const p = achProgress((ctx.viewContent || ctx.content), save(), a);
    if (p) {
      drawBar(g, x + 346, y + 7, 70, 8, p.pct / 100, e.discovered ? 'ui_bar_hp' : 'ui_bar_mojo');
      drawText(g, p.done ? '달성' : `${p.cur}/${p.target}`, x + 422, y + 5, { font: 'sm', color: p.done ? C.lime_3 : C.white, shadow: true });
    } else drawText(g, e.discovered ? '달성' : '진행 중', x + 346, y + 5, { font: 'sm', color: e.discovered ? C.lime_3 : C.mauve_1, shadow: true });
    if (a.reward) drawText(g, `보상 ${rewardText((ctx.viewContent || ctx.content), a.reward)}`, x + 346, y + 20, { font: 'sm', color: e.discovered ? C.cyan_3 : C.violet_3, shadow: true, maxWidth: 260 });
    if (hover) { g.fillStyle = PAL[27]; g.fillRect(x, y + 1, 1, h - 4); }
  }

  function lines(g, text, x, y, w, color, font = 'sm', lh = 10, kw = false) {
    if (kw) {
      const kl = layoutKeywordText(text, w, font);
      drawKeywordLayout(g, kl, x, y, { font, color, shadow: true, lineHeight: lh });
      return y + kl.lines.length * lh;
    }
    const out = wrapText(text, w, font);
    drawText(g, out.join('\n'), x, y, { font, color, shadow: true, lineHeight: lh });
    return y + out.length * lh;
  }
  /** 본문 바로 아래(y)부터 상세 칸 바닥까지에 키워드 패널을 붙박이로 그린다. */
  function kwBelow(g, texts, y, extraIds = [], w = DET.w - 20) {
    drawKeywordPanel(g, keywordsFor(texts, { extraIds }), null, null, { at: { x: DET.x + 10, y: y + 4, w, maxH: DET.y + DET.h - (tab === 'enemies' || tab === 'species' ? 38 : 8) - (y + 4) } });
  }

  function drawDetail(g) {
    drawPanel(g, 'ui_frame_act_mauve', DET.x, DET.y, DET.w, DET.h);
    const e = sel;
    const x = DET.x + 10;
    const w = DET.w - 20;
    if (!e) { drawText(g, '표시할 항목이 없어요', DET.x + (DET.w >> 1), DET.y + 110, { font: 'md', align: 'center', color: C.mauve_2 }); return; }
    if (!e.discovered) {
      drawEntryIcon(g, ctx, e, DET.x + ((DET.w - 64) >> 1), DET.y + 12, 64, { discovered: false });
      drawText(g, '???', DET.x + (DET.w >> 1), DET.y + 84, { font: 'lg', align: 'center', color: C.mauve_1, shadow: true });
      let y = lines(g, e.locked ? e.lockText : '아직 발견하지 못했어요.', x, DET.y + 112, w, e.locked ? C.orange_3 : C.mauve_2);
      if (!e.locked) lines(g, tab === 'enemies' ? '전투에서 만나면 열려요.' : tab === 'species' ? '종족을 해금하면 열려요.' : '런을 진행하다 보면 만나게 돼요.', x, y + 6, w, C.mauve_2);
      return;
    }
    const r = e.ref;
    if (tab === 'coins') {
      const view = (ctx.viewContent || ctx.content).coinView({ id: e.id });
      const spin = spinOpts(t, ctx.cycle.reduceFx, 6);
      const tip = drawCoinTip(g, view, { x: DET.x + ((DET.w - tipW()) >> 1) - 6, y: DET.y + 76, w: 0, h: 0 }, { panel: false, level: 'detail', at: { x: DET.x + DET.w - tipW() - 6, y: DET.y + 76 }, atBottom: DET.y + DET.h + 2, maxH: DET.y + DET.h + 2 - 62 }); // FX45: 카드 바닥을 상세 영역 안(도감 틀 안쪽)에 맞춘다 // 오른쪽 정렬 — 키 큰 카드가 위로 올라와도 왼쪽 코인 그림은 가리지 않는다
      const tall = tip.y < DET.y + 76; // 카드가 화면 아래에 걸려 위로 올라왔다: 코인 그림은 한 배로, 키워드 패널은 남은 높이만큼만
      drawCoin(g, view, { x: DET.x + 8, y: DET.y + 8, frame: spin.frame, xfade: spin.xfade, scale: tall ? 1 : 2, clock: ctx.cycle.clock, aura: 'full', auraClip: { x: -40, y: -40, w: 76, h: 80 } });
      drawKeywordPanel(g, keywordsFor(tip.texts), null, null, { detail: false, at: { x: DET.x + 80, y: DET.y + 6, w: 136, maxH: Math.min(66, tip.y - (DET.y + 6) - 2) } });
      const yy = DET.y + 232;
      if (r.flavor && tip.y + tip.h <= yy) drawText(g, wrapText(r.flavor, w, 'sm').slice(0, 2).join('\n'), x, yy, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 10 });
    } else if (tab === 'relics' || tab === 'items') {
      if (tab === 'relics') drawRelicAura(g, r, DET.x + 38, DET.y + 38, 48, { reduceFx: ctx.cycle.reduceFx, clip: { x: -34, y: -34, w: 68, h: 68 } });
      drawAsset(g, tab === 'relics' ? 'ui_slot_relic' : 'ui_slot_consum', DET.x + 12, DET.y + 12, { scale: 2, frame: 0 });
      drawIcon(g, e.art, DET.x + 12 + (tab === 'relics' ? 2 : 4) * 2, DET.y + 12 + (tab === 'relics' ? 2 : 4) * 2, { scale: 2 });
      drawText(g, r.name, DET.x + 80, DET.y + 16, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 72 });
      if (tab === 'relics') drawRelicChips(g, DET.x + 84 + Math.min(measureText(r.name, 'md'), w - 72), DET.y + 17, r);
      const sub = tab === 'relics' ? `${KIND_LABEL[r.kind] || r.kind} 유물${r.species ? ` · ${(ctx.viewContent || ctx.content).getSpecies(r.species).name}` : ''}` : `소모품 · 별빛 ${r.price}`;
      drawText(g, sub, DET.x + 80, DET.y + 34, { font: 'sm', color: C.mauve_2, shadow: true });
      let y = lines(g, r.text, x, DET.y + 80, w, C.white, 'md', 13, true);
      kwBelow(g, [r.text], y);
      if (r.flavor) lines(g, r.flavor, x, DET.y + DET.h - 34, w, C.violet_4);
    } else {
      // 적/종족: 움직이는 스프라이트 + 정보/로어 2쪽
      drawPanel(g, 'ui_frame_dark', DET.x + 8, DET.y + 8, 76, 76, { slice: 5 });
      if (actor) { actor.setReduceFx(ctx.cycle.reduceFx); actor.draw(g); }
      drawText(g, r.name, DET.x + 92, DET.y + 14, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 82 });
      const tag = tab === 'species' ? r.subtitle.replace(' · ', '\n') : `${KIND_LABEL[r.kind] || r.kind}\n${r.act >= 4 ? '하우스' : `${r.act}막`}`;
      drawText(g, tag, DET.x + 92, DET.y + 32, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 11 });
      drawText(g, `체력 ${tab === 'species' ? r.maxHp : enemyDisplayHp((ctx.viewContent || ctx.content), r.id, 0)}`, DET.x + 92, DET.y + 64, { font: 'sm', color: C.orange_3, shadow: true });
      let y = DET.y + 92;
      if (page === 0) {
        if (tab === 'enemies') {
          if (r.vibe) { drawKeywordText(g, `방해 · ${plainVibe(r.vibe.text)}`, x, y, { font: 'sm', color: C.magenta_4, shadow: true, maxWidth: w }); y += 14; }
          drawText(g, '패턴 힌트', x, y, { font: 'sm', color: C.mauve_2, shadow: true }); y += 12;
          y = lines(g, r.mechanic || '알려진 패턴이 없어요.', x, y, w, C.white, 'sm', 10, true);
          kwBelow(g, [r.mechanic, r.vibe && plainVibe(r.vibe.text)].filter(Boolean), y, r.vibe ? ['vibe'] : []);
        } else {
          const relic = (ctx.viewContent || ctx.content).getRelic(r.relic);
          drawIcon(g, relic.art, x, y);
          drawText(g, relic.name, x + 28, y + 2, { font: 'sm', color: C.yellow_3, shadow: true, maxWidth: w - 30 });
          drawText(g, '시작 유물', x + 28, y + 13, { font: 'sm', color: C.mauve_2, shadow: true });
          y += 34;
          y = lines(g, r.desc, x, y, w, C.white, 'sm', 10, true);
          kwBelow(g, [r.desc], y);
        }
      } else {
        const L = ctx.raw.lore || {};
        const lore = tab === 'species' ? (L.species || {})[e.id] : (L.enemies || {})[e.id] || (L.bosses || {})[e.id]; // 보스 로어는 lore.bosses 에 있다
        // TXT1c: 로어·flavor 가 선택 필드가 됐다 — 있는 줄만 위에서부터 쌓고(빈 줄·"기록이 없어요" 를 인용문 위에 끼우지 않는다), 아무것도 없을 때만 폴백 한 줄
        const parts = [];
        if (lore) parts.push({ t: lore, c: C.white });
        if (r.quote) parts.push({ t: /^["“(]/.test(r.quote) ? r.quote : `"${r.quote}"`, c: C.cyan_3 }); // 이미 따옴표·괄호로 시작하면 감싸지 않는다
        // DY-30: 적의 flavor 는 정보 쪽에 이미 있어 로어 쪽에서 첫 문단과 겹쳤다 → 적은 로어·대사만, 종족은 기존대로
        if (r.flavor && tab !== 'enemies') parts.push({ t: r.flavor, c: C.violet_4 });
        if (r.lines && r.lines.death) parts.push({ t: `쓰러질 때: "${r.lines.death}"`, c: C.cyan_3 });
        if (!parts.length) parts.push({ t: '기록이 없어요.', c: C.white });
        parts.forEach((p, i) => { y = lines(g, p.t, x, i ? y + 8 : y, w, p.c, 'sm', 10, true); });
        kwBelow(g, [lore, r.quote, tab !== 'enemies' ? r.flavor : ''].filter(Boolean), y + 8);
      }
    }
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      ui.button({ x: 556, y: 8, w: 72, h: 24, label: '닫기', font: 'md', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); ctx.scenes.pop(); } });
      ui.tabs({ x: 12, y: 38, items: CODEX_TABS.map((c) => ({ id: c.id, label: c.label })), active: Math.max(0, CODEX_TABS.findIndex((c) => c.id === tab)), onChange: setTab });
      seenW = ui.tabs({ x: 396, y: 68, items: [{ id: 'all', label: '전체' }, { id: 'found', label: '발견' }, { id: 'missing', label: '미발견' }], active: 0, font: 'sm', h: 18, onChange: (id) => { seen = id; refresh(false); } });
      ui.add({ type: 'search', x: 366, y: 38, w: 150, h: 22, label: '검색', silent: false, render() {}, activate: askSearch });
      listW = ui.list({ x: GRID.x, y: GRID.y, w: GRID.w, h: GRID.h, rowH: 42, items: [], renderRow, onSelect: () => {} });
      listW.activate = (x, y) => {
        const e = cellAt(x, y);
        if (e) { ctx.audio.playSfx('sfx_ui_click'); pick(e); }
      };
      // D4: 코인 도감 전략 필터 — 태그 9 칩 + `직업 코인만` 토글(한 줄)
      stratW = [];
      let sx = GRID.x;
      for (const tag of STRAT_TAGS) {
        const nm = stratName(tag);
        const wdt = 15 + measureText(nm, 'sm');
        const w = ui.add({ type: 'chip', x: sx, y: GRID.y, w: wdt, h: 16, label: nm, hidden: true, silent: true,
          activate: () => { strat = strat === tag ? 'all' : tag; ctx.audio.playSfx('sfx_ui_click'); refresh(false); },
          render(g2, st) {
            const on = strat === tag;
            const c = PAL[STRAT_META[tag].ci];
            g2.globalAlpha = on ? 1 : st && st.hover ? 0.9 : 0.6;
            g2.fillStyle = on ? c : PAL[0];
            g2.fillRect(this.x, this.y, this.w, this.h);
            if (!on) { g2.fillStyle = c; g2.fillRect(this.x, this.y, this.w, 1); g2.fillRect(this.x, this.y + this.h - 1, this.w, 1); g2.fillRect(this.x, this.y, 1, this.h); g2.fillRect(this.x + this.w - 1, this.y, 1, this.h); }
            drawTagIcon(g2, tag, this.x + 2, this.y + 3, { color: on ? PAL[0] : c });
            drawText(g2, nm, this.x + 13, this.y + 3, { font: 'sm', color: on ? PAL[0] : c });
            g2.globalAlpha = 1;
          } });
        stratW.push(w);
        sx += wdt + 2;
      }
      const jw = 392 - sx;
      stratW.push(ui.add({ type: 'chip', x: sx, y: GRID.y, w: jw, h: 16, label: '직업만', hidden: true, silent: true,
        activate: () => { jobOnly = !jobOnly; ctx.audio.playSfx('sfx_ui_click'); refresh(false); },
        render(g2, st) {
          g2.globalAlpha = jobOnly ? 1 : st && st.hover ? 0.9 : 0.6;
          g2.fillStyle = jobOnly ? PAL[28] : PAL[0];
          g2.fillRect(this.x, this.y, this.w, this.h);
          if (!jobOnly) { g2.fillStyle = PAL[28]; g2.fillRect(this.x, this.y, this.w, 1); g2.fillRect(this.x, this.y + this.h - 1, this.w, 1); g2.fillRect(this.x, this.y, 1, this.h); g2.fillRect(this.x + this.w - 1, this.y, 1, this.h); }
          drawJobStar(g2, 'SP_glim', this.x + 1, this.y + 3);
          drawText(g2, '직업만', this.x + 12, this.y + 3, { font: 'sm', color: jobOnly ? PAL[0] : PAL[28] });
          g2.globalAlpha = 1;
        } }));
      loreBtn = ui.button({ x: DET.x + 110, y: DET.y + DET.h - 32, w: 100, h: 24, label: '로어 ▶', font: 'sm', onClick: () => { page = 1 - page; loreBtn.label = page ? '◀ 정보' : '로어 ▶'; } });
      loreBtn.hidden = true;
      rebuildGroupTabs();
      refresh(false);
      let f = 0; let n = 0;
      for (const c of CODEX_TABS) { const cc = completion(buildCodex((ctx.viewContent || ctx.content), save(), c.id)); f += cc.found; n += cc.total; }
      overall = { found: f, total: n, pct: n ? Math.floor((f * 100) / n) : 0 };
      ctx.audio.playSfx('sfx_ui_click');
    },
    update() { t++; backdrop.update(); if (actor) actor.update(); ui.update(); },
    render(g) {
      backdrop.render(g);
      drawHeader(g, ctx, '도감', `전체 ${overall.pct}%`);
      const cc = completion(entries);
      drawText(g, `${CODEX_TABS.find((c) => c.id === tab).label} ${cc.found}/${cc.total}`, 372, 8, { font: 'sm', color: C.white, shadow: true });
      drawBar(g, 372, 20, 110, 8, cc.pct / 100, 'ui_bar_hp');
      drawText(g, `${cc.pct}%`, 488, 19, { font: 'sm', color: C.yellow_3, shadow: true });
      // 검색 상자
      drawPanel(g, 'ui_frame_dark', 366, 38, 150, 22, { slice: 5 });
      drawText(g, query ? query : '이름 검색…  (/)', 374, 44, { font: 'sm', color: query ? C.white : C.mauve_1, shadow: true, maxWidth: 134 });
      if (query && ((t >> 4) & 1) === 0) drawText(g, '|', 374 + Math.min(134, measureText(query, 'sm')), 44, { font: 'sm', color: C.yellow_3 });
      drawText(g, `${filtered.length}개`, 628, 46, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
      if (tab !== 'achievements') drawDetail(g);
      achHover = null;
      ui.render(g);
      if (achHover) drawKeywordPanel(g, keywordsFor(achHover.texts), achHover.rect, achHover.rect);
    },
    onInput(ev) {
      if (ev.type === 'pointermove') mouse = { x: ev.x, y: ev.y };
      if (ev.type === 'keydown' && !ui.hasModal()) {
        if (ev.key === 'Backspace' && query) { query = query.slice(0, -1); refresh(false); return; }
        if (ev.key === 'Escape' && query) { query = ''; refresh(false); return; }
        if (ev.key === '/') { askSearch(); return; }
        if (ev.key.length === 1 && /[0-9A-Za-z가-힣_-]/.test(ev.key) && !ev.ctrl) { query += ev.key; refresh(false); return; }
      }
      ui.onInput(ev);
    },
    exit() { },
  };
}
