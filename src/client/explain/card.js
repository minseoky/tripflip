// "방금 일어난 일" 카드 UI: 약한 딤(0.35) + 대상 구멍·점선 테두리·화살표 + 작은 설명 카드(제목·본문·「확인」).
// 전투·런 화면 공용. 입력은 카드가 떠 있는 동안 전부 가로챈다(전투 씬은 이 동안 게임 시계도 멈춘다).
import { drawPanel } from '../gfx/sprites.js';
import { drawButtonChrome } from '../gfx/chrome.js';
import { drawText, wrapText, measureText, cutTextLayer, PAL, C } from '../text.js';
import { mergeRects, clipRect, padRect, placePanel, arrowFor, inRect, overlapArea, SCREEN } from '../tutorial/spotlight.js';
import { titleOf, bodyOf } from './concepts.js';
import { drawKeywordLines } from '../keywords/draw.js';

export const DIM = 0.35;
export const PANEL_W = 316;
/** 대상을 가리지 않는 자리가 없으면 더 좁은 폭을 차례로 시도한다(좁을수록 줄 수가 늘어 키가 커진다). */
export const PANEL_WIDTHS = Object.freeze([PANEL_W, 260, 220, 190]);
const PAD = 10;
const BTN_H = 22;
const LINE_H = 15;
const GUARD_TICKS = 14; // 막 뜬 직후의 연타·드래그 끝 입력이 카드를 바로 닫지 않게

/** 카드 크기(순수): 본문 줄 수에 따라 높이가 정해진다. */
export function cardSize(lineCount, w = PANEL_W) { return { w, h: PAD + 20 + 6 + lineCount * LINE_H + 8 + BTN_H + PAD }; }

/** 본문 줄바꿈(순수). */
export const bodyLines = (concept, w = PANEL_W) => wrapText(bodyOf(concept), w - PAD * 2 - 4, 'md');

