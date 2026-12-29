// 이벤트(SCR_event): 640×200 포스터 프레임(64×64 일러스트 ×3, 정수 배율) · 타이핑 텍스트 · 선택지 2~3(조건 불충족 회색+이유)
// · 확률 선택지는 코인 토스 연출(tosscinema 재사용) 뒤에 결과·효과 요약 · 이벤트 전투/특수 상점으로 이어짐.
import { isTouchLike } from '../tapgate.js';
import { idleSpinFrame } from '../coinrender.js';
import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { drawButtonChrome } from '../gfx/chrome.js';
import { startCoach } from '../tutorial/run_coach.js';
import { drawCoin, drawCoinShadow, drawCoinTip, drawMiniCoin } from '../gfx/coins.js';
import { coinTipFor } from '../coininfo.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { toneRuns } from '../gfx/facetone.js';
import { eventView } from '../../shared/events.js';
import { buildTossTimeline } from '../tosscinema.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { createPendingFlow } from '../runscreens/pending.js';
import { dimRect, drawSlotIcon } from '../runscreens/cards.js';
import { requireText, eventTossEvent, summarizeEvents, choicePreview } from '../runscreens/model.js';
import { mulberry32 } from '../gfx/dissolve.js';
import { drawKeywordText, keywordsFor, drawKeywordPanel, layoutKeywordText, COIN_REF_COLOR } from '../keywords/draw.js';
import { drawLinesTip } from '../battle/tips.js';
import { avoid as setAvoid } from '../tooltip.js';
import { relicTitle } from '../gfx/relicrarity.js';
import { resolveRefs, refCardRows } from '../runscreens/eventrefs.js';
import { chipRowLayout, phraseRect, addChipWidgets, drawInfoGlyph, CHIP_H } from './event_refchips.js';
import { choiceLayout } from './event_layout.js';
import { previewLines, layoutPreview } from './event_preview.js';

const BAND_Y = 34;
const TONE_DOWN = new Set(['event_zen_garden', 'event_glass_desert']);
const PORTRAIT_INSET = { event_lost_tourist: 'portrait_lost_tourist', event_coin_collector: 'portrait_coin_collector' };
const ART = { x: 224, y: BAND_Y + 4 };
const LEFT = { x: 6, y: BAND_Y + 2, w: 210, h: 196 };
const RIGHT = { x: 424, y: BAND_Y + 2, w: 210, h: 196 };
const CH_Y = 240;
const COIN_AT = { x: 529, y: BAND_Y + 168 };
const TONE = { good: C.lime_3, bad: C.orange_3, info: C.cyan_3 };

