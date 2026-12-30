// 코인 주머니(SCR_pouch_view, push 오버레이): 10열 격자(스크롤·드래그·휠) · 필터(희귀도·태그·강화)·정렬 · 전투 중 더미 탭(뽑기/버림/소멸)
// · pick 모드(상점 서비스·휴식·이벤트 pending 의 코인 대상 선택: 단일/면/합성). 결과는 pop(result) 로 아래 씬의 onResume 에 전달.
import { spinOpts } from '../coinrender.js';
import { createUi } from '../gfx/widgets.js';
import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';
import { josaQ, josa } from '../josa.js';
import { coinNameText } from '../coinname.js';
import { dimScreen } from './common.js';
import { drawPanel } from '../gfx/sprites.js';
import { drawCoin, drawCoinTip, jackpotRowText } from '../gfx/coins.js';
import { avoidRects } from '../tooltip.js';
import { diffParts, shopCoinPanel } from '../coininfo.js';
import { toneRuns } from '../gfx/facetone.js';
import { drawNumber } from '../gfx/sprites.js';
import { drawText, measureText, clampText, C, PAL } from '../text.js';
import { rarityColor, rarityLabel } from '../runscreens/cards.js';
import { tagLabel } from '../tags.js';
import { drawStratRow, drawShareBar, drawTagIcon, drawJobStar } from '../gfx/stratchip.js';
import { stratChips, topShares, directionLine, stratName } from '../strat.js';
import { tagShare, dominantTag } from '../../shared/v2/jobbias.js';
import { curseChipOf, drawCurseChip, chipWidth, synergyLine, curseCounts } from '../gfx/cursechip.js';
import { drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { createCardTap, isTouchLike } from '../tapgate.js';
import { tipCoachOnce } from '../tipcoach.js';
import { tipW } from '../gfx/tipfont.js';
import {
  cardEntries, filterEntries, sortEntries, tagsOf, chunkRows, faceSummary, SORT_MODES, TIMING_FILTERS, sortLabel, upgradePreview, mergePreview, mergeSummary,
} from '../runscreens/model.js';

const COLS = 10;
const CELL_W = 56;
const CELL_H = 60;
const GRID = { x: 24, y: 94, w: 592, h: 188 }; // FX77: 하단 카드에 확률 줄을 얹느라 카드가 10px 올라가 격자(3줄 = 180)를 짧게
/** UIQ7: 고르기 모드(spec)에서는 격자를 짧게 하고 그 아래 오른쪽에 미리보기 패널(PREVIEW_Y)을 둔다 — 코인이 많아도 패널이 칸을 덮지 않는다(SV2 인계). */
const GRID_SPEC_H = 120;
const PREVIEW_Y = 224;
const PREVIEW_Y_TALL = 220;
// VER2: 하단 정보창(24..364)의 앞/뒤 면 줄 — 뒤 열(x 216)이 maxWidth 150 이라 글이 오른쪽 테두리(안쪽 ≈360)를 넘었다.
// FX77: 이름 줄 아래에 앞·뒤·잭팟 확률 줄(상점 하단 패널과 같은 shopCoinPanel)과 ★ 잭팟 줄 자리를 더해 카드가 위로 10px·아래로 4px 커졌다.
export const INFO_PANEL = Object.freeze({ x: 24, y: 290, w: 340, h: 62 });
export const INFO_FACE_COLS = Object.freeze({ H: { labelX: 34, textX: 50, w: 148 }, T: { labelX: 200, textX: 216, w: 142 } });
const RARITIES = [['all', '희귀도: 전체'], ['basic', '희귀도: 기본'], ['common', '희귀도: 일반'], ['uncommon', '희귀도: 고급'], ['rare', '희귀도: 희귀'], ['curse', '희귀도: 저주']];
/** VER1: 색 토막을 낱말(공백) 단위로 폭 w 안에 이어 붙여 줄로 나눈다 → 줄마다 [{...토막, text, x}]. maxLines 를 넘기면 마지막 줄 끝에 …. */
export function flowRuns(runs, w, maxLines) {
  const lines = [[]];
  let used = 0;
  for (const r of runs) {
    for (const word of r.text.split(/(?<=\s)/)) {
      if (used > 0 && used + measureText(word.trimEnd(), 'sm') > w) {
        if (lines.length >= maxLines) { lines[lines.length - 1].push({ ...r, text: '…', changed: false, x: used }); return lines; }
        lines.push([]);
        used = 0;
      }
      lines[lines.length - 1].push({ ...r, text: word, x: used });
      used += measureText(word, 'sm');
    }
  }
  return lines;
}

const KIND_LABEL = { remove: '제거', upgrade: '강화', merge: '합성', transform: '변환', swap: '교환', reforge: '리포지' };

export function createPouchViewScene(ctx) {
  let ui = null;
  let params = {};
  let t = 0;
  let tab = 'all';
  let tabs = null;
  let list = null;
  let entries = [];
  let shown = [];
  let tagList = ['all'];
  const filt = { rarity: 'all', tag: 'all', upgraded: false, sort: 'order', timing: 'all' };
  let mouse = { x: -1, y: -1, touch: false };
  let focusInst = null;
  let selA = null;
  let selB = null;
  let spec = null;
  let cand = new Map();
  let groupOf = new Map();
  let btnA = null;
  let btnB = null;
  let btnC = null;
  let closeBtn = null;
  let filterBtns = {};

  const run = () => ctx.state.run;

  function cardsFor(id) {
    const r = run();
    // 전투가 넘기는 piles 에는 'all' 이 없고(주머니 전체 = 런 주머니) 소멸 더미 키는 'vanish' 다 — 그대로 찾으면 「비어 있어요」로 보였다(UIQ4).
    if (params.piles && id === 'all') return r ? r.pouch.cards : [];
    if (params.piles) return (params.piles[id === 'exhaust' ? 'vanish' : id] || []).map((c) => (typeof c === 'string' ? r.pouch.cards.find((x) => x.inst === c) : c)).filter(Boolean);
    if (id === 'all') return r ? r.pouch.cards : [];
    const b = r && r.screen === 'battle' ? r.battle : null;
    if (!b) return [];
    return { draw: b.drawPile, discard: b.discardPile, exhaust: b.vanishPile }[id] || [];
  }

  function pileTabs() {
    const r = run();
    if (params.piles) return Object.keys(params.piles).length > 0;
    return !!(r && r.screen === 'battle' && r.battle);
  }

  function recompute() {
    const all = cardEntries(ctx.content, cardsFor(tab));
    entries = all;
    tagList = ['all', ...tagsOf(all)];
    if (!tagList.includes(filt.tag)) filt.tag = 'all';
    const sortMode = tab === 'draw' ? 'name' : filt.sort;
    shown = sortEntries(filterEntries(all, filt), sortMode);
    list.items = chunkRows(shown, COLS);
    list.setScroll(0);
    filterBtns.rarity.label = RARITIES.find((r) => r[0] === filt.rarity)[1];
    filterBtns.tag.label = filt.tag === 'all' ? '태그: 전체' : `태그: #${tagLabel(filt.tag)}`;
    filterBtns.timing.label = TIMING_FILTERS.find((x) => x[0] === filt.timing)[1];
    filterBtns.timing.hidden = !entries.some((e) => e.view.rarity === 'curse'); // 저주가 없으면 숨긴다
    filterBtns.up.label = filt.upgraded ? '강화만 ✓' : '강화만';
    filterBtns.sort.label = `정렬: ${sortLabel(filt.sort, !!(ctx.state.run && ctx.state.run.rulesVersion === 2))}`;
  }

  function cellAt(x, y) {
    if (!list || x < list.x || x >= list.x + COLS * CELL_W + 8 || y < list.y || y >= list.y + list.h) return null;
    const row = list.rowAt(list.x + 2, y);
    if (row < 0) return null;
    const col = Math.floor((x - list.x - 6) / CELL_W);
    if (col < 0 || col >= COLS) return null;
    return list.items[row][col] || null;
  }

  const isCand = (inst) => !spec || cand.has(inst);

  function candidateAfter(inst) {
    if (!spec) return true;
    if (spec.mode === 'merge') {
      if (!selA) return cand.has(inst);
      const g = groupOf.get(selA);
      return !!g && g.insts.includes(inst);
    }
    return cand.has(inst);
  }

  function select(e) {
    const inst = e.card.inst;
    focusInst = inst;
    if (!spec) { ctx.scenes.push('coinDetail', { card: e.card }); return; }
    if (!candidateAfter(inst)) { ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast(spec.mode === 'merge' && selA ? '같은 코인만 고를 수 있어요' : '이 코인은 대상이 아니에요', { tone: 'warn' }); return; }
    ctx.audio.playSfx('sfx_ui_click');
    if (spec.mode === 'merge') {
      if (!selA) selA = inst;
      else if (inst === selA) { selA = null; selB = null; } else selB = inst;
    } else selA = selA === inst ? null : inst; // 같은 코인을 다시 누르면 선택 해제(확정 전 되돌리기)
    syncButtons();
  }

  function finish(result) {
    ctx.audio.playSfx(result ? 'sfx_ui_click' : 'sfx_ui_cancel');
    ctx.scenes.pop(result);
  }

  function entryOf(inst) { return entries.find((e) => e.card.inst === inst) || cardEntries(ctx.content, cardsFor('all')).find((e) => e.card.inst === inst) || null; }

  function syncButtons() {
    for (const b of [btnA, btnB, btnC]) b.hidden = true;
    const sel = selA && entryOf(selA);
    if (!spec) {
      if (focusInst) { btnC.hidden = false; btnC.label = '자세히'; }
      return;
    }
    if (focusInst) { btnC.hidden = false; btnC.label = '자세히'; }
    const verb = KIND_LABEL[spec.kind] || '선택';
    if (!sel) { // 고르기 전에도 확정 버튼 자리를 비활성으로 보여 준다(어디를 눌러야 끝나는지 알 수 있게)
      const faceMode = spec.mode === 'face';
      btnA.hidden = false; btnA.disabled = true; btnA.variant = 'primary'; btnA.label = faceMode ? `앞면 ${verb}` : spec.mode === 'merge' ? '합성' : verb;
      if (faceMode) { btnB.hidden = false; btnB.disabled = true; btnB.variant = 'primary'; btnB.label = `뒷면 ${verb}`; }
      return;
    }
    btnA.disabled = false; btnB.disabled = false;
    if (spec.mode === 'single') { btnA.hidden = false; btnA.label = verb; btnA.variant = 'primary'; }
    else if (spec.mode === 'face') {
      const ent = spec.entries.find((x) => x.inst === selA);
      btnA.hidden = false; btnA.label = `앞면 ${verb}`; btnA.disabled = !ent.faces.includes('H'); btnA.variant = 'primary';
      btnB.hidden = false; btnB.label = `뒷면 ${verb}`; btnB.disabled = !ent.faces.includes('T'); btnB.variant = 'primary';
    } else if (spec.mode === 'merge') {
      btnA.hidden = false; btnA.label = '합성'; btnA.variant = 'primary'; btnA.disabled = !selB;
    }
  }

  function onA() {
    if (!spec) return;
    if (spec.mode === 'single') finish({ inst: selA });
    else if (spec.mode === 'face') finish({ inst: selA, face: 'H' });
    else if (spec.mode === 'merge' && selA && selB) finish({ a: selA, b: selB });
  }

  function onB() {
    if (spec && spec.mode === 'face') finish({ inst: selA, face: 'T' });
  }

  function drawCell(g, e, x, y) {
    const inst = e.card.inst;
    const hov = focusInst === inst && !spec ? true : mouse.inst === inst;
    const dim = spec ? !candidateAfter(inst) : false;
    const chosen = inst === selA || inst === selB;
    const cand2 = spec && !dim;
    if (hov || chosen) drawPanel(g, chosen ? 'ui_frame_warm' : 'ui_frame_neon', x + 1, y, CELL_W - 2, CELL_H - 2, { alpha: 0.9 });
    else if (cand2) {
      g.fillStyle = PAL[20];
      g.globalAlpha = 0.35 + (ctx.cycle.reduceFx ? 0 : Math.sin(t / 10 + e.idx) * 0.15);
      g.fillRect(x + 2, y + 1, CELL_W - 4, CELL_H - 4);
      g.globalAlpha = 1;
    }
    const v = { ...e.view, up: e.card.up };
    const spin = hov ? spinOpts(t, ctx.cycle.reduceFx) : { frame: 0, xfade: 0 };
    drawCoin(g, v, { x: x + 12, y: y + (hov ? 1 : 3), frame: spin.frame, xfade: spin.xfade, scale: 1, disabled: dim, clock: ctx.cycle.clock, alpha: dim ? 0.55 : 1, aura: 'compact', hover: hov, auraClip: { x: -((CELL_W - 2) >> 1) + 1, y: -19, w: CELL_W - 2, h: 40 } });
    for (const [face, nx] of [['H', 6], ['T', 32]]) {
      const sm = faceSummary(e.view, face);
      if (sm) drawNumber(g, sm.n, x + nx + (sm.n < 10 ? 6 : 0), y + 42, { sheet: sm.sheet, alpha: dim ? 0.4 : 1 });
      else drawText(g, '·', x + nx + 8, y + 41, { font: 'sm', color: C.mauve_2 });
    }
    if (e.view.merged) drawText(g, '합', x + 43, y + 4, { font: 'sm', color: C.lime_3, shadow: true });
    const sc = stratChips(e.view);
    if (sc.length) drawTagIcon(g, sc[0].tag, x + 2, y + 3, { alpha: dim ? 0.45 : 0.95 }); // D4: 주 태그 아이콘(모서리) + 직업 표지
    if (e.view.job) drawJobStar(g, e.view.species, x + 2, y + 14, { alpha: dim ? 0.45 : 1 });
  }

  /** 주머니 태그 분포 막대 + 상위 3 태그 + 지금 이 덱의 방향 한 줄(제목 오른쪽, 844×390 에서도 같은 논리 좌표). */
  function drawDeckDirection(g, low = false) {
    const r = run();
    const ox = low ? 96 : 156; // FX29b: 제목이 길면(강화·합성 선택) 그래프를 제목 아래 줄로 내린다
    const oy = low ? 20 : 0;
    if (!r || !r.pouch || !r.pouch.cards.length || !r.pouch.cards.some((c) => stratChips(ctx.content.coinView(c)).length)) return;
    const share = tagShare(ctx.content, r.pouch.cards);
    const jcs = r.speciesId ? ctx.content.getSpecies(r.speciesId).jobClasses ?? [] : [];
    drawShareBar(g, share, ox, 14 + oy, 200, 6);
    let lx = ox;
    for (const s of topShares(share, 3)) {
      drawTagIcon(g, s.tag, lx, 24 + oy);
      const label = `${stratName(s.tag)} ${s.pct}%`;
      drawText(g, label, lx + 11, 24 + oy, { font: 'sm', color: C.cream, shadow: true });
      lx += 11 + measureText(label, 'sm') + 8;
    }
    const dom = dominantTag(share, ctx.content.jobBias);
    drawText(g, directionLine(share, { dominantShare: ctx.content.jobBias.dominantShare, jobClasses: jcs }), ox, 35 + oy, { font: 'sm', color: dom ? C.lime_3 : C.mauve_2, shadow: true });
  }

  function infoPanel(g) {
    drawPanel(g, 'ui_frame_dark', INFO_PANEL.x, INFO_PANEL.y, INFO_PANEL.w, INFO_PANEL.h); // FX45: 면 2줄이 테두리에 닿지 않게 줄을 3px 올림
    const inst = mouse.inst || selB || selA || focusInst; // 호버가 없으면 고른 코인 요약을 고정 칸에 계속 보여 준다(툴팁에 의존하지 않는다)
    const e = inst ? entryOf(inst) : null;
    if (!e) {
      const msg = spec ? (spec.sub || '대상을 눌러 골라요') : '코인을 누르면 자세히 볼 수 있어요';
      drawText(g, msg, 34, 312, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 320 });
      return;
    }
    const v = e.view;
    drawCoinName(g, v, 34, 294, { font: 'md', color: rarityColor(v.rarity) });
    const chip = curseChipOf(v);
    const r0 = run();
    const bs = r0 && r0.screen === 'battle' && r0.battle ? r0.battle : null;
    const syn = synergyLine(v, bs ? curseCounts(ctx.content, bs) : { curses: curseCounts(ctx.content, { hand: [], table: [], drawPile: [], discardPile: r0 ? r0.pouch.cards : [] }).curses });
    let chx = 34 + coinNameWidth(v, 'md') + 6;
    if (chip) { drawCurseChip(g, chip, chx, 295, { drawText, measure: measureText }); chx += chipWidth(measureText, chip) + 6; }
    drawStratRow(g, v, chx, 294, { align: 'left', maxW: 350 - chx - 80, tick: t, reduceFx: ctx.cycle.reduceFx });
    const panel = shopCoinPanel(v, { rarity: rarityLabel(v.rarity) }); // FX77: 확률(앞·뒤·잭팟)은 독립 줄로, 부제는 희귀도·유형만
    drawText(g, panel.oddsText, 34, 307, { font: 'sm', color: C.mauve_2, shadow: true });
    drawText(g, syn ? syn.text : panel.sub, 356, 296, { font: 'sm', color: syn ? (syn.active ? C.lime_3 : C.mauve_2) : C.mauve_2, align: 'right', shadow: true });
    for (const f of ['H', 'T']) {
      const fv = v.faces[f];
      const col = INFO_FACE_COLS[f];
      drawText(g, `${f === 'H' ? '앞' : '뒤'}${fv && fv.up ? '▲' : ''}`, col.labelX, 318, { font: 'sm', color: f === 'H' ? C.orange_3 : C.cyan_3, shadow: true });
      drawKeywordText(g, fv ? fv.text : '', col.textX, 318, { font: 'sm', color: f === 'H' ? C.orange_3 : C.cyan_3, shadow: true, maxWidth: col.w, maxLines: 2 }); // FX45: 아래 줄 상자(46px)에 2줄까지, 넘치면 …(전체는 툴팁·자세히)
    }
    const jrow = jackpotRowText(v); // FX77: 잭팟이 앞+뒤 그대로가 아닌 코인만 ★ 잭팟 줄(한 줄 말줄임 — 전체는 툴팁·자세히에 있다. 하단 카드는 높이가 고정이라 줄바꿈하지 않는다)
    if (jrow) drawText(g, clampText(jrow, 326, 'sm', 1), 34, 339, { font: 'sm', color: C.yellow_4, shadow: true });
    // 키워드 패널은 버튼을 덮지 않는 자리에만 그린다: 확정 버튼(A/B)이 있으면 생략, '자세히'(C)만 있으면 그 오른쪽
    if ((btnA && !btnA.hidden) || (btnB && !btnB.hidden)) return;
    const atX = btnC && !btnC.hidden ? 444 : 370;
    drawKeywordPanel(g, keywordsFor(['H', 'T'].map((f) => v.faces[f] && v.faces[f].text)), null, null, { detail: false, at: { x: atX, y: 292, w: 620 - atX, maxH: 58 } });
  }

  /** 강화 후보 면별 {face, ok, from, to, parts}: 후보가 아닌 면(이미 강화됨 등)은 ok=false. */
  function faceRows(e) {
    const ent = spec.entries.find((x) => x.inst === e.card.inst);
    return ['H', 'T'].map((f) => {
      if (!ent || !ent.faces.includes(f)) return { face: f, ok: false, from: e.view.faces[f] ? e.view.faces[f].text : '' };
      const p = upgradePreview(ctx.content, e.card, f);
      return { face: f, ok: true, from: p.from, to: p.to, parts: diffParts(p.from, p.to) };
    });
  }

  /** 호버(또는 고른) 코인 기준 미리보기: 고르기 전에도 후보에 올리면 항상 보인다(툴팁에만 의존하지 않는다 — 터치는 탭으로 고르면 고정). */
  function previewInst() { return selA || (spec && spec.mode === 'face' && mouse.inst && candidateAfter(mouse.inst) ? mouse.inst : null); }

  function previewPanel(g) {
    if (!spec) return;
    const inst = previewInst();
    const e = inst && entryOf(inst);
    if (!e) {
      const hint = spec.mode === 'face' && spec.kind !== 'reforge' ? '코인을 가리키거나 누르면\n강화 전 ▸ 후를 보여 줘요' : '코인을 누르면\n어떻게 되는지 미리 보여 줘요';
      drawPanel(g, 'ui_frame_act_mauve', 368, PREVIEW_Y, 248, 66, { alpha: 0.9 });
      drawText(g, hint, 380, PREVIEW_Y + 16, { font: 'sm', color: C.mauve_2, shadow: true, lineHeight: 11 });
      return;
    }
    const tall = spec.mode === 'merge' && selB; // 합성 미리보기는 5줄이라 위로 키운다(HW-09)
    const py = tall ? PREVIEW_Y_TALL : PREVIEW_Y;
    drawPanel(g, 'ui_frame_act_mauve', 368, py, 248, tall ? 80 : 66, { alpha: 0.96 });
    if (spec.mode === 'face' && spec.kind !== 'reforge') {
      drawCoinName(g, e.view, 380, py + 6, { font: 'sm', color: rarityColor(e.view.rarity), maxWidth: 228 });
      let ly = py + 19;
      for (const r of faceRows(e)) {
        const lab = r.face === 'H' ? '앞' : '뒤';
        const lc = r.face === 'H' ? C.orange_3 : C.cyan_3;
        drawText(g, lab, 380, ly, { font: 'sm', color: lc, shadow: true });
        if (!r.ok) { drawText(g, `${r.from} · 이미 강화됨`, 394, ly, { font: 'sm', color: C.mauve_2, maxWidth: 216 }); ly += 21; continue; }
        const runs = toneRuns(r.parts, C.lime_3, C.white);
        const pre = measureText('강화 ▸ ', 'sm');
        const runsW = runs.reduce((a, pt) => a + measureText(pt.text, 'sm'), 0);
        if (measureText(`지금 ${r.from}`, 'sm') > 216 || pre + runsW > 216) { // VER1: 긴 조건 면은 "지금" 줄을 줄이고(하단 정보창에 전체가 있다) 강화 후 문장을 상자 폭 안에서 2줄로 잇는다
          drawText(g, '강화 ▸', 394, ly, { font: 'sm', color: C.lime_3 });
          flowRuns(runs, 216 - pre, 2).forEach((line, k) => { for (const pt of line) drawText(g, pt.text, 394 + pre + pt.x, ly + 10 * k, { font: 'sm', color: pt.color, shadow: pt.changed }); });
          ly += 21;
          continue;
        }
        drawText(g, `지금 ${r.from}`, 394, ly, { font: 'sm', color: C.mauve_2, maxWidth: 216 });
        let dx = 394;
        drawText(g, '강화 ▸', dx, ly + 10, { font: 'sm', color: C.lime_3 });
        dx += pre;
        for (const pt of runs) { drawText(g, pt.text, dx, ly + 10, { font: 'sm', color: pt.color, shadow: pt.changed }); dx += measureText(pt.text, 'sm'); }
        ly += 21;
      }
      return;
    }
    let line = '';
    if (spec.mode === 'face') line = '선택한 면이 무작위 다른 코인의 같은 면으로 바뀌어요.';
    else if (spec.mode === 'merge') {
      if (selB) { const m = mergeSummary(ctx.content, e.card); line = `「${m.name}」 합성 · ${m.count}\n${m.odds}\n${m.faces.join('\n')}${m.warn ? `\n※ ${m.warn}` : ''}`; } else line = '같은 코인을 하나 더 골라요';
    } else if (spec.kind === 'remove') line = `「${coinNameText(e.view)}」${josa(e.view.name, '을/를').slice(String(e.view.name).length)} 주머니에서 영구히 제거해요.${e.view.rarity === 'curse' && spec.curseCost ? `\n저주 코인은 ${spec.curseCost}에 없앨 수 있어요.` : ''}`;
    else if (spec.kind === 'transform') line = '같은 희귀도의 다른 코인으로 바뀌어요.';
    else if (spec.kind === 'swap') line = `「${coinNameText(e.view)}」의 앞면과 뒷면이 서로 바뀌어요.`;
    drawText(g, line, 380, py + 10, { font: 'sm', color: C.white, shadow: true, maxWidth: 228, lineHeight: 11 });
  }

  // ── 코인 툴팁(FX30): 호버(마우스) · 길게 누름(터치) — 칸 옆에, 하단 정보창·미리보기·버튼은 가리지 않는다 ──
  const ct = createCardTap(); // FX41: 터치 — 탭=기본 툴팁 고정, 더블탭=선택, 길게 누르기=상세
  function cellRect(inst) {
    for (let ri = 0; ri < list.items.length; ri++) {
      const j = list.items[ri].findIndex((e) => e.card.inst === inst);
      if (j >= 0) return { x: list.x + 6 + j * CELL_W, y: list.y + ri * CELL_H - list.scroll, w: CELL_W, h: CELL_H };
    }
    return null;
  }
  const keyOfInst = (inst) => `i:${inst}`;
  const entryInstFor = (key) => { const raw = key.slice(2); const e = entryOf(raw) ? raw : (entryOf(Number(raw)) ? Number(raw) : null); return e; };
  function renderTip(g) {
    const pinned = mouse.touch ? ct.pin() : null;
    const inst = mouse.touch ? (pinned ? entryInstFor(pinned.key) : null) : mouse.inst;
    const e = inst && entryOf(inst);
    const r = e && cellRect(inst);
    if (!r || r.y + r.h < list.y || r.y > list.y + list.h) return;
    const block = [{ x: 24, y: 57, w: 592, h: 40 }, { x: 368, y: 218, w: 252, h: 134 }]; // 필터 줄·미리보기/버튼(하단 정보창은 툴팁이 같은 내용을 담으므로 가려도 된다)
    const spots = [{ x: r.x + r.w + 4, y: 98 }, { x: r.x - 4 - tipW(), y: 98 }];
    drawCoinTip(g, { ...e.view, up: e.card.up }, r, { prefer: mouse.touch ? 'above' : 'right', avoid: [...avoidRects(), ...block], spots, level: pinned ? pinned.level : undefined });
  }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      spec = params.mode === 'pick' && params.pick ? params.pick : null;
      selA = null;
      selB = null;
      focusInst = null;
      ct.clear();
      cand = new Map();
      groupOf = new Map();
      if (spec) {
        if (spec.entries) for (const e of spec.entries) cand.set(e.inst, e);
        if (spec.groups) for (const gr of spec.groups) for (const i of gr.insts) { cand.set(i, gr); groupOf.set(i, gr); }
      }
      tab = params.tab && pileTabs() ? params.tab : 'all';
      ui = createUi(ctx);
      list = ui.list({
        x: GRID.x, y: GRID.y, w: GRID.w, h: spec ? GRID_SPEC_H : GRID.h, rowH: CELL_H, items: [],
        renderRow(g, row, x, y) { row.forEach((e, j) => drawCell(g, e, x + 6 + j * CELL_W, y)); },
      });
      list.activate = (x, y) => { const e = cellAt(x, y); if (e) select(e); };
      const fy = 66;
      filterBtns = {
        rarity: ui.button({ x: 24, y: fy, w: 130, h: 22, label: '', font: 'sm', onClick: () => { const i = RARITIES.findIndex((r) => r[0] === filt.rarity); filt.rarity = RARITIES[(i + 1) % RARITIES.length][0]; recompute(); } }),
        tag: ui.button({ x: 160, y: fy, w: 130, h: 22, label: '', font: 'sm', onClick: () => { const i = tagList.indexOf(filt.tag); filt.tag = tagList[(i + 1) % tagList.length]; recompute(); } }),
        timing: ui.button({ x: 502, y: fy, w: 114, h: 22, label: '', font: 'sm', onClick: () => { const i = TIMING_FILTERS.findIndex((x) => x[0] === filt.timing); filt.timing = TIMING_FILTERS[(i + 1) % TIMING_FILTERS.length][0]; if (filt.timing !== 'all') filt.rarity = 'curse'; recompute(); } }),
        up: ui.button({ x: 296, y: fy, w: 84, h: 22, label: '', font: 'sm', onClick: () => { filt.upgraded = !filt.upgraded; recompute(); } }),
        sort: ui.button({ x: 386, y: fy, w: 110, h: 22, label: '', font: 'sm', onClick: () => { const i = SORT_MODES.findIndex((s) => s[0] === filt.sort); filt.sort = SORT_MODES[(i + 1) % SORT_MODES.length][0]; recompute(); } }),
      };
      closeBtn = ui.button({ x: 556, y: 14, w: 60, h: 24, label: '닫기', font: 'sm', hidden: !!(spec && spec.required), onClick: () => finish(null) });
      btnC = ui.button({ x: 372, y: 310, w: 66, h: 30, label: '자세히', font: 'sm', hidden: true, onClick: () => { const e = focusInst && entryOf(focusInst); if (e) ctx.scenes.push('coinDetail', { card: e.card, preview: spec && spec.mode === 'face' ? null : null }); } });
      btnB = ui.button({ x: 442, y: 310, w: 84, h: 30, label: '', font: 'md', hidden: true, onClick: onB });
      btnA = ui.button({ x: 532, y: 310, w: 84, h: 30, label: '', font: 'md', hidden: true, onClick: onA });
      if (pileTabs()) {
        const r = run();
        const cnt = (id) => cardsFor(id).length;
        const items = [{ id: 'all', label: `주머니 ${r ? r.pouch.cards.length : 0}` }];
        if (!params.piles || params.piles.draw) items.push({ id: 'draw', label: `뽑기 ${cnt('draw')}` });
        if (!params.piles || params.piles.discard) items.push({ id: 'discard', label: `버림 ${cnt('discard')}` });
        if (!params.piles || params.piles.exhaust || params.piles.vanish) items.push({ id: 'exhaust', label: `소멸 ${cnt('exhaust')}` });
        tabs = ui.tabs({ x: 24, y: 42, items, active: Math.max(0, items.findIndex((i) => i.id === tab)), onChange: (id) => { tab = id; recompute(); } });
      } else tabs = null;
      recompute();
      syncButtons();
    },
    update() {
      if (!ui) return;
      t++;
      ui.update();
      const e = mouse.touch ? null : cellAt(mouse.x, mouse.y);
      mouse.inst = e ? e.card.inst : null;
    },
    render(g) {
      if (!ui) return;
      dimScreen(g);
      drawPanel(g, 'ui_frame_act_mauve', 12, 6, 616, 346);
      const title = spec ? spec.title : tab === 'all' ? '코인 주머니' : { draw: '뽑을 더미', discard: '버린 더미', exhaust: '소멸 더미' }[tab];
      drawText(g, title, 28, 16, { font: 'lg', color: C.yellow_3, shadow: true });
      if (spec && spec.required && !spec.price) drawText(g, '하나를 골라야 넘어갈 수 있어요', 616, 20, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
      const sc = spec && spec.kind === 'remove' && spec.curseCost && selA && entryOf(selA) && entryOf(selA).view.rarity === 'curse' ? spec.curseCost : spec && spec.price;
      if (spec && spec.price) drawText(g, `비용 ${sc}`, 548, 20, { font: 'sm', color: C.yellow_3, align: 'right', shadow: true });
      if (!tabs) drawText(g, `${shown.length}/${entries.length}장`, 28, 46, { font: 'sm', color: C.mauve_2, shadow: true });
      else drawText(g, `${shown.length}/${entries.length}장${tab === 'draw' ? ' · 뽑는 순서는 알 수 없어요' : ''}`, 360, 46, { font: 'sm', color: C.mauve_2, shadow: true });
      drawPanel(g, 'ui_frame_dark', GRID.x - 4, GRID.y - 4, GRID.w + 8, (spec ? GRID_SPEC_H : GRID.h) + 8, { alpha: 0.62 });
      if (!shown.length) drawText(g, entries.length ? '조건에 맞는 코인이 없어요' : '비어 있어요', 320, 190, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      if (tab === 'all') drawDeckDirection(g, 28 + measureText(title, 'lg') + 14 > 156);
      infoPanel(g);
      previewPanel(g);
      ui.render(g);
      renderTip(g);
    },
    onInput(ev) {
      if (!ui) return;
      if (ev.type === 'pointermove' || ev.type === 'pointerdown') mouse = { ...mouse, x: ev.x, y: ev.y, touch: isTouchLike(ev.pointerType) };
      if (ev.type === 'longpress') { const e = cellAt(ev.x, ev.y); if (e) { focusInst = e.card.inst; if (isTouchLike(ev.pointerType)) ct.longpress(keyOfInst(e.card.inst)); syncButtons(); } return; }
      if (ev.type === 'pointerup' && !ev.afterLongPress && !ev.dragged) {
        const e = cellAt(ev.x, ev.y);
        if (e) focusInst = e.card.inst;
        if (e) syncButtons();
        if (isTouchLike(ev.pointerType)) { // FX41: 코인 칸 — 탭=기본 툴팁 고정(선택은 안 한다), 더블탭=선택
          const r = ct.tap(e ? keyOfInst(e.card.inst) : null, ev.x, ev.y, ev.pointerType);
          if (e && r !== 'select') { if (r === 'preview') tipCoachOnce(ctx, 'ui_double_tap'); ui.onInput({ ...ev, noActivate: true }); return; }
        }
      }
      if (ev.type === 'keydown' && ev.key === 'Escape' && !(spec && spec.required) && !ui.hasModal()) { finish(null); return; }
      ui.onInput(ev);
    },
    onResume() { recompute(); syncButtons(); },
    /** QA: 보이는 칸의 [{inst, x, y, cand}] (논리 좌표, 칸 중심). */
    debugCells() {
      const out = [];
      list.items.forEach((row, ri) => row.forEach((e, j) => {
        const y = list.y + ri * CELL_H - list.scroll + 30;
        if (y > list.y && y < list.y + list.h) out.push({ inst: e.card.inst, id: e.card.id, x: list.x + 6 + j * CELL_W + 28, y, cand: candidateAfter(e.card.inst) });
      }));
      return out;
    },
    exit() { ui = null; },
  };
}
