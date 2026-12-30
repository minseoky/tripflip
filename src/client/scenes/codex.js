// 도감(push): 코인/유물/소모품/적/종족/업적 탭, 미발견 = 실루엣 + ???, 클릭 → 상세 카드, 검색·필터, 완성률.
import { enemyDisplayHp } from '../enemyhp.js';
import { plainVibe } from '../plain_v2.js';
import { spinOpts } from '../coinrender.js';
import { createBackdrop, drawHeader, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { drawRelicChips, drawRelicAura } from '../gfx/relicrarity.js';
import { drawCoin, drawCoinTip, coinTipModel, coinTipTexts } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, wrapText, measureText, PAL, C } from '../text.js';
import {
  CODEX_TABS, KIND_LABEL, speciesStarter, buildCodex, completion, filterEntries, chunkRows, groupChoices, achProgress, rewardText, eventRecap,
} from '../meta/model.js';
import { layoutKeywordText, drawKeywordLayout, drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { ladderHidden } from '../meta/ladder.js';
import { drawEntryIcon, drawAchBadge, drawBar, rainbowAt, RARITY_COLOR } from '../meta/draw.js';
import { drawTagIcon, drawJobStar } from '../gfx/stratchip.js';
import { STRAT_META, stratName } from '../strat.js';
import { STRAT_TAGS } from '../../shared/v2/constants.js';
import { tipW } from '../gfx/tipfont.js';
import { panelModel } from '../keywords/layout.js';
import { detailLayout, createScroll, thumbRect, hintFlags, HINT_H, SEARCH_BOX } from './codex_panel.js';

const GRID = { x: 12, y: 92, w: 388, h: 258 };
const DET = { x: 408, y: 92, w: 220, h: 258 };
const GEOM = {
  coins: { cell: 40, cols: 9 }, relics: { cell: 40, cols: 9 }, items: { cell: 40, cols: 9 },
  enemies: { cell: 68, cols: 5 }, species: { cell: 68, cols: 5 }, achievements: { cell: 38, cols: 1 }, events: { cell: 44, cols: 1 },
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
  const scroll = createScroll(); // FX66: 코인 상세 설명 상자 안 세로 스크롤(캔버스 UI 스크롤)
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
    if (seenW) seenW.hidden = tab === 'events'; // CX1: 이벤트 탭은 발견한 것만 있으므로 '미발견' 필터가 없다
    listW.hit = { x: listW.x, y: listW.y, w: listW.w, h: listW.h };
    listW.items = tab === 'achievements' ? filtered.map((e) => [e]) : chunkRows(filtered, g.cols);
    listW.setScroll(0);
    listW.selected = -1;
    if (!keepSel || !filtered.includes(sel)) pick(filtered[0] || null);
  }

  function pick(e) {
    sel = e;
    page = 0;
    scroll.reset();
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
    const c = tab === 'events' ? 0 : Math.floor((x - listW.x) / (g.cell + 2));
    return listW.items[r][c] || null;
  }

  function renderRow(g, row, x, y, w, h, st) {
    const gm = geom();
    row.forEach((e, c) => {
      const cx = x + c * (gm.cell + 2);
      if (tab === 'achievements') { renderAch(g, e, x, y, w, h, st.hover); return; }
      if (tab === 'events') { renderEvent(g, e, x, y, w, h); return; }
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

  function renderEvent(g, e, x, y, w, h) {
    const on = e === sel;
    drawPanel(g, on ? 'ui_frame_neon' : 'ui_frame_dark', x, y, w, h - 2, { slice: 5 });
    drawAsset(g, e.art, x + 4, y + 4, { w: 34, h: 34 });
    drawText(g, e.name, x + 46, y + 6, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 54 });
    const rc = eventRecap(e.ref, e.pick);
    drawText(g, rc.pickLabel ? `고른 것: ${rc.pickLabel.replace(/\s*\(.*$/, '')}` : rc.situation, x + 46, y + 22, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: w - 54 });
    if (on) { g.fillStyle = PAL[rainbowAt(ctx, 0, 20)]; g.fillRect(x, y - 1, w, 1); g.fillRect(x, y + h - 2, w, 1); }
  }

  let achHover = null;
  function renderAch(g, e, x, y, w, h, hover) {
    drawPanel(g, 'ui_frame_dark', x, y, w, h - 2, { slice: 5 });
    drawAchBadge(g, x + 6, y + 5, { done: e.discovered, t, reduceFx: ctx.cycle.reduceFx });
    const a = e.ref;
    if (e.masked) { // ST4: 진엔딩 전 미달성 업적은 이름만 '???' — 조건·진행·보상 없음
      drawText(g, e.name, x + 38, y + 12, { font: 'md', color: C.mauve_1, shadow: true });
      return;
    }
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

  // FX66: 코인 상세 — 코인 그림(고정 32×32, 가로 중앙)·검은 설명 상자(고정 높이, 안에서 스크롤). 코인·발견 여부와 무관하게 구성 요소 위치가 같다.
  const boxFrame = (g, L) => { drawPanel(g, 'ui_frame_dark', L.box.x, L.box.y, L.box.w, L.box.h, { slice: 5 }); g.fillStyle = PAL[0]; g.fillRect(L.clip.x, L.clip.y, L.clip.w, L.clip.h); };
  function drawCoinLocked(g, e) {
    const L = detailLayout(DET, tipW());
    drawEntryIcon(g, ctx, e, L.coin.x - 16, L.coin.y - 16, 64, { discovered: false }); // 실루엣 = 기준 자리(32×32 를 64 칸 가운데에 그린다)
    boxFrame(g, L);
    scroll.setView(L.clip.h);
    const w = L.content.w - 16;
    const body = e.locked && e.lockText ? [{ t: e.lockText, c: C.orange_3 }] : [{ t: '아직 발견하지 못했어요.', c: C.mauve_2 }, { t: '런을 진행하다 보면 만나게 돼요.', c: C.mauve_2 }];
    drawText(g, '???', L.box.x + (L.box.w >> 1), L.clip.y + 10, { font: 'lg', align: 'center', color: C.mauve_1, shadow: true });
    let y = L.clip.y + 36;
    for (const p of body) { y = lines(g, p.t, L.content.x + 8, y, w, p.c) + 6; }
    scroll.setContent(0);
    if (globalThis.__tf) globalThis.__tf.codexDetail = { coin: L.coin, box: L.box, pos: 0, max: 0, contentH: 0, id: e.id, discovered: false, at: Date.now() };
  }
  function drawCoinDetail(g, e) {
    const L = detailLayout(DET, tipW());
    const view = (ctx.viewContent || ctx.content).coinView({ id: e.id });
    const spin = spinOpts(t, ctx.cycle.reduceFx, 6);
    const hovered = mouse.x >= L.coin.x && mouse.x < L.coin.x + L.coin.w && mouse.y >= L.coin.y && mouse.y < L.coin.y + L.coin.h;
    drawCoin(g, view, { x: L.coin.x, y: L.coin.y + (hovered && !ctx.cycle.reduceFx ? -2 : 0), frame: spin.frame, xfade: spin.xfade, scale: 1, clock: ctx.cycle.clock, aura: 'full', auraClip: { x: -40, y: -34, w: 112, h: 100 } });
    boxFrame(g, L);
    // 내용 높이: 설명 모델 + 키워드 줄 + flavor (모두 상자 안 좌표)
    const m = coinTipModel(view, { level: 'detail', maxH: 100000 });
    const ents = keywordsFor(coinTipTexts(m));
    const km = ents.length ? panelModel(ents, { detail: false, w: m.w }) : null;
    const fl = r_flavor(e) ? wrapText(r_flavor(e), m.w - 16, 'sm') : [];
    const kwY = m.h + 2;
    const flY = kwY + (km ? km.h : 0) + 4;
    const contentH = flY + (fl.length ? fl.length * 10 + 8 : 4);
    scroll.setView(L.clip.h);
    scroll.setContent(contentH);
    const oy = L.clip.y - scroll.pos;
    g.save();
    g.beginPath(); g.rect(L.clip.x, L.clip.y, L.clip.w, L.clip.h); g.clip();
    drawCoinTip(g, view, { x: L.content.x, y: oy, w: 0, h: 0 }, { panel: false, level: 'detail', maxH: 100000, bare: { x: L.content.x, y: oy, rect: L.box } });
    if (km) drawKeywordPanel(g, ents, null, null, { detail: false, at: { x: L.content.x, y: oy + kwY, w: m.w, bare: true } });
    if (fl.length) drawText(g, fl.join('\n'), L.content.x + 8, oy + flY, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 10 });
    g.restore();
    // 스크롤 표시: 넘칠 때만 — 얇은 막대 + 위/아래 그라데이션 힌트
    const th = thumbRect(L.bar, L.clip.h, contentH, scroll.pos);
    if (th) {
      const hf = hintFlags(L.clip.h, contentH, scroll.pos);
      g.fillStyle = PAL[3]; g.fillRect(L.bar.x, L.bar.y, L.bar.w, L.bar.h);
      g.fillStyle = PAL[27]; g.fillRect(th.x, th.y, th.w, th.h);
      if (hf.up) fadeHint(g, L.clip.x, L.clip.y, L.clip.w - 6, 1);
      if (hf.down) fadeHint(g, L.clip.x, L.clip.y + L.clip.h - HINT_H, L.clip.w - 6, -1);
    }
    if (globalThis.__tf) globalThis.__tf.codexDetail = { coin: L.coin, box: L.box, pos: scroll.pos, max: scroll.max, contentH, id: e.id, discovered: true, at: Date.now() };
  }
  const r_flavor = (e) => (e.ref && e.ref.flavor) || '';
  function fadeHint(g, x, y, w, dir) { // 위(dir 1: 위가 진함)/아래(dir -1) 가장자리를 검은색으로 점점 옅게
    for (let i = 0; i < HINT_H; i++) {
      const a = 0.85 * (1 - i / HINT_H);
      g.globalAlpha = a; g.fillStyle = PAL[0];
      g.fillRect(x, dir > 0 ? y + i : y + HINT_H - 1 - i, w, 1);
    }
    g.globalAlpha = 1;
  }

  function drawDetail(g) {
    drawPanel(g, 'ui_frame_act_mauve', DET.x, DET.y, DET.w, DET.h);
    const e = sel;
    const x = DET.x + 10;
    const w = DET.w - 20;
    if (!e && tab === 'events') { lines(g, '이벤트를 만나면 여기에 기록돼요.', x, DET.y + 100, w, C.mauve_2); return; }
    if (!e) { drawText(g, '표시할 항목이 없어요', DET.x + (DET.w >> 1), DET.y + 110, { font: 'md', align: 'center', color: C.mauve_2 }); return; }
    if (!e.discovered && tab === 'coins') { drawCoinLocked(g, e); return; }
    if (!e.discovered) {
      drawEntryIcon(g, ctx, e, DET.x + ((DET.w - 64) >> 1), DET.y + 12, 64, { discovered: false });
      drawText(g, '???', DET.x + (DET.w >> 1), DET.y + 84, { font: 'lg', align: 'center', color: C.mauve_1, shadow: true });
      const shownLock = e.locked && !!e.lockText; // ST4: 진엔딩 전엔 잠금 조건이 비어 있다 — 일반 문구
      let y = lines(g, shownLock ? e.lockText : '아직 발견하지 못했어요.', x, DET.y + 112, w, shownLock ? C.orange_3 : C.mauve_2);
      if (!shownLock) lines(g, tab === 'enemies' ? '전투에서 만나면 열려요.' : tab === 'species' ? '종족을 해금하면 열려요.' : '런을 진행하다 보면 만나게 돼요.', x, y + 6, w, C.mauve_2);
      return;
    }
    const r = e.ref;
    if (tab === 'events') {
      const rc = eventRecap(r, e.pick);
      drawPanel(g, 'ui_frame_dark', DET.x + 8, DET.y + 8, 70, 70, { slice: 5 });
      drawAsset(g, e.art, DET.x + 11, DET.y + 11, { w: 64, h: 64 });
      drawText(g, r.name, DET.x + 86, DET.y + 14, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 78 });
      const acts = r.acts ? r.acts.map((a) => `${a}막`).join('·') : '전 막';
      drawText(g, acts, DET.x + 86, DET.y + 32, { font: 'sm', color: C.mauve_2, shadow: true });
      let y = lines(g, rc.situation, x, DET.y + 88, w, C.white);
      if (rc.pickLabel) {
        drawText(g, '내가 고른 것', x, y + 10, { font: 'sm', color: C.mauve_2, shadow: true });
        y = lines(g, rc.pickLabel, x, y + 22, w, C.cyan_3);
        if (rc.result) {
          drawText(g, '결과', x, y + 10, { font: 'sm', color: C.mauve_2, shadow: true });
          lines(g, rc.result, x, y + 22, w, C.white);
        }
      } else lines(g, '고른 기록이 없어요.', x, y + 10, w, C.mauve_2);
      return;
    }
    if (tab === 'coins') {
      drawCoinDetail(g, e);
    } else if (tab === 'relics' || tab === 'items') {
      if (tab === 'relics') drawRelicAura(g, r, DET.x + 38, DET.y + 38, 48, { reduceFx: ctx.cycle.reduceFx, clip: { x: -34, y: -34, w: 68, h: 68 } });
      drawAsset(g, tab === 'relics' ? 'ui_slot_relic' : 'ui_slot_consum', DET.x + 12, DET.y + 12, { scale: 2, frame: 0 });
      drawIcon(g, e.art, DET.x + 12 + (tab === 'relics' ? 2 : 4) * 2, DET.y + 12 + (tab === 'relics' ? 2 : 4) * 2, { scale: 2 });
      drawText(g, r.name, DET.x + 80, DET.y + 16, { font: 'md', color: C.yellow_3, shadow: true, maxWidth: w - 72 });
      if (tab === 'relics') drawRelicChips(g, DET.x + 84 + Math.min(measureText(r.name, 'md'), w - 72), DET.y + 17, r);
      const sub = tab === 'relics' ? `${KIND_LABEL[r.kind] || r.kind} 유물${r.species ? ` · ${(ctx.viewContent || ctx.content).getSpecies(r.species).name}` : ''}` : `소모품 · 칩 ${r.price}`;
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
          const relic = speciesStarter(ctx.viewContent || ctx.content, r);
          drawIcon(g, relic.art, x, y);
          drawText(g, relic.name, x + 28, y + 2, { font: 'sm', color: C.yellow_3, shadow: true, maxWidth: w - 30 });
          drawText(g, '시작 유물', x + 28, y + 13, { font: 'sm', color: C.mauve_2, shadow: true });
          y += 34;
          // FX70: 종족 효과는 전부 시작 유물 문구에 있다 — 문구를 먼저, 한 줄 요약(desc)은 그 아래 작게
          y = lines(g, relic.text, x, y, w, C.white, 'sm', 10, true);
          y = lines(g, r.desc, x, y + 6, w, C.mauve_2, 'sm', 10, true);
          kwBelow(g, [relic.text, r.desc], y);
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
      ui.add({ type: 'search', x: SEARCH_BOX.x, y: SEARCH_BOX.y, w: SEARCH_BOX.w, h: SEARCH_BOX.h, label: '검색', silent: false, render() {}, activate: askSearch });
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
      for (const c of CODEX_TABS) { if (c.id === 'events') continue; const cc = completion(buildCodex((ctx.viewContent || ctx.content), save(), c.id)); f += cc.found; n += cc.total; }
      overall = { found: f, total: n, pct: n ? Math.floor((f * 100) / n) : 0 };
      const evArt = new Set(buildCodex((ctx.viewContent || ctx.content), save(), 'events').map((e) => e.art));
      if (evArt.size && ctx.assets && ctx.assets.load) ctx.assets.load((a) => evArt.has(a.id), { priority: 5 });
      ctx.audio.playSfx('sfx_ui_click');
    },
    update() { t++; backdrop.update(); if (actor) actor.update(); scroll.tick(); ui.update(); },
    render(g) {
      backdrop.render(g);
      drawHeader(g, ctx, '도감', `전체 ${overall.pct}%`);
      const cc = completion(entries);
      if (tab === 'events' || (tab === 'achievements' && ladderHidden(save()))) drawText(g, CODEX_TABS.find((c) => c.id === tab).label, 372, 8, { font: 'sm', color: C.white, shadow: true }); // CX1: 총량·완성률을 보이지 않는다
      else {
        drawText(g, `${CODEX_TABS.find((c) => c.id === tab).label} ${cc.found}/${cc.total}`, 372, 8, { font: 'sm', color: C.white, shadow: true });
        drawBar(g, 372, 20, 110, 8, cc.pct / 100, 'ui_bar_hp');
        drawText(g, `${cc.pct}%`, 488, 19, { font: 'sm', color: C.yellow_3, shadow: true });
      }
      // 검색 상자
      drawPanel(g, 'ui_frame_dark', SEARCH_BOX.x, SEARCH_BOX.y, SEARCH_BOX.w, SEARCH_BOX.h, { slice: 5 });
      const sx = SEARCH_BOX.x + 8;
      const sw = SEARCH_BOX.w - 16;
      drawText(g, query ? query : '이름 검색…  (/)', sx, 44, { font: 'sm', color: query ? C.white : C.mauve_1, shadow: true, maxWidth: sw });
      if (query && ((t >> 4) & 1) === 0) drawText(g, '|', sx + Math.min(sw, measureText(query, 'sm')), 44, { font: 'sm', color: C.yellow_3 });
      if (!(tab === 'achievements' && ladderHidden(save()))) drawText(g, `${filtered.length}개`, 628, 46, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
      if (tab !== 'achievements') drawDetail(g);
      achHover = null;
      ui.render(g);
      if (achHover) drawKeywordPanel(g, keywordsFor(achHover.texts), achHover.rect, achHover.rect);
    },
    onInput(ev) {
      if (ev.type === 'pointermove') mouse = { x: ev.x, y: ev.y };
      if (tab === 'coins' && sel && sel.discovered && !ui.hasModal()) { // FX66: 설명 상자 스크롤 — 휠·드래그·키보드(상자 위에서만 휠·드래그 소비, 페이지 스크롤은 input.js 가 막는다)
        const bx = detailLayout(DET, tipW()).box;
        const inBox = (x, y) => x >= bx.x && x < bx.x + bx.w && y >= bx.y && y < bx.y + bx.h;
        if (ev.type === 'wheel' && inBox(ev.x, ev.y)) { scroll.wheel(ev.dy); return; }
        if (ev.type === 'pointerdown' && inBox(ev.x, ev.y)) scroll.dragStart();
        else if (ev.type === 'drag' && inBox(ev.sx ?? ev.x, ev.sy ?? ev.y)) { scroll.dragMove(ev.dy || 0); return; }
        else if (ev.type === 'pointerup') scroll.dragEnd();
        else if (ev.type === 'keydown' && !ev.ctrl) {
          const arrow = ev.key === 'ArrowUp' || ev.key === 'ArrowDown';
          if ((!arrow || inBox(mouse.x, mouse.y)) && scroll.key(ev.key)) return; // ↑↓ 는 포인터가 상자 위일 때만(위젯 포커스 이동과 안 부딪히게), PageUp/PageDown/Home/End 는 항상
        }
      }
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