export function createEventScene(ctx) {
  let coach = null;
  let ui = null;
  let hud = null;
  let pending = null;
  let t = 0;
  let evDef = null;
  let view = null;
  let paras = [];
  let typed = 0;
  let totalChars = 0;
  let textFont = 'md';
  let phase = 'choose'; // choose | toss | result
  let cinema = null;
  let result = null; // { text, success, toss, effects[], nextScreen, face }
  let motes = [];
  let rnd = null;
  let chBtns = [];
  let contBtn = null;
  let acc = [];
  let hoverChoice = -1;
  let hoverPt = null;
  let pinnedChip = -1;
  let choiceRefs = []; // FX56: 선택지별 참조(resolveRefs)
  let refGeo = [];     // 선택지별 { phrases:[{ref,rect}], row:{chips,more}, expanded }
  let pinnedRef = null; // 클릭·탭으로 고정한 참조 카드 { key, ref, rect }

  const run = () => ctx.state.run;
  const speed = () => { const s = ctx.state.settings; return s && s.fastAnim ? (s.animSpeed || 1) : 1; };

  /** 본문·결과 문구·효과 요약의 키워드 패널(가리키거나 길게 누르면). HUD 툴팁을 다시 등록할 때마다 같이 건다. */
  const panelOf = (texts) => (g, anchor) => drawKeywordPanel(g, keywordsFor(texts()), anchor, null);
  function evTips(u) {
    u.tipRegion(LEFT, panelOf(() => paras), 'ev_text');
    u.tipRegion(RIGHT, panelOf(() => (phase === 'result' && result ? [result.text] : [])), 'ev_result');
    u.tipRegion({ x: 6, y: CH_Y, w: 460, h: 88 }, panelOf(() => (phase === 'result' && result && result.effects ? result.effects.map((e) => e.text) : [])), 'ev_effects');
    // FX30: 상점 종료창의 산 코인 아이콘도 코인 툴팁
    const bc = boughtCoin();
    if (bc) u.tipRegion({ x: RIGHT.x + (RIGHT.w >> 1) - 20, y: RIGHT.y + 146, w: 40, h: 40 }, (g, anchor) => drawCoinTip(g, ctx.content.coinView({ id: bc.id, up: { H: 0, T: 0 }, merged: false }), anchor, { prefer: ctx.touch ? 'above' : 'left' }), 'ev_bought', { coin: true });
    const bo = boughtOther(); // FX56: 상점 종료창에서 산 유물·소모품도 카드
    if (bo) u.tipRegion({ x: RIGHT.x + (RIGHT.w >> 1) - 20, y: RIGHT.y + 146, w: 40, h: 40 }, (g, anchor) => drawRefCard(g, { kind: bo.kind, id: bo.id }, anchor, 'left'), 'ev_bought', { noTapPin: true });
    // FX30: 획득·강화·합성·변환 코인 칩은 코인 툴팁(칩마다) — 위의 키워드 패널보다 우선
    for (const c of effectChips()) if (c.e.coin) u.tipRegion(c, (g, anchor) => drawChipTip(g, c, anchor), `ev_coin${c.i}`, { coin: true });
    else if (c.e.ref) u.tipRegion(c, (g, anchor, prefer) => drawRefCard(g, c.e.ref, anchor, prefer || 'right'), `ev_ref${c.i}`, { coin: c.e.ref.kind === 'coin', noTapPin: true });
    // FX56: 선택지의 참조 칩·라벨 구절·오른쪽 미리보기 칩 — 가리키면 카드(터치는 칩 탭으로 고정)
    if (phase === 'choose') {
      for (const gi of refGeo) {
        if (!gi) continue;
        const card = (ref) => (g, anchor, prefer) => drawRefCard(g, ref, anchor, prefer || 'right');
        const opt = (ref) => ({ coin: ref.kind === 'coin', noTapPin: true });
        for (const c of gi.row.chips) u.tipRegion({ x: c.x, y: gi.y, w: c.w, h: CHIP_H }, card(c.ref), `ev_chip_${gi.i}_${c.ref.key}`, opt(c.ref));
        if (!ctx.touch) for (const p of gi.phrases) u.tipRegion(p.rect, card(p.ref), `ev_ph_${gi.i}_${p.ref.key}`, opt(p.ref));
      }
      for (const it of previewRefItems()) u.tipRegion(it.rect, (g, anchor) => drawRefCard(g, it.ref, anchor, 'left', 'left'), `ev_pv_${it.block}_${it.n}`, { coin: it.ref.kind === 'coin', noTapPin: true });
    }
  }
  /** 참조 카드 한 장: 코인 = coinTooltipModel 기본 단계(FX30), 유물·소모품·범주 = 도감과 같은 이름·설명(범주는 정체를 말하지 않는 설명). */
  function drawRefCard(g, ref, anchor, prefer = 'right', touchPrefer = 'above') {
    const p = ctx.touch ? touchPrefer : prefer;
    if (ref.kind === 'coin') { drawCoinTip(g, ctx.content.coinView({ id: ref.id, up: ref.up || { H: 0, T: 0 }, merged: false }), anchor, { prefer: p }); return; }
    const rows = refCardRows(ref, ctx.content);
    const def = ref.kind === 'relic' ? ctx.content.getRelic(ref.id) : null;
    drawLinesTip(g, rows.map((r) => (r.role === 'title' ? { text: def ? relicTitle(def) : r.text, color: C.yellow_3, font: 'md' } : { text: r.text, color: C.white })), anchor, p);
  }
  /** 오른쪽 미리보기 패널에서 참조가 붙은 칩의 화면 사각형. */
  function previewRefItems() {
    if (phase !== 'choose' || !evDef) return [];
    const ox = RIGHT.x + 8;
    const oy = RIGHT.y + 26;
    const out = [];
    let n = 0;
    for (const it of previewLayout().items) if (it.ref) out.push({ block: it.block, n: n++, ref: it.ref, rect: { x: ox + it.x, y: oy + it.y - 1, w: measureText(it.text, 'sm'), h: 12 } });
    return out;
  }
  function drawChipTip(g, c, anchor) { const t = coinTipFor(ctx.content, run(), c.e.coin); drawCoinTip(g, t.view, anchor, { prefer: ctx.touch ? 'above' : 'right', diff: t.diff }); }
  /** 결과 칩 배치(그리기·툴팁·탭 판정이 같이 쓴다). 코인 칩은 앞에 미니 코인 한 칸(18px)이 더 든다. */
  function effectChips() {
    if (phase !== 'result' || !result || !result.done) return [];
    const fx = result.effects.length ? result.effects : [{ text: '변화 없음', tone: 'info' }];
    const out = [];
    let x = 16;
    let y = CH_Y + 24;
    fx.slice(0, 9).forEach((e, i) => {
      const w = e.text.length * 11 + 14 + (e.coin ? 18 : 0);
      if (x + w > 460) { x = 16; y += 18; }
      out.push({ e, i, x, y, w, h: 16 });
      x += w + 6;
    });
    return out;
  }
  const refreshHud = () => hud.refresh(evTips);
  const overRect = (r, p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

  function layoutText() {
    const ev = evDef;
    const widthOf = (f) => paras.reduce((h, p) => h + wrapText(p, LEFT.w - 20, f).length * (f === 'md' ? 13 : 11) + 5, 0);
    paras = ev.text.slice();
    textFont = widthOf('md') <= LEFT.h - 46 ? 'md' : 'sm';
    totalChars = paras.join('').length;
  }

  // 선택지 N개(최대 5)가 문구 줄 수·이유 줄과 무관하게 캔버스 안에 들어오게 배치한다(INT1 → FX27: event_layout.js 순수 함수)
  let chLayout = { top: CH_Y, rects: [] };
  const labelWidth = (c) => 590 - (c.chance && c.enabled ? 16 : 0) - (c.chance && ctx.state.settings.showProb ? 34 : 0);
  function layoutChoices(reasons) {
    const nLines = (c, i, w) => layoutKeywordText(`${i + 1}. ${c.label}`, w, 'md').lines.length;
    chLayout = choiceLayout(view.choices.map((c, i) => {
      const reason = !c.enabled && !!reasons[i];
      return { lines: nLines(c, i, labelWidth(c)), reason, linesInline: reason ? nLines(c, i, labelWidth(c) - measureText(reasons[i], 'sm') - 14) : 0, chips: !!(choiceRefs[i] && choiceRefs[i].length) };
    }), { top: CH_Y });
  }
  function choiceRect(i) {
    const r = chLayout.rects[i];
    return r ? { x: 6, y: r.y, w: 628, h: r.h } : { x: 6, y: CH_Y, w: 628, h: 29 };
  }

  function buildChoices() {
    const reasons = view.choices.map((c, i) => (c.enabled ? '' : requireText(evDef.choices[i].require, ctx.content, (v) => { try { return v === 'gold' ? run().gold : v === 'hp' ? run().hp : v === 'maxHp' ? run().maxHp : v === 'pouchSize' ? run().pouch.cards.length : v === 'relicCount' ? run().relics.length : null; } catch { return null; } })));
    layoutChoices(reasons);
    chBtns = view.choices.map((c, i) => {
      const reason = reasons[i];
      const r = choiceRect(i);
      return ui.add({
        x: r.x, y: r.y, w: r.w, h: r.h, idx: i, c, reason,
        activate: () => { if (!c.enabled) { ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast(reason || '지금은 고를 수 없어요', { tone: 'warn' }); return; } if (phase === 'choose' && typed >= totalChars - 1) pickChoice(i); else typed = totalChars; },
        render: (g, st) => renderChoice(g, i, st),
      });
    });
    buildRefs();
  }

  /** FX56: 선택지마다 라벨 속 참조 구절의 위치와 칩 줄을 정하고, 칩을 위젯으로 더한다(선택지 버튼들 뒤에 더해야 칩이 먼저 눌린다). */
  function buildRefs() {
    refGeo = [];
    view.choices.forEach((c, i) => {
      const refs = choiceRefs[i] || [];
      const lr = chLayout.rects[i];
      if (!refs.length || !lr || lr.chipY === null) { refGeo.push(null); return; }
      const r = choiceRect(i);
      const tx = r.x + 12 + (c.chance && c.enabled ? 16 : 0);
      const w = labelWidth(c) - (lr.inlineReason ? measureText(chBtns[i].reason, 'sm') + 14 : 0);
      const lines = layoutKeywordText(`${i + 1}. ${c.label}`, w, 'md').lines;
      const phrases = [];
      for (const ref of refs) { const rect = phraseRect(lines, ref.text, ref.nth, { tx, ty: lr.labelY, lh: 12, measure: (t) => measureText(t, 'md'), maxLines: lr.maxLines }); if (rect) phrases.push({ ref, rect }); }
      const expanded = !!expandedRefs[i];
      const row = chipRowLayout(refs, { x: tx + measureText(`${i + 1}. `, 'md'), maxX: r.x + r.w - 12, measure: (t) => measureText(t, 'sm'), expanded });
      const gi = { i, y: lr.chipY, row, phrases, btn: r };
      refGeo.push(gi);
      addChipWidgets({
        ui, row, y: lr.chipY, btn: r,
        onTap: (ref, rect) => { sfxTip(); pinnedRef = pinnedRef && pinnedRef.key === `${i}:${ref.key}` ? null : { key: `${i}:${ref.key}`, ref, rect }; },
        onMore: () => { expandedRefs[i] = !expandedRefs[i]; rebuildRefs(); },
        render: (g, c0, rect, st) => drawRefChip(g, c0, rect, st, pinnedRef && c0.ref && pinnedRef.key === `${i}:${c0.ref.key}`),
      });
    });
  }
  const expandedRefs = {};
  const sfxTip = () => { try { ctx.audio.playSfx('sfx_ui_click'); } catch { /* 소리 없음 */ } };
  function drawRefChip(g, c, rect, st, pinned) {
    const on = st.hover || pinned;
    drawPanel(g, 'ui_badge_pill', rect.x, rect.y, rect.w, rect.h, { slice: 4 });
    if (on) { g.fillStyle = C.yellow_3; g.fillRect(rect.x + 3, rect.y + rect.h - 1, rect.w - 6, 1); }
    if (c.more) { drawText(g, `외 ${c.more.n}`, rect.x + 5, rect.y + 3, { font: 'sm', color: on ? C.yellow_3 : C.mauve_2, shadow: true }); return; }
    const ref = c.ref;
    const col = ref.curse ? C.magenta_3 : ref.kindOf === 'relic' ? C.yellow_3 : ref.kindOf === 'item' ? C.cyan_3 : COIN_REF_COLOR;
    drawInfoGlyph(g, rect.x + 5, rect.y + 3, on ? C.yellow_3 : col);
    drawText(g, ref.name, rect.x + 17, rect.y + 3, { font: 'sm', color: on ? C.yellow_3 : col, shadow: true });
  }
  /** 「외 N」을 눌러 펼치거나 접으면 칩 줄을 다시 짠다(높이는 그대로 한 줄). */
  function rebuildRefs() {
    const all = ui.widgets();
    const keep = all.filter((w) => w.type !== 'refchip');
    all.splice(0, all.length, ...keep);
    buildRefs();
    refreshHud();
  }

  function renderChoice(g, i, st) {
    const w = chBtns[i];
    const c = w.c;
    const r = choiceRect(i);
    const bs = !c.enabled ? 'disabled' : st.pressed ? 'pressed' : st.hover || st.focus ? 'hover' : 'normal';
    const dy = st.pressed && c.enabled ? 1 : 0; // UIQ4: 선택지 버튼 = 중립 크롬(호버는 글자색만)
    drawButtonChrome(g, r.x, r.y + dy, r.w, r.h, { state: bs });
    const textColor = c.enabled ? (bs === 'hover' || bs === 'pressed' ? C.yellow_3 : C.white) : C.mauve_2;
    let tx = r.x + 12;
    if (c.chance && c.enabled) {
      drawIcon(g, 'icon_face_h', tx, r.y + dy + 8);
      tx += 16;
    }
    const lr = chLayout.rects[i];
    drawKeywordText(g, `${i + 1}. ${c.label}`, tx, lr.labelY + dy, { font: 'md', color: textColor, shadow: c.enabled, maxWidth: labelWidth(c) - (lr.inlineReason ? measureText(w.reason, 'sm') + 14 : 0), maxLines: lr.maxLines });
    const gi = refGeo[i];
    if (gi) for (const p of gi.phrases) { g.fillStyle = p.ref.curse ? C.magenta_3 : COIN_REF_COLOR; g.globalAlpha = c.enabled ? 0.9 : 0.5; g.fillRect(p.rect.x, p.rect.y + dy + 12, p.rect.w, 1); g.globalAlpha = 1; } // FX56: 참조 구절 밑줄(보라 = 코인·유물·소모품 카드가 있어요)
    if (lr.reasonY !== null) {
      if (lr.inlineReason) drawText(g, w.reason, r.x + r.w - 12, lr.reasonY + dy, { font: 'sm', align: 'right', color: C.orange_3 });
      else drawText(g, w.reason, r.x + 28, lr.reasonY + dy, { font: 'sm', color: C.orange_3 });
    }
    if (c.chance && ctx.state.settings.showProb) drawText(g, `${c.chance.p}%`, r.x + r.w - 12, lr.labelY + dy + 1, { font: 'sm', align: 'right', color: c.enabled ? C.yellow_3 : C.mauve_1, shadow: true });
    if (st.focus && c.enabled) { g.fillStyle = C.yellow_3; g.fillRect(r.x + 2, r.y + dy + r.h - 3, r.w - 4, 1); }
  }

  /** (x,y) 의 참조 대상: 칩 위젯 { widget:true } | 미리보기·결과 칩 { key, ref, rect }(결과의 코인 칩은 FX30/FX41 경로가 맡는다) | null. */
  function refTargetAt(x, y) {
    const w = ui.widgetAt(x, y);
    if (w && w.type === 'refchip') return { widget: true };
    const p = { x, y };
    for (const it of previewRefItems()) if (overRect({ x: it.rect.x - 2, y: it.rect.y - 1, w: it.rect.w + 4, h: it.rect.h + 2 }, p)) return { key: `pv:${it.block}:${it.n}`, ref: it.ref, rect: it.rect, side: 'left' };
    for (const c of effectChips()) if (!c.e.coin && c.e.ref && overRect(c, p)) return { key: `res:${c.i}`, ref: c.e.ref, rect: { x: c.x, y: c.y, w: c.w, h: c.h } };
    return null;
  }

  function pickChoice(i) {
    const res = runAct(ctx, { type: 'eventChoice', index: i });
    if (!res) return;
    pinnedRef = null;
    for (const w of ui.widgets()) if (w.type === 'refchip') w.hidden = true;
    for (const b of chBtns) b.hidden = true;
    const evr = res.events.find((e) => e.t === 'eventResult');
    acc = [...res.events];
    result = { text: evr ? evr.text : '', success: evr ? evr.success : null, toss: evr ? evr.toss : null, run: res.run, index: i };
    hud.hold(true);
    if (result.toss) startCinema(result.toss);
    else revealResult();
  }

  function startCinema(toss) {
    const tl = buildTossTimeline(eventTossEvent(toss), { from: COIN_AT, to: COIN_AT, speed: speed(), reduceFx: ctx.cycle.reduceFx });
    cinema = { tl, t: 0, toss, landed: false };
    phase = 'toss';
  }

  let spinVoice = null;   // sfx_coin_spin 은 루프음 — 핸들을 쥐고 있다가 반드시 끈다(안 끄면 "띠띠띠"가 계속 난다)
  let spinStopTick = 0;
  function stopSpin() { if (spinVoice) { try { if (spinVoice.stop) spinVoice.stop(); } catch { /* 이미 종료 */ } spinVoice = null; } }

  function playCue(c) {
    if (c.kind === 'sfx' && c.id === 'sfx_coin_spin') { stopSpin(); spinVoice = ctx.audio.playSfx(c.id); spinStopTick = c.tick + (c.duration || 20); }
    else if (c.kind === 'sfx') ctx.audio.playSfx(c.id, { semitones: c.semitones });
    else if (c.kind === 'fx' && c.id === 'fx_spark') ctx.fx.play('fx_spark', COIN_AT.x + (c.dx || 0), COIN_AT.y + 8, { scale: 2 });
    else if (c.kind === 'fx' && c.id === 'fx_ring') ctx.fx.play('fx_ring', COIN_AT.x, COIN_AT.y, { recolor: c.color, scale: 1, static: ctx.cycle.reduceFx });
  }

  function revealResult() {
    phase = 'result';
    hud.hold(false);
    refreshHud();
    typed = totalChars;
    if (!pending.check()) finalize();
  }

  function finalize() {
    const r = run();
    result.effects = summarizeEvents(acc, ctx.content, r.pouch);
    result.nextScreen = r.screen;
    result.done = true;
    refreshHud(); // FX30: 결과 칩이 정해졌으니 코인 칩 툴팁 영역을 등록
    contBtn.hidden = false;
    contBtn.label = r.screen === 'battle' ? '전투 시작' : r.screen === 'shop' ? '상점으로' : r.screen === 'over' ? '결과 보기' : '계속';
    // 상점으로 이어질 때 이유를 말해 준다(할인율 · 단일 구매)
    result.note = r.screen === 'shop' && r.shop ? [r.shop.discountPct > 0 ? `${r.shop.discountPct}% 할인` : '', r.shop.single ? '하나만 구입' : ''].filter(Boolean).join(' · ') : '';
    ctx.audio.playSfx(result.success === false ? 'sfx_ui_cancel' : 'sfx_gold');
    hud.snap();
  }

  function proceed() {
    const r = run();
    if (r.screen === 'event') {
      const res = runAct(ctx, { type: 'proceed' });
      if (res) routeRun(ctx, res.run);
    } else routeRun(ctx, r);
  }

  function drawBand(g) {
    const a = ctx.content.getAct(run().act);
    g.save();
    g.beginPath();
    g.rect(0, BAND_Y, 640, 200);
    g.clip();
    drawBackground(g, a.bg, ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, dim: 0.2, layers: ['far', 'mid'] });
    dimRect(g, 0, BAND_Y, 640, 200, 0.35);
    // 만화경 띠: 팔레트 사이클 색 가는 줄(가장자리)
    const cyc = [9, 24, 27, 17, 13, 20];
    const k = ctx.cycle.reduceFx ? 0 : Math.floor(t / 8);
    for (let x = 0; x < 640; x += 8) { g.fillStyle = PAL[cyc[((x >> 3) + k) % 6]]; g.globalAlpha = 0.5; g.fillRect(x, BAND_Y, 8, 1); g.fillRect(x, BAND_Y + 199, 8, 1); }
    g.globalAlpha = 1;
    for (const m of motes) { g.fillStyle = PAL[m.c]; g.globalAlpha = 0.7; g.fillRect(Math.round(m.x), Math.round(m.y), m.s, m.s); }
    g.globalAlpha = 1;
    // 포스터: 64×64 ×3 정수 배율
    drawPanel(g, 'ui_frame_dark', ART.x - 8, ART.y - 8, 208, 208);
    // 팔레트 이탈(베이지/노랑) 일러스트는 보라 틴트로 UI 톤에 맞춘다(DY-20)
    drawAsset(g, evDef.art, ART.x, ART.y, TONE_DOWN.has(evDef.art) ? { scale: 3, tint: C.violet_3, tintAlpha: 0.42 } : { scale: 3 });
    if (!ctx.cycle.reduceFx) {
      // 천천히 지나가는 광택(저대비)
      const gx = ((t * 2) % 520) - 160;
      g.globalAlpha = 0.1;
      g.fillStyle = C.white;
      for (let y = 0; y < 192; y += 2) { const x = ART.x + gx + 192 - y; if (x >= ART.x && x < ART.x + 190) g.fillRect(x, ART.y + y, 3, 2); }
      g.globalAlpha = 1;
    }
    // 본문 인물이 그림에 없는 이벤트는 초상화를 작은 인셋으로 곁들인다(DY-19)
    const inset = PORTRAIT_INSET[evDef.art];
    if (inset) { drawPanel(g, 'ui_frame_neon', ART.x + 120, ART.y + 120, 68, 68); drawAsset(g, inset, ART.x + 122, ART.y + 122, {}); }
    drawPanel(g, 'ui_poster_frame', ART.x - 4, ART.y - 4, 200, 200, { slice: 8 });
    g.restore();
  }

  function drawLeft(g) {
    drawPanel(g, 'ui_frame_dark', LEFT.x, LEFT.y, LEFT.w, LEFT.h, { alpha: 0.92 });
    drawText(g, evDef.name, LEFT.x + 10, LEFT.y + 8, { font: 'lg', color: C.yellow_3, shadow: true, maxWidth: LEFT.w - 20 });
    let left = Math.floor(typed);
    let y = LEFT.y + 30;
    const lh = textFont === 'md' ? 13 : 11;
    for (const p of paras) {
      const txt = p.length <= left ? p : p.slice(0, Math.max(0, left));
      const lines = wrapText(p, LEFT.w - 20, textFont);
      if (txt) drawKeywordText(g, txt, LEFT.x + 10, y, { font: textFont, color: C.white, shadow: true, lineHeight: lh, maxWidth: LEFT.w - 20 });
      y += lines.length * lh + 5;
      left -= p.length;
      if (left <= 0) break;
    }
  }

  let prevLay = null;
  function previewLayout() {
    if (prevLay && prevLay.key === view) return prevLay.lay;
    const blocks = evDef.choices.map((def) => ({ lines: previewLines(choicePreview(def, ctx.content), !!ctx.state.settings.showProb) }));
    const lay = layoutPreview(blocks, { width: RIGHT.w - 16, maxH: RIGHT.h - 34, lineH: 11, gap: 6, numW: 14, measure: (tx) => measureText(tx, 'sm') });
    prevLay = { key: view, lay };
    return lay;
  }

  function drawRight(g) {
    drawPanel(g, 'ui_frame_dark', RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h, { alpha: 0.92 });
    const cx = RIGHT.x + (RIGHT.w >> 1);
    if (phase === 'choose') {
      // UIQ7: 선택지별 결과 미리보기(호버·키보드 선택 줄 강조). 터치는 호버가 없으니 전부 한 번에 보여 준다.
      drawText(g, '어떻게 할까요?', cx, RIGHT.y + 6, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      const lay = previewLayout();
      const ox = RIGHT.x + 8;
      const oy = RIGHT.y + 26;
      if (hoverChoice >= 0 && lay.bars[hoverChoice]) { const b = lay.bars[hoverChoice]; g.fillStyle = C.yellow_3; g.fillRect(ox - 5, oy + b.y, 1, b.h); }
      for (const it of lay.items) {
        const dis = view.choices[it.block] && !view.choices[it.block].enabled;
        const color = it.num ? (hoverChoice === it.block ? C.yellow_3 : C.mauve_2) : dis ? C.mauve_1 : it.role === 'H' ? C.orange_3 : it.role === 'T' ? C.cyan_3 : it.sep || it.ellipsis ? C.mauve_1 : TONE[it.tone] || C.white;
        drawText(g, it.text, ox + it.x, oy + it.y, { font: 'sm', color, shadow: true });
        if (it.ref) { g.fillStyle = C.violet_3; g.globalAlpha = 0.7; g.fillRect(ox + it.x, oy + it.y + 10, measureText(it.text, 'sm'), 1); g.globalAlpha = 1; } // FX56: 가리키면 카드가 뜨는 칩
      }
      // S1(KID #66): 오른쪽 "용어 설명" 패널은 없앴다 — 낱말 설명은 가리킬 때 뜨는 툴팁(evTips)으로만
      return;
    }
    if (phase === 'toss' && cinema) {
      drawText(g, '코인 토스', cx, RIGHT.y + 8, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
      const f = cinema.tl.frames[Math.min(cinema.t, cinema.tl.length - 1)];
      const hgt = Math.max(0, COIN_AT.y - f.y);
      drawCoinShadow(g, COIN_AT.x, COIN_AT.y + 14, hgt);
      const v = ctx.content.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false });
      drawCoin(g, v, { x: f.x - 16 * f.scale, y: f.y - 16 * f.scale, frame: f.frame, scale: f.scale, clock: ctx.cycle.clock });
      if (cinema.t > cinema.tl.land + 8) {
        const face = cinema.toss.face === 'H';
        drawText(g, face ? '앞면!' : '뒷면…', cx, RIGHT.y + 30, { font: 'lg', align: 'center', color: face ? C.orange_3 : C.cyan_3, shadow: true });
      }
      return;
    }
    // 결과
    if (result) {
      if (result.toss) {
        const face = result.toss.face === 'H';
        drawText(g, face ? '앞면 — 성공' : '뒷면 — 실패', cx, RIGHT.y + 8, { font: 'md', align: 'center', color: face ? C.orange_3 : C.cyan_3, shadow: true });
      } else if (result.text) drawText(g, '결과', cx, RIGHT.y + 8, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
      // TXT1c: 결과문이 없는 선택지(거울 부스 면 강화 등)는 "…" 폴백 대신 아래 결과 칩만 보여 준다
      if (result.text) drawKeywordText(g, result.text, RIGHT.x + 10, RIGHT.y + 30, { font: 'md', color: C.white, shadow: true, lineHeight: 13, maxWidth: RIGHT.w - 20 });
    }
  }

  function drawEffects(g) {
    if (phase !== 'result' || !result || !result.done) return;
    drawPanel(g, 'ui_frame_act_mauve', 6, CH_Y, 460, 88, { alpha: 0.95 });
    drawText(g, '이번 일의 결과', 16, CH_Y + 6, { font: 'sm', color: C.mauve_2, shadow: true });
    for (const c of effectChips()) {
      const on = (c.e.coin || c.e.ref) && (pinnedChip === c.i || (pinnedRef && pinnedRef.key === `res:${c.i}`) || (hoverPt && hoverPt.x >= c.x && hoverPt.x < c.x + c.w && hoverPt.y >= c.y && hoverPt.y < c.y + c.h));
      drawPanel(g, 'ui_badge_pill', c.x, c.y, c.w, 16, { slice: 4 });
      if (on) { g.fillStyle = C.yellow_3; g.fillRect(c.x + 3, c.y + 15, c.w - 6, 1); }
      let tx = c.x + 7;
      if (c.e.coin) { const t = coinTipFor(ctx.content, run(), c.e.coin); drawMiniCoin(g, t.view, c.x + 2, c.y); tx += 18; }
      drawText(g, c.e.text, tx, c.y + 3, { font: 'sm', color: TONE[c.e.tone] || C.white, shadow: true });
    }
    // 강화된 면의 전 ▸ 후(바뀐 수치 강조) — 칩 아래에 늘 보인다(호버가 없는 터치에서도)
    const chips = effectChips();
    let dy = Math.max(...chips.map((c) => c.y)) + 20;
    for (const c of chips) {
      if (!c.e.coin || !c.e.coin.face || dy > CH_Y + 68) continue;
      const d = (coinTipFor(ctx.content, run(), c.e.coin).diff || {})[c.e.coin.face];
      if (!d) continue;
      const lab = `${c.e.coin.face === 'H' ? '앞' : '뒤'} `;
      drawText(g, lab, 16, dy, { font: 'sm', color: c.e.coin.face === 'H' ? C.orange_3 : C.cyan_3, shadow: true });
      let dx = 16 + measureText(lab, 'sm');
      drawText(g, `${d.from} ▸ `, dx, dy, { font: 'sm', color: C.mauve_2 });
      dx += measureText(`${d.from} ▸ `, 'sm');
      for (const pt of toneRuns(d.parts, C.lime_3, C.white)) { drawText(g, pt.text, dx, dy, { font: 'sm', color: pt.color, shadow: pt.changed }); dx += measureText(pt.text, 'sm'); }
      dy += 11;
    }
    const hasCoin = chips.some((c) => c.e.coin);
    if (hasCoin || chips.some((c) => c.e.ref)) {
      const noun = chips.some((c) => c.e.ref) ? '항목' : '코인 항목';
      drawText(g, hasCoin ? (ctx.touch ? `${noun}을 누르면 정보, 길게 누르면 자세히` : `${noun}에 마우스를 올리면 정보, Shift 를 더하면 자세히`) : (ctx.touch ? '항목을 누르면 정보가 떠요' : '항목에 마우스를 올리면 정보가 떠요'), 16, CH_Y + 76, { font: 'sm', color: C.mauve_2, shadow: true });
    }
    if (result.note) drawText(g, result.note, 556, CH_Y + 72, { font: 'sm', align: 'center', color: C.yellow_3, shadow: true });
  }

  /** 상점 종료창: 산 물건의 아이콘을 결과 문구 아래에 보여 준다. */
  const boughtOther = () => { const r = run(); const b = r && r.event && r.event.shopEnd && (r.event.fx || []).find((e) => e.t === 'purchased' && (e.kind === 'relic' || e.kind === 'item')); return b || null; };
  const boughtCoin = () => { const r = run(); const b = r && r.event && r.event.shopEnd && (r.event.fx || []).find((e) => e.t === 'purchased' && e.kind === 'coin'); return b || null; };
  function drawBought(g) {
    const b = (run().event && run().event.shopEnd && run().event.fx || []).find((e) => e.t === 'purchased' && (e.kind === 'coin' || e.kind === 'relic' || e.kind === 'item'));
    if (!b) return;
    const cx = RIGHT.x + (RIGHT.w >> 1);
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 20));
    try {
      if (b.kind === 'coin') drawCoin(g, ctx.content.coinView({ id: b.id, up: { H: 0, T: 0 }, merged: false }), { x: cx - 16, y: RIGHT.y + 150 + bob, frame: ctx.cycle.reduceFx ? 0 : idleSpinFrame(t, 5), scale: 1, clock: ctx.cycle.clock });
      else drawSlotIcon(g, b.kind, (b.kind === 'relic' ? ctx.content.getRelic(b.id) : ctx.content.getItem(b.id)).art, cx - 16, RIGHT.y + 154 + bob, b.kind === 'relic' ? { def: ctx.content.getRelic(b.id), aura: true } : {});
    } catch { /* 모르는 id */ }
  }

  return {
    enter() {
      t = 0;
      phase = 'choose';
      cinema = null;
      result = null;
      acc = [];
      hoverChoice = -1;
      if (!guardScreen(ctx, 'event')) return;
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      pending = createPendingFlow(ctx, { ui, refresh: refreshHud, onStep: (res) => { acc.push(...res.events); }, onSettled: () => { finalize(); } });
      evDef = ctx.content.getEvent(run().event.id);
      if (ctx.assets.status(evDef.art) !== 'loaded') ctx.assets.load((a) => a.id === evDef.art, { priority: 9 }); // 초상이 아직 안 왔으면 먼저 받는다(오면 get() 이 자동으로 실물)
      view = eventView(ctx.content, run(), run().event.id);
      layoutText();
      choiceRefs = evDef.choices.map((def) => resolveRefs(def, ctx.content));
      pinnedRef = null;
      for (const k of Object.keys(expandedRefs)) delete expandedRefs[k];
      typed = 0;
      rnd = mulberry32(run().stats.floors + 11);
      motes = Array.from({ length: 22 }, () => ({ x: rnd() * 640, y: BAND_Y + rnd() * 200, v: 0.1 + rnd() * 0.3, c: [13, 9, 20, 17, 27][Math.floor(rnd() * 5)], s: rnd() < 0.2 ? 2 : 1 }));
      contBtn = ui.button({ x: 478, y: CH_Y + 28, w: 156, h: 40, label: '계속', variant: 'primary', hidden: true, hotkey: 'Enter', onClick: proceed });
      buildChoices();
      refreshHud();
      const ev = run().event;
      if (ev.chosen !== null) {
        // 이어하기: 이미 고른 상태 → 결과 화면으로
        result = { text: ev.result || '', success: ev.success, toss: null, run: run(), index: ev.chosen };
        acc = [...(ev.fx || [])]; // 이어하기: 저장된 효과 로그로 결과 칩 복원
        for (const b of chBtns) b.hidden = true;
        for (const w of ui.widgets()) if (w.type === 'refchip') w.hidden = true;
        phase = 'result';
        typed = totalChars;
        if (!pending.check()) finalize();
      }
      ctx.audio.playBgm('bgm_hub', { loop: true });
      coach = startCoach(ctx, 'event', {
        story: { x: LEFT.x, y: LEFT.y, w: RIGHT.x - LEFT.x, h: LEFT.h },
        choices: () => (chBtns.length ? { x: Math.min(...chBtns.map((b) => b.x)) - 2, y: Math.min(...chBtns.map((b) => b.y)) - 2, w: Math.max(...chBtns.map((b) => b.x + b.w)) - Math.min(...chBtns.map((b) => b.x)) + 4, h: Math.max(...chBtns.map((b) => b.y + b.h)) - Math.min(...chBtns.map((b) => b.y)) + 4 } : null),
        result: { x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.h },
        avoid: { x: LEFT.x, y: LEFT.y, w: LEFT.w, h: LEFT.h }, // 해설 카드가 이벤트 본문을 덮지 않게(DY-09)
      }, { gate: () => phase === 'choose' && !pending.active && typed >= totalChars - 1 && !ui.hasModal(), when: () => chBtns.some((b) => !b.c.enabled) });
    },
    onResume(res) { if (pending) { hud.snap(); pending.onResume(res); } },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      hud.update();
      ui.update();
      pending.update();
      if (typed < totalChars) { typed += 1.6; if (t % 3 === 0 && !ctx.cycle.reduceFx) ctx.audio.playSfx('sfx_text_tick'); }
      for (const m of motes) { m.y -= m.v; m.x += Math.sin((t + m.c * 9) / 40) * 0.2; if (m.y < BAND_Y) { m.y = BAND_Y + 200; m.x = rnd() * 640; } }
      if (phase === 'choose') {
        const w = ui.hovered();
        hoverChoice = w && w.idx !== undefined ? w.idx : -1;
      }
      if (cinema) {
        for (const c of cinema.tl.cues) if (c.tick === cinema.t) playCue(c);
        if (spinVoice && cinema.t >= spinStopTick) stopSpin();
        cinema.t++;
        if (cinema.t >= cinema.tl.land + 28) { cinema = null; stopSpin(); revealResult(); }
      }
    },
    render(g) {
      if (!ui) return;
      g.fillStyle = PAL[1];
      g.fillRect(0, 0, 640, 360);
      drawBand(g);
      drawLeft(g);
      drawRight(g);
      drawBought(g);
      drawEffects(g);
      hud.render(g);
      if (phase === 'choose') setAvoid([...chLayout.rects.map((_, i) => choiceRect(i)), RIGHT], 'ev_choices'); // FX56: 참조 카드가 선택지 버튼·결과 미리보기 줄을 덮지 않게
      ui.render(g);
      hud.renderTray(g);
      if (phase === 'choose' && typed < totalChars) drawText(g, `${ctx.touch ? '탭' : '클릭'}하면 빨리 읽어요`, 320, chLayout.top - 12, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      const pin = pinnedChip >= 0 ? effectChips().find((c) => c.i === pinnedChip) : null;
      if (pin) drawChipTip(g, pin, pin);
      if (pinnedRef && !ui.pinnedTip() && !(hoverPt && overRect(pinnedRef.rect, hoverPt))) drawRefCard(g, pinnedRef.ref, pinnedRef.rect, pinnedRef.side || 'right', pinnedRef.side || 'above');
      pending.render(g);
      if (coach) coach.render(g);
    },
    onInput(ev) {
      if (!ui) return;
      if (coach && coach.onInput(ev)) return;
      if (pending.active) { pending.onInput(ev); return; }
      if (phase === 'toss' && cinema && (ev.type === 'pointerup' || (ev.type === 'keydown' && (ev.key === 'Enter' || ev.key === ' '))) && cinema.t > 12) { cinema.t = Math.max(cinema.t, cinema.tl.land + 26); return; }
      if (hud.onPointer(ev)) return;
      if (phase === 'choose' && ev.type === 'keydown' && /^[1-5]$/.test(ev.key)) { const w = chBtns[Number(ev.key) - 1]; if (w) w.activate(); return; }
      if (phase === 'choose' && typed < totalChars && ev.type === 'pointerup' && ev.y < chLayout.top) { typed = totalChars; return; }
      // FX56: 칩 위젯이 아닌 참조 대상(오른쪽 미리보기 칩·결과 칩)의 탭/클릭 = 카드 고정·해제, 다른 곳을 누르면 해제
      if (ev.type === 'pointerdown' && pinnedRef && !refTargetAt(ev.x, ev.y)) pinnedRef = null;
      if (ev.type === 'pointerup' && !ev.afterLongPress && !ev.dragged) {
        const t = refTargetAt(ev.x, ev.y);
        if (t && !t.widget) pinnedRef = pinnedRef && pinnedRef.key === t.key ? null : t;
      }
      if (ev.type === 'pointermove' || ev.type === 'pointerdown') hoverPt = ev.pointerType === 'touch' ? null : { x: ev.x, y: ev.y };
      if (ev.type === 'pointerup' && !ev.afterLongPress && !ev.dragged && !isTouchLike(ev.pointerType)) { // 클릭 = 코인 칩 정보 고정 표시, 다시 누르면 닫힘(터치는 위젯의 탭 고정·길게 누르기가 맡는다 — FX41)
        const hit = effectChips().find((c) => c.e.coin && ev.x >= c.x && ev.x < c.x + c.w && ev.y >= c.y && ev.y < c.y + c.h);
        pinnedChip = hit ? (pinnedChip === hit.i ? -1 : hit.i) : -1;
      }
      ui.onInput(ev);
    },
    exit() { stopSpin(); ui = null; coach = null; },
  };
}
