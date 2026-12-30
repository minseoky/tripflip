// 카드 선택기(보상 코인 3택1·유물 3택1·소모품 교체·이벤트 코인/유물 선택 공용).
// entries: { kind:'coin', id, card? } | { kind:'relic', id } | { kind:'item', id, tag? }. layout 'cols'(코인 카드 열) | 'rows'(목록 행).
// 마우스: 호버=강조·기본 툴팁(Shift=상세), 클릭=선택. 터치(펜 포함): 코인 카드는 한 번 탭=기본 툴팁 고정, 더블탭=선택, 길게 누르기=상세(FX41); 유물·소모품 행은 첫 탭=강조, 다시 탭=선택. 키보드: 방향키·Enter·숫자.
// 선택 연출: 고른 코인/아이콘이 목표 지점(주머니 버튼·유물 칸)으로 곡선을 그리며 빨려 들어가고 나머지는 사라진다.
import { spinOpts } from '../coinrender.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawButtonChrome, buttonLabelColor } from '../gfx/chrome.js';
import { drawCoin, drawCoinTip } from '../gfx/coins.js';
import { tipFonts, tipLh, tipW } from '../gfx/tipfont.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { inRect } from '../gfx/widgets.js';
import { drawInflowChip, drawCoinCard, drawFaceLines, faceLinesHeight, rarityColor, rarityLabel, CARD_W, CARD_H } from './cards.js';
import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';
import { placePanel, noteTipRect } from '../tooltip.js';
import { drawRelicChips, drawRelicAura } from '../gfx/relicrarity.js';
import { splitRelicText } from './model.js';
import { pickRowLayout } from './relic_fit.js';
import { itemRowLayout } from './item_row.js';
import { layoutKeywordText, drawKeywordLayout, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { coinColumns, coinDescLayout } from './reward_layout.js';
import { coinSubline } from '../gfx/coinfaces.js';
import { curseChipOf, drawCurseChip, chipWidth } from '../gfx/cursechip.js';
import { drawStratRow } from '../gfx/stratchip.js';
import { stratChips } from '../strat.js';
import { createCardTap, isTouchLike } from '../tapgate.js';
import { tipCoachOnce } from '../tipcoach.js';
import { flyTicks, flyPose } from './flytray.js';

const FLY_TICKS = 26;

export function createPicker(ctx, ui, rect0, { layout = 'cols', rowH = 64, onFly = null, overlay = false, deferTip = false, deferFly = false } = {}) {
  const rect = { ...rect0 };
  let entries = [];
  let views = [];
  let opts = {};
  let tick = 0;
  let hover = -1;
  let sel = -1;
  let down = -1;
  let anim = null;
  let enterT = 0;
  let touchMode = false;
  const ct = createCardTap(); // FX41: 코인 카드 터치 규칙
  let skipHover = false;
  let skipDown = false;
  let skipBtn = null;
  const state = { active: false };

  const content = ctx.content;

  function cellRects() {
    const n = entries.length;
    if (!n) return [];
    if (layout === 'rows') {
      return entries.map((_, i) => ({ x: rect.x, y: rect.y + i * (rowH + 6), w: rect.w, h: rowH }));
    }
    return coinColumns(rect, n);
  }

  function build() {
    views = entries.map((e) => {
      if (e.kind === 'coin') return { view: content.coinView(e.card || { id: e.id, up: { H: 0, T: 0 }, merged: false }) };
      if (e.kind === 'relic') { const r = content.getRelic(e.id); return { rel: r, ...splitRelicText(r.text) }; }
      const it = content.getItem(e.id);
      return { item: it };
    });
  }

  /** VER2: 같은 항목으로 다시 열리면(보상 화면 refresh 가 유물 수령 때 두 번 불린다) 등장 연출·호버·진행 중 연출을 되감지 않는다. */
  const keyOf = (es) => { try { return JSON.stringify(es); } catch { return null; } };
  let openKey = null;

  function open(o) {
    const key = keyOf(o.entries);
    const same = state.active && key !== null && key === openKey;
    openKey = key;
    opts = o;
    entries = o.entries;
    build();
    if (same) {
      if (skipBtn) { skipBtn.hidden = !o.skippable; skipBtn.label = o.skipLabel || '건너뛰기'; }
      return;
    }
    state.active = true;
    ct.clear();
    anim = null;
    hover = -1;
    sel = -1;
    enterT = 0;
    if (skipBtn) { skipBtn.hidden = !o.skippable; skipBtn.label = o.skipLabel || '건너뛰기'; skipBtn.disabled = false; }
    skipHover = false;
  }

  function close() {
    state.active = false;
    openKey = null;
    ct.clear();
    entries = [];
    views = [];
    if (skipBtn) skipBtn.hidden = true;
  }

  /** 선택기 안쪽에서 직접 그리고 처리하는 건너뛰기 버튼(오버레이가 아래 위젯 입력을 가로채도록 ui 에 넣지 않는다). */
  function addSkipButton(x, y, w = 150, h = 28) {
    skipBtn = { x, y, w, h, label: '건너뛰기', hidden: true, disabled: false };
    return skipBtn;
  }

  function doSkip() {
    if (anim || !state.active || !skipBtn || skipBtn.hidden || skipBtn.disabled) return;
    ctx.audio.playSfx('sfx_ui_click');
    if (opts.onSkip) opts.onSkip();
  }

  function pick(i) {
    if (anim || !state.active) return;
    if (opts.disabled && opts.disabled(entries[i], i)) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    const e = entries[i];
    const cells = cellRects();
    const c = cells[i];
    // FX55: opts.commit(i, e) — 상태를 먼저 확정(true)하고 날아가는 연출은 그 뒤. false 면 연출 없이 중단(호출 쪽이 따로 처리).
    const committed = opts.commit ? opts.commit(i, e) : undefined;
    if (committed === false) return;
    const to = opts.target ? opts.target(e, i) : { x: 320, y: 16 };
    const from = e.kind === 'coin' && layout === 'cols'
      ? { x: c.cardX + ((CARD_W * c.scale) >> 1), y: c.cardY + 40 * (c.scale || 1) }
      : { x: c.x + 24, y: c.y + (c.h >> 1) };
    ctx.audio.playSfx(e.kind === 'relic' ? 'sfx_relic_get' : 'sfx_coin_pick');
    anim = { i, t: 0, from, to, committed: committed === true, card: committed === true && layout === 'rows' && e.kind === 'relic' };
    if (skipBtn) skipBtn.disabled = true;
  }

  function finishAnim() {
    const a = anim;
    anim = null;
    ctx.audio.playSfx(entries[a.i].kind === 'relic' ? 'sfx_relic_get' : 'sfx_gold');
    ctx.fx.play('fx_ring', a.to.x, a.to.y, { scale: 1, ticksPer: 2 });
    ctx.fx.burst('star', a.to.x, a.to.y, { count: 6 });
    if (onFly) onFly(entries[a.i], a.i);
    if (a.committed) { if (opts.onDone) opts.onDone(a.i, entries[a.i]); return; }
    if (opts.onPick) opts.onPick(a.i, entries[a.i]);
  }

  function update() {
    tick++;
    if (!state.active) return;
    enterT++;
    if (anim) {
      anim.t++;
      if (anim.t % 2 === 0 && anim.t > 8 && !ctx.cycle.reduceFx) {
        const u = (anim.t - 8) / (FLY_TICKS - 8);
        ctx.fx.burst('spark', anim.from.x + (anim.to.x - anim.from.x) * u, anim.from.y + (anim.to.y - anim.from.y) * u, { count: 1 });
      }
      if (anim.t >= (anim.card ? flyTicks(ctx.cycle.reduceFx) : FLY_TICKS)) finishAnim();
    }
  }

  function indexAt(x, y) {
    const cells = cellRects();
    for (let i = cells.length - 1; i >= 0; i--) if (inRect(cells[i], x, y)) return i;
    return -1;
  }

  function onInput(ev) {
    if (!state.active) return false;
    if (anim) return !anim.committed; // FX55: 상태가 이미 확정된 연출 중에는 「계속」 같은 다른 입력을 막지 않는다
    const onSkipBtn = skipBtn && !skipBtn.hidden && !skipBtn.disabled && ev.x !== undefined && inRect({ x: skipBtn.x, y: skipBtn.y - 6, w: skipBtn.w, h: Math.max(40, skipBtn.h + 12) }, ev.x, ev.y);
    if (ev.type === 'pointermove') {
      skipHover = !!onSkipBtn;
      touchMode = isTouchLike(ev.pointerType);
      const i = indexAt(ev.x, ev.y);
      if (i !== hover && i >= 0 && !touchMode) ctx.audio.playSfx('sfx_ui_hover');
      hover = touchMode ? -1 : i;
      return i >= 0;
    }
    if (ev.type === 'pointerdown' && ev.button === 0) {
      touchMode = isTouchLike(ev.pointerType);
      down = indexAt(ev.x, ev.y);
      skipDown = !!onSkipBtn;
      return down >= 0 || skipDown;
    }
    if (ev.type === 'pointerup') {
      if (skipDown) { skipDown = false; if (onSkipBtn) doSkip(); return true; }
      const i = indexAt(ev.x, ev.y);
      const was = down;
      down = -1;
      if (i < 0 || i !== was || ev.afterLongPress || ev.dragged) { if (i < 0 && isTouchLike(ev.pointerType)) ct.tap(null, ev.x, ev.y, ev.pointerType); return i >= 0; }
      if (isTouchLike(ev.pointerType) && entries[i] && entries[i].kind === 'coin') { // FX41: 코인 카드 — 탭=기본 툴팁 고정, 더블탭=선택
        const r = ct.tap(`c${i}`, ev.x, ev.y, ev.pointerType);
        if (r !== 'select') { ctx.audio.playSfx('sfx_ui_click'); if (r === 'preview') tipCoachOnce(ctx, 'ui_double_tap'); return true; }
      } else if (isTouchLike(ev.pointerType) && sel !== i) { sel = i; ctx.audio.playSfx('sfx_ui_click'); return true; }
      pick(i);
      return true;
    }
    if (ev.type === 'longpress') {
      const i = indexAt(ev.x, ev.y);
      if (i >= 0 && isTouchLike(ev.pointerType) && entries[i] && entries[i].kind === 'coin') { ct.longpress(`c${i}`); ctx.audio.playSfx('sfx_ui_click'); return true; }
      if (i >= 0) { sel = i; return true; }
      return false;
    }
    if (ev.type === 'keydown') {
      const n = entries.length;
      if (!n) return false;
      const k = ev.key;
      const cur = hover >= 0 ? hover : sel >= 0 ? sel : -1;
      const step = layout === 'rows' ? (k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0) : (k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0);
      if (step) { sel = cur < 0 ? (step > 0 ? 0 : n - 1) : (cur + step + n) % n; hover = sel; ctx.audio.playSfx('sfx_ui_hover'); return true; }
      if ((k === 'Enter' || k === ' ') && cur >= 0) { pick(cur); return true; }
      if (/^[1-9]$/.test(k) && Number(k) <= n) { pick(Number(k) - 1); return true; }
      if ((k === 's' || k === 'Escape') && skipBtn && !skipBtn.hidden) { doSkip(); return true; }
    }
    return false;
  }

  function renderCoinCol(g, i, c, a) {
    const e = entries[i];
    const v = views[i].view;
    const hot = i === hover || i === sel;
    const spin = hot ? spinOpts(tick, ctx.cycle.reduceFx) : { frame: 0, xfade: 0 }; // 호버·터치 선택 모두 회전(옆면 프레임은 건너뜀 → 깜빡임 없음)
    const appear = Math.min(1, Math.max(0, (enterT - i * 4) / 10));
    const dy = Math.round((1 - appear) * 14);
    const alpha = a * appear;
    const dis = opts.disabled ? opts.disabled(e, i) : false;
    drawCoinCard(g, v, c.cardX, c.cardY + dy, { scale: c.scale, frame: spin.frame, xfade: spin.xfade, hover: hot, selected: false, disabled: dis, alpha, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
    if (alpha < 0.3) return;
    g.globalAlpha = alpha;
    let ty = c.cardY + dy + CARD_H * c.scale + 6;
    if (c.scale === 1) {
      drawCoinName(g, v, c.x + (c.w >> 1), ty, { font: 'sm', align: 'center', color: rarityColor(v.rarity), maxWidth: c.w });
      ty += 12;
    }
    const hasChips = stratChips(v).length > 0;
    if (hasChips) { // D4: 전략 태그 칩 · 직업 표지 · 내 덱 방향 마커 — 카드 바로 아래 한 줄
      drawStratRow(g, v, c.x + (c.w >> 1), ty - 2, { maxW: c.w - 4, mark: !!e.mark, tick, reduceFx: ctx.cycle.reduceFx, alpha });
      ty += 12;
    }
    drawText(g, coinSubline(v, { rarity: e.bundle ? `${rarityLabel(v.rarity)} · 면 강화 ${e.bundle.upgrades}회` : rarityLabel(v.rarity) }), c.x + (c.w >> 1), ty, { font: 'sm', align: 'center', color: e.bundle ? C.orange_3 : C.mauve_2, shadow: true });
    const chip = curseChipOf(v);
    if (chip) { // 저주 코인: 타이밍 칩을 카드 위 가장자리에 걸쳐 그린다(색+아이콘 모양으로 구분)
      const cw = chipWidth(measureText, chip);
      drawCurseChip(g, chip, c.x + ((c.w - cw) >> 1), c.cardY + dy - 6, { drawText, measure: measureText, pulse: hot && !ctx.cycle.reduceFx && tick % 20 < 6 ? 1 : 0 });
    }
    // 면 효과 줄: 열 폭 안에서 줄바꿈하고 영역 아래(rect 바닥)를 넘으면 줄 수를 줄인다(전체 문구는 툴팁).
    const L = coinDescLayout(v, c, { bottom: rect.y + rect.h, extraTop: hasChips ? 12 : 0 });
    for (const r of L.rows) {
      drawIcon(g, `icon_face_${r.face.toLowerCase()}`, r.x, r.y - 1 + dy);
      drawKeywordLayout(g, { lines: r.lines, segs: r.segs, n: r.segs.some((sg) => sg.some((x) => x[1])) ? 1 : 0 }, r.textX, r.y + dy, { font: 'sm', color: r.up ? C.lime_3 : C.white, shadow: true, tone: true }); // FX33: 조건 문구 구간 색
    }
    g.globalAlpha = 1;
  }

  /** 줄 수를 n 으로 자른 키워드 레이아웃(영역 높이에 맞춤; 전체 설명은 키워드 패널). */
  const clipKw = (kl, n) => ({ ...kl, lines: kl.lines.slice(0, n), segs: kl.segs.slice(0, n) });

  function renderRow(g, i, c, a) {
    const e = entries[i];
    const hot = i === hover || i === sel;
    const appear = Math.min(1, Math.max(0, (enterT - i * 4) / 10));
    const alpha = a * appear;
    const dx = Math.round((1 - appear) * 16);
    g.globalAlpha = alpha;
    const dis = opts.disabled ? opts.disabled(e, i) : false;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_act_mauve', c.x + dx, c.y, c.w, c.h, { alpha });
    const v = views[i];
    const art = e.kind === 'relic' ? v.rel.art : v.item.art;
    const name = e.kind === 'relic' ? v.rel.name : v.item.name;
    const bob = hot && !ctx.cycle.reduceFx ? Math.round(Math.sin(tick / 8) * 2) : 0;
    if (e.kind === 'relic' && !dis) drawRelicAura(g, v.rel, c.x + dx + 34, c.y + (c.h >> 1) + bob, Math.min(48, c.h - 8), { reduceFx: ctx.cycle.reduceFx, hover: hot, alpha, particles: false, clip: { x: -30, y: -(c.h >> 1) + 1, w: 60, h: c.h - 2 } });
    const compact = c.h < 52; // 한 화면에 5줄 이상일 때: 아이콘 1배·설명은 한 줄만
    if (compact) drawIcon(g, art, c.x + dx + 8, c.y + ((c.h - 24) >> 1) + bob, { scale: 1, recolor: dis ? 'mauve' : undefined });
    else drawIcon(g, art, c.x + dx + 10, c.y + ((c.h - 48) >> 1) + bob, { scale: 2, recolor: dis ? 'mauve' : undefined });
    if (e.kind === 'relic') {
      // FX38: relic_fit 이 잰 좌표 — 이름·칩 줄 아래에서 태그·본문·대가가 시작해 서로 겹치지 않고, 행에 안 들어가는 줄은 호버 패널로 접는다.
      const L = pickRowLayout(v.rel, c.w, c.h, { tag: !!(e.tag) });
      v.fit = L;
      const ox = c.x + dx;
      drawText(g, L.head.nameLines.join('\n'), ox + L.name.x, c.y + L.name.y + 1, { font: 'md', color: dis ? C.mauve_1 : C.yellow_3, shadow: true, lineHeight: 12 });
      const cx = ox + L.chips.x;
      const cy = c.y + L.chips.y;
      const cw = drawRelicChips(g, cx, cy, v.rel);
      drawInflowChip(g, cx + cw + 3, cy, v.rel);
      if (L.tag) drawText(g, e.tag, ox + L.tag.x, c.y + L.tag.y, { font: 'sm', color: e.release ? C.cyan_3 : C.orange_3, shadow: true, maxWidth: L.tw });
      if (L.body.n) drawKeywordLayout(g, clipKw(L.gainL, L.body.n), ox + L.body.x, c.y + L.body.y, { font: 'sm', color: C.white, shadow: true });
      if (L.cost) drawKeywordLayout(g, clipKw(L.costL, L.cost.n), ox + L.cost.x, c.y + L.cost.y, { font: 'sm', color: C.orange_3, shadow: true });
      if (L.truncated) drawText(g, '…', ox + c.w - 12, c.y + c.h - 11, { font: 'sm', color: C.mauve_2, shadow: true });
    } else {
      // FX62: item_row 가 잰 좌표 — 태그는 오른쪽 위 칩, 이름은 칩 왼쪽 폭 안(2줄까지), 설명은 이름 아래.
      const L = itemRowLayout(v.item, c.w, c.h, { tag: e.tag || '' });
      const ox = c.x + dx;
      drawText(g, L.name.lines.join('\n'), ox + L.name.x, c.y + L.name.y + 1, { font: 'md', color: C.cyan_3, shadow: true, lineHeight: 12 });
      if (L.tag) {
        g.fillStyle = PAL[0]; g.globalAlpha = alpha * 0.7; g.fillRect(ox + L.tag.x, c.y + L.tag.y, L.tag.w, L.tag.h); g.globalAlpha = alpha;
        drawText(g, e.tag, ox + L.tag.x + 3, c.y + L.tag.y + 1, { font: 'sm', color: C.lime_3, shadow: true });
      }
      if (L.body.n) drawKeywordLayout(g, clipKw(L.body.kl, L.body.n), ox + L.body.x, c.y + L.body.y, { font: 'sm', color: C.white, shadow: true });
    }
    g.globalAlpha = 1;
  }

  /** 선택한 카드가 목표로 날아가는 장면. deferFly 면 씬이 HUD 위에 따로 부른다. */
  function renderFly(g) {
    if (!anim) return;
    const cells = cellRects();
    const e = entries[anim.i];
    const c = cells[anim.i];
    if (anim.card) { // FX55: 유물 카드 통째로 작아지며 유물 줄로
      const pose = flyPose({ from: c, to: anim.to, t: anim.t, reduceFx: ctx.cycle.reduceFx });
      g.save();
      g.translate(Math.round(pose.x), Math.round(pose.y));
      g.scale(pose.scale, pose.scale);
      g.translate(-(c.x + (c.w >> 1)), -(c.y + (c.h >> 1)));
      renderRow(g, anim.i, c, pose.alpha);
      g.restore();
      return;
    }
    const u = Math.min(1, Math.max(0, (anim.t - 8) / (FLY_TICKS - 8)));
    if (anim.t < 8) {
      const lift = Math.round(Math.sin((anim.t / 8) * Math.PI) * 6);
      if (e.kind === 'coin' && layout === 'cols') drawCoinCard(g, views[anim.i].view, c.cardX, c.cardY - lift, { scale: c.scale, selected: true, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles, frame: Math.floor(anim.t / 2) % 12 });
      else renderRow(g, anim.i, c, 1);
    } else {
      const ex = u * u;
      const x = Math.round(anim.from.x + (anim.to.x - anim.from.x) * ex);
      const y = Math.round(anim.from.y + (anim.to.y - anim.from.y) * ex - Math.sin(u * Math.PI) * 40);
      if (e.kind === 'coin') drawCoin(g, views[anim.i].view, { x: x - 16, y: y - 16, frame: Math.floor(anim.t / 2) % 12, scale: 1, clock: ctx.cycle.clock });
      else drawIcon(g, e.kind === 'relic' ? views[anim.i].rel.art : views[anim.i].item.art, x - 12, y - 12, { scale: 1 });
    }
  }

  function render(g) {
    if (!state.active) return;
    const cells = cellRects();
    const fade = anim ? Math.max(0, 1 - anim.t / (anim.card ? 12 : 10)) : 1;
    if (overlay) {
      g.globalAlpha = Math.min(0.9, enterT / 8 * 0.9);
      g.fillStyle = PAL[0];
      g.fillRect(0, 0, 640, 360);
      g.globalAlpha = 1;
    }
    if (opts.title) {
      drawText(g, opts.title, rect.x + (rect.w >> 1), rect.y - 30, { font: 'md', align: 'center', color: C.white, shadow: true }); // UIQ4: 제목급은 화면에 1개(「정예 격파!」) — 안내 줄은 md
      if (opts.info) { // D4: 제목 옆 ⓘ(도움말 툴팁은 씬이 같은 자리에 건다)
        const ix = rect.x + (rect.w >> 1) + (measureText(opts.title, 'md') >> 1) + 8;
        const iy = rect.y - 29;
        g.fillStyle = PAL[30];
        g.fillRect(ix + 2, iy, 5, 1); g.fillRect(ix + 2, iy + 8, 5, 1); g.fillRect(ix, iy + 2, 1, 5); g.fillRect(ix + 8, iy + 2, 1, 5);
        g.fillRect(ix + 1, iy + 1, 1, 1); g.fillRect(ix + 7, iy + 1, 1, 1); g.fillRect(ix + 1, iy + 7, 1, 1); g.fillRect(ix + 7, iy + 7, 1, 1);
        g.fillStyle = PAL[28];
        g.fillRect(ix + 4, iy + 2, 1, 1); g.fillRect(ix + 4, iy + 4, 1, 3);
      }
      const coinPin = touchMode && !!ct.pin() && !anim;
      const again = coinPin || (touchMode && sel >= 0 && !anim); // 터치 첫 탭 뒤: 받는 방법 안내
      if (again || opts.sub) drawText(g, again ? (coinPin ? '두 번 눌러 받아요' : '한 번 더 누르면 받아요') : opts.sub, rect.x + (rect.w >> 1), rect.y - 13, { font: 'sm', align: 'center', color: again ? C.lime_3 : C.mauve_2, shadow: true });
    }
    cells.forEach((c, i) => {
      if (anim && anim.i === i) return;
      if (layout === 'cols' && entries[i].kind === 'coin') renderCoinCol(g, i, c, fade);
      else renderRow(g, i, c, fade);
    });
    if (anim && !(deferFly && anim.card)) renderFly(g);
    if (!deferTip) renderTip(g);
    if (skipBtn && !skipBtn.hidden) {
      const bs = skipBtn.disabled ? 'disabled' : skipHover ? 'hover' : 'normal';
      drawButtonChrome(g, skipBtn.x, skipBtn.y, skipBtn.w, skipBtn.h, { state: bs });
      drawText(g, skipBtn.label, skipBtn.x + (skipBtn.w >> 1), skipBtn.y + ((skipBtn.h - 12) >> 1) + 1, { font: 'md', align: 'center', color: buttonLabelColor(C, { state: bs }) });
    }
  }

  /** 코인 툴팁(항상 최상단에 그리려면 deferTip 으로 만들고 씬이 맨 마지막에 호출). */
  function renderTip(g) {
    if (!state.active) return;
    const cells = cellRects();
    const pinI = ct.pin() ? Number(ct.pin().key.slice(1)) : -1;
    const tipI = hover >= 0 ? hover : pinI >= 0 ? pinI : sel;
    if (!anim && tipI >= 0 && entries[tipI] && entries[tipI].kind === 'coin' && layout === 'cols') {
      const c = cells[tipI];
      drawCoinTip(g, entries[tipI].mark ? { ...views[tipI].view, deckMark: true } : views[tipI].view, { x: c.cardX, y: c.cardY, w: CARD_W * c.scale, h: CARD_H * c.scale }, { prefer: 'right', level: hover < 0 && pinI === tipI ? ct.pin().level : undefined });
    } else if (!anim && tipI >= 0 && entries[tipI] && layout === 'rows') {
      // 유물·소모품 행: 본문 전체의 키워드 패널을 행 옆에
      const v = views[tipI];
      const text = entries[tipI].kind === 'relic' ? v.rel.text : v.item.text;
      let main = cells[tipI];
      if (v.fit && v.fit.truncated) { // FX38: 행에서 접힌 설명은 호버 패널에 전부 보인다
        const bf = tipFonts().body; // FX36
        const lines = wrapText(v.fit.tagHidden && entries[tipI].tag ? `${entries[tipI].tag}\n${text}` : text, tipW() - 28, bf);
        const size = { w: tipW() - 12, h: lines.length * tipLh(bf) + 10 };
        const p = placePanel(size, cells[tipI], { prefer: 'left' });
        drawPanel(g, 'ui_frame_tooltip', p.x, p.y, size.w, size.h);
        drawText(g, lines.join('\n'), p.x + 8, p.y + 5, { font: bf, color: C.white, lineHeight: tipLh(bf) });
        noteTipRect('relicfull', { x: p.x, y: p.y, w: size.w, h: size.h });
        main = { x: p.x, y: p.y, w: size.w, h: size.h };
      }
      drawKeywordPanel(g, keywordsFor([text]), main, main === cells[tipI] ? null : cells[tipI]);
    }
  }

  return { open, close, update, render, renderFlyTop(g) { if (anim && anim.card) renderFly(g); }, renderTip, onInput, addSkipButton, setRect(rc) { Object.assign(rect, rc); }, get active() { return state.active; }, get enterTicks() { return enterT; }, get busy() { return !!anim; }, cellRects };
}