export function createExplainCard(ctx) {
  let active = false;
  let concept = null;
  let t = 0;
  let holes = [];
  let panel = { x: 0, y: 0 };
  let size = cardSize(4);
  let lines = [];
  let title = '';
  let titleFont = 'lg';
  let btn = {};
  let hover = null;
  let press = null;
  let onDone = () => {};
  let rectsFn = () => [];
  let avoidFn = () => []; // 가리지 말아야 할 글 영역(구멍은 아님) — 예: 이벤트 본문
  let layoutKey = '';
  let prefer = null;

  const reduce = () => !!(ctx.cycle && ctx.cycle.reduceFx);
  const sfx = (n) => { try { ctx.audio.playSfx(n); } catch { /* 오디오 없음 */ } };

  function layout() {
    const hs = mergeRects((rectsFn() || []).map((r) => clipRect(padRect(r, 1))).filter(Boolean));
    const av = (avoidFn() || []).map((r) => clipRect(r)).filter(Boolean);
    const k = JSON.stringify([hs, av]);
    if (k === layoutKey) return;
    layoutKey = k;
    holes = hs;
    let best = null;
    for (const w of PANEL_WIDTHS) {
      const ln = bodyLines(concept, w);
      const sz = cardSize(ln.length, w);
      const pos = placePanel(hs, sz, { prefer, margin: 4, avoid: av });
      const cover = hs.reduce((n, h) => n + overlapArea({ x: pos.x, y: pos.y, w: sz.w, h: sz.h }, h), 0);
      if (!best || cover < best.cover) best = { ln, sz, pos, cover };
      if (cover === 0) break;
    }
    lines = best.ln; size = best.sz; panel = best.pos;
    titleFont = measureText(title, 'lg') <= size.w - PAD * 2 ? 'lg' : 'md';
    const by = panel.y + size.h - PAD - BTN_H;
    btn = {
      ok: { x: panel.x + size.w - PAD - 78, y: by, w: 78, h: BTN_H },
      off: { x: panel.x + PAD, y: by, w: 76, h: BTN_H },
    };
  }

  const hit = (r) => { const w = Math.max(r.w, 40); const h = Math.max(r.h, 40); return { x: r.x - ((w - r.w) >> 1), y: r.y - ((h - r.h) >> 1), w, h }; };
  const btnAt = (x, y) => (x === undefined ? null : inRect(hit(btn.ok), x, y) ? 'ok' : inRect(hit(btn.off), x, y) ? 'off' : null);

  function close(off) {
    if (!active) return;
    active = false;
    sfx('sfx_ui_click');
    if (ctx.scenes && ctx.scenes.lockInput) ctx.scenes.lockInput(400);
    onDone({ id: concept.id, off: !!off });
  }

  function dashed(g, r, phase, color) {
    g.fillStyle = color;
    const dash = 5; const per = 8;
    const hz = (x0, x1, y) => { for (let x = x0 - ((phase % per) + per) % per; x < x1; x += per) { const a = Math.max(x, x0); const b = Math.min(x + dash, x1); if (b > a) g.fillRect(a, y, b - a, 2); } };
    const vt = (y0, y1, x) => { for (let y = y0 - ((phase % per) + per) % per; y < y1; y += per) { const a = Math.max(y, y0); const b = Math.min(y + dash, y1); if (b > a) g.fillRect(x, a, 2, b - a); } };
    hz(r.x, r.x + r.w, r.y); hz(r.x, r.x + r.w, r.y + r.h - 2);
    vt(r.y, r.y + r.h, r.x); vt(r.y, r.y + r.h, r.x + r.w - 2);
  }

  function arrow(g, a) {
    const bob = reduce() ? 0 : [0, 1, 2, 2, 1, 0, -1, -1][(t >> 2) % 8];
    const horiz = a.dir === 'up' || a.dir === 'down';
    for (const [grow, color] of [[1, PAL[0]], [0, PAL[27]]]) {
      g.fillStyle = color;
      for (let k = 0; k < a.size; k++) {
        const half = (k >> 1) + grow;
        const along = a.dir === 'up' ? a.y + bob + k : a.dir === 'down' ? a.y - bob - k - 1 : a.dir === 'left' ? a.x + bob + k : a.x - bob - k - 1;
        if (horiz) g.fillRect(a.x - half, along, half * 2 + 1, 1);
        else g.fillRect(along, a.y - half, 1, half * 2 + 1);
      }
    }
  }

  function drawBtn(g, r, label, hv, primary, font = 'sm') {
    drawButtonChrome(g, r.x, r.y, r.w, r.h, { state: hv ? 'hover' : 'normal', variant: primary ? 'primary' : 'normal' }); // UIQ7: 보라 ui_button → 중립 크롬
    drawText(g, label, r.x + (r.w >> 1), r.y + (font === 'md' ? 5 : 6), { font, align: 'center', color: primary ? C.yellow_4 : C.white, shadow: true });
  }

  return {
    /** o = { concept, rects: () => 사각형[], prefer, onDone({id, off}) } */
    show(o) {
      concept = o.concept;
      rectsFn = o.rects || (() => []);
      avoidFn = o.avoid || (() => []);
      onDone = o.onDone || (() => {});
      prefer = o.prefer || concept.prefer || null;
      title = titleOf(concept);
      active = true; t = 0; layoutKey = ''; hover = null; press = null;
      layout();
    },
    get active() { return active; },
    get concept() { return concept; },
    update() { if (!active) return; t++; layout(); },
    render(g) {
      if (!active) return;
      const a = reduce() ? 1 : Math.min(1, t / 8);
      g.save();
      g.globalAlpha = DIM * a;
      g.fillStyle = PAL[0];
      g.beginPath();
      g.rect(0, 0, SCREEN.w, SCREEN.h);
      for (const h of holes) g.rect(h.x, h.y, h.w, h.h);
      g.fill('evenodd');
      g.restore();
      g.globalAlpha = a;
      const pulse = reduce() ? 0 : (t >> 4) & 1;
      for (const h of holes) {
        const o = { x: h.x - 2, y: h.y - 2, w: h.w + 4, h: h.h + 4 };
        g.fillStyle = PAL[0];
        g.fillRect(o.x - 1, o.y - 1, o.w + 2, 1); g.fillRect(o.x - 1, o.y + o.h, o.w + 2, 1); g.fillRect(o.x - 1, o.y, 1, o.h); g.fillRect(o.x + o.w, o.y, 1, o.h);
        dashed(g, o, reduce() ? 0 : t >> 1, pulse ? PAL[17] : PAL[27]);
      }
      const rect = { x: panel.x, y: panel.y, w: size.w, h: size.h };
      const ar = arrowFor(rect, holes);
      if (ar) arrow(g, ar);
      cutTextLayer(panel.x, panel.y, size.w, size.h); // UIQ5: 카드 밑에 깔린 또렷 글자는 가린다
      drawPanel(g, 'ui_frame_popup', panel.x, panel.y, size.w, size.h);
      drawText(g, title, panel.x + PAD + 2, panel.y + PAD + (titleFont === 'lg' ? 0 : 3), { font: titleFont, color: C.yellow_3, shadow: true });
      const ty = panel.y + PAD + 26;
      drawKeywordLines(g, lines, bodyOf(concept), panel.x + PAD + 2, ty, { font: 'md', color: C.white, lineHeight: LINE_H });
      // 설명 레이어는 한 화면에 하나(FX16-3): 카드가 떠 있는 동안 용어 패널은 그리지 않는다(카드를 닫은 뒤 호버 때만).
      drawBtn(g, btn.off, '해설 끄기', hover === 'off', false);
      drawBtn(g, btn.ok, '확인', hover === 'ok', true, 'md');
      g.globalAlpha = 1;
    },
    /** 카드가 떠 있는 동안 모든 입력을 소비한다(true). */
    onInput(ev) {
      if (!active) return false;
      const bt = btnAt(ev.x, ev.y);
      if (ev.type === 'keydown') {
        if (t >= GUARD_TICKS && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Escape')) close(false);
        return true;
      }
      if (ev.type === 'pointermove') { hover = bt; return true; }
      if (ev.type === 'pointerdown') { press = bt; return true; }
      if (ev.type === 'pointerup') {
        const p = press; press = null;
        if (t >= GUARD_TICKS && bt && p === bt) close(bt === 'off');
        return true;
      }
      return true;
    },
    dismiss(off = false) { close(off); },
    debug() { return active ? { active, id: concept.id, group: concept.group, title, body: bodyOf(concept), holes, panel: { ...panel, ...size }, buttons: btn, t } : null; },
  };
}
