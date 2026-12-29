// 스포트라이트 코치마크 엔진: 화면을 어둡게 덮고 대상 사각형(들)만 구멍을 뚫어 밝게 보여 주며, 설명 패널·화살표·진행 점·버튼을 그린다.
// 순수 로직(mergeRects·placePanel·arrowFor·canGoBack·chapterDots·fingerAt)은 DOM 없이 테스트된다. createSpotlight 가 그리기·입력을 맡는다.
// 단계 종류: info(다음 버튼) · action(구멍 안 대상만 입력 허용, 지정 행동이 끝나면 진행) · watch(연출을 보여 주며 자동 진행).
import { drawPanel } from '../gfx/sprites.js';
import { drawButtonChrome } from '../gfx/chrome.js';
import { drawText, wrapText, PAL, C } from '../text.js';
import { drawKeywordLines, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

export const SCREEN = Object.freeze({ w: 640, h: 360 });
export const DIM_ALPHA = 0.65; // 효과 줄이기와 무관: 가독성이 목적이라 항상 같다
export const PANEL_W = 300;
const PAD = 10;
const BTN_H = 22;
const LINE_H = 15;

// ───────────────────────── 순수: 사각형 ─────────────────────────
export const unionRect = (rs) => {
  if (!rs.length) return null;
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const r of rs) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};
export const padRect = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + p * 2, h: r.h + p * 2 });
export const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
export const overlapArea = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};
/** 화면 안으로 자르고 정수로 맞춘다. 넓이가 0 이면 null. */
export function clipRect(r, screen = SCREEN) {
  const x0 = Math.max(0, Math.floor(r.x)); const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(screen.w, Math.ceil(r.x + r.w)); const y1 = Math.min(screen.h, Math.ceil(r.y + r.h));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
/** 겹치거나 맞닿은 구멍을 하나로 합친다(evenodd 채우기에서 겹친 구멍이 도로 어두워지는 것을 막는다). */
export function mergeRects(rects) {
  const list = rects.map((r) => ({ ...r }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < list.length && !changed; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]; const b = list[j];
        if (a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h) {
          list[i] = unionRect([a, b]);
          list.splice(j, 1);
          changed = true;
          break;
        }
      }
    }
  }
  return list;
}

// ───────────────────────── 순수: 패널 배치·화살표 ─────────────────────────
/**
 * 설명 패널 위치. 구멍(+여백 gap)과 겹치지 않는 곳 중 구멍 가까운 곳을 고른다. avoid = 가능하면 가리지 말 영역.
 * prefer = 'top'|'bottom'|'left'|'right'|null 은 약한 선호. holes 가 비면 화면 가운데.
 */
export function placePanel(holes, size, { avoid = [], prefer = null, screen = SCREEN, gap = 14, margin = 6 } = {}) {
  const maxX = screen.w - size.w - margin;
  const maxY = screen.h - size.h - margin;
  if (!holes.length) return { x: Math.max(margin, (screen.w - size.w) >> 1), y: Math.max(margin, ((screen.h - size.h) >> 1) - 8) };
  const U = unionRect(holes);
  const ucx = U.x + U.w / 2; const ucy = U.y + U.h / 2;
  const padded = holes.map((h) => padRect(h, gap));
  let best = null;
  for (let y = margin; y <= maxY; y += 4) {
    for (let x = margin; x <= maxX; x += 4) {
      const p = { x, y, w: size.w, h: size.h };
      let pen = 0;
      for (const h of padded) pen += overlapArea(p, h) * 40;
      for (const a of avoid) pen += overlapArea(p, a) * 6;
      const dx = x + size.w / 2 - ucx; const dy = y + size.h / 2 - ucy;
      let score = pen + Math.hypot(dx, dy);
      if (prefer === 'top' && dy > 0) score += 300;
      else if (prefer === 'bottom' && dy < 0) score += 300;
      else if (prefer === 'left' && dx > 0) score += 300;
      else if (prefer === 'right' && dx < 0) score += 300;
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  if (!best) return { x: Math.max(margin, Math.min(maxX, (screen.w - size.w) >> 1)), y: margin };
  return { x: best.x, y: best.y };
}

/** 패널이 구멍과 겹치는가(테스트·진단용). */
export const panelCovers = (panel, size, holes) => holes.some((h) => overlapArea({ x: panel.x, y: panel.y, w: size.w, h: size.h }, h) > 0);

/** 화살표: 패널에서 가장 가까운 구멍의 가장자리 바깥에 놓고 구멍 쪽을 가리킨다. 겹쳐 있으면 null. dir = 화살촉이 향하는 방향. */
export function arrowFor(panelRect, holes, size = 10) {
  if (!holes.length) return null;
  const pcx = panelRect.x + panelRect.w / 2; const pcy = panelRect.y + panelRect.h / 2;
  let best = null;
  for (const h of holes) {
    const dx = Math.max(h.x - (panelRect.x + panelRect.w), panelRect.x - (h.x + h.w), 0);
    const dy = Math.max(h.y - (panelRect.y + panelRect.h), panelRect.y - (h.y + h.h), 0);
    const d = Math.hypot(dx, dy);
    if (!best || d < best.d) best = { h, d };
  }
  const h = best.h;
  if (overlapArea(panelRect, padRect(h, 2)) > 0) return null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const below = panelRect.y >= h.y + h.h; const above = panelRect.y + panelRect.h <= h.y;
  if (below || above) {
    const x = clamp(Math.round(pcx), h.x + 6, h.x + h.w - 6);
    return below ? { x, y: h.y + h.h + 4, dir: 'up', size } : { x, y: h.y - 4, dir: 'down', size };
  }
  const y = clamp(Math.round(pcy), h.y + 6, h.y + h.h - 6);
  return panelRect.x >= h.x + h.w ? { x: h.x + h.w + 4, y, dir: 'left', size } : { x: h.x - 4, y, dir: 'right', size };
}

/** 패널 크기: 본문 줄 수·추가 그림 높이·버튼 줄. */
export function panelSize(lineCount, extraH = 0, width = PANEL_W) {
  return { w: width, h: PAD + 20 + 4 + lineCount * LINE_H + (extraH ? extraH + 6 : 0) + 8 + BTN_H + PAD };
}

// ───────────────────────── 순수: 진행·이전·점·손가락 ─────────────────────────
/** 이전 단계로 돌아갈 수 있는가: 같은 장(ch)의 설명 단계끼리만(게임 상태를 되돌리지 않는다). */
export function canGoBack(steps, i) {
  const cur = steps[i]; const prev = steps[i - 1];
  return !!(cur && prev && cur.kind === 'info' && prev.kind === 'info' && cur.ch === prev.ch && !cur.noBack);
}
/** 진행 점: 장(chapter) 단위. 반환 { dots: ['done'|'cur'|'todo'], label: '3/12' }. */
export function chapterDots(steps, i) {
  const chs = [];
  for (const s of steps) if (!chs.includes(s.ch)) chs.push(s.ch);
  const cur = steps[Math.min(i, steps.length - 1)];
  const ci = cur ? chs.indexOf(cur.ch) : 0;
  // chLabel: 단계 수가 아니라 장 번호로 센다(v2 튜토리얼 「3/5」: 한 장 안에 눈에 안 보이는 하위 단계가 여럿).
  const label = cur && cur.chLabel ? `${ci + 1}/${chs.length}` : `${Math.min(i, steps.length - 1) + 1}/${steps.length}`;
  return { dots: chs.map((_, k) => (k < ci ? 'done' : k === ci ? 'cur' : 'todo')), label };
}
/** 힌트 손가락 위치: from → to 를 period 틱마다 반복(앞 70% 이동, 뒤 30% 정지). */
export function fingerAt(from, to, t, period = 64) {
  const k = (t % period) / period;
  const m = Math.min(1, k / 0.7);
  const e = 1 - (1 - m) * (1 - m);
  return { x: Math.round(from.x + (to.x - from.x) * e), y: Math.round(from.y + (to.y - from.y) * e), press: k < 0.7 };
}

// 힌트 손가락(포인팅 손) 픽셀 스프라이트: X 외곽, O 면. 손끝 = FINGER_TIP.
const FINGER = Object.freeze([
  '....XX......',
  '...XOOX.....',
  '...XOOX.....',
  '...XOOX.....',
  '...XOOXXX...',
  '...XOOXOOXX.',
  'XXXXOOXOOXOX',
  'XOOXOOOOOOOX',
  'XOOOOOOOOOOX',
  '.XOOOOOOOOOX',
  '..XOOOOOOOX.',
  '..XOOOOOOOX.',
  '...XOOOOOX..',
  '...XXXXXXX..',
]);
const FINGER_TIP = Object.freeze({ x: 4, y: 1 });

const asList = (v) => (typeof v === 'function' ? v() : v) || [];

// ───────────────────────── 엔진 ─────────────────────────
/**
 * createSpotlight(ctx, { steps, onFinish(reason), index }) → { active, index, update, render, onInput, skip, goto, current, debug }.
 * step = { id, ch, kind, title, body, targets, avoid, prefer, when, done, allow, hint, draw, extraH, onEnter, onExit, minTicks, noBack }
 *  - targets/allow/hint/avoid 는 배열·객체 또는 매 틱 계산하는 함수. targets 가 비면 구멍 없이 가운데 패널(환영·요약).
 *  - when: 참이 될 때까지 패널을 숨기고 대기(연출이 끝난 뒤 설명). done: action/watch 완료 조건.
 */
export function createSpotlight(ctx, { steps, onFinish = () => {}, index = 0, offLabel = null, onOff = () => {}, panelW = PANEL_W, keywordPanel = true } = {}) {
  let i = index;
  let active = steps.length > 0;
  let t = 0;
  let phase = 'gate'; // gate → show
  let phaseT = 0;
  let holes = [];
  let panel = { x: 0, y: 0 };
  let size = { w: PANEL_W, h: 100 };
  let lines = [];
  let key = '';
  let captured = false;
  let nextFlag = false;
  let prevFlag = false;
  let hoverBtn = null;
  let pressBtn = null;
  let doneAt = -1;
  let layoutBtn = {};

  const cur = () => steps[i] || null;
  const sfx = (n) => { try { ctx.audio.playSfx(n); } catch { /* 오디오 없음 */ } };

  function finish(reason) {
    if (!active) return;
    active = false;
    const s = cur();
    if (s && s.onExit) s.onExit();
    onFinish(reason);
  }
  function enter(n) {
    const s = cur();
    if (s && s.onExit) s.onExit();
    i = n;
    if (i >= steps.length) { finish('done'); return; }
    phase = 'gate'; phaseT = 0; key = ''; captured = false; nextFlag = false; prevFlag = false; doneAt = -1; hoverBtn = null; pressBtn = null;
    const ns = cur();
    if (ns.onEnter) ns.onEnter();
  }
  if (active && steps[i]) { const s0 = steps[i]; if (s0.onEnter) s0.onEnter(); }

  function layout() {
    const s = cur();
    const hs = mergeRects(asList(s.targets).map((r) => clipRect(r)).filter(Boolean));
    const body = typeof s.body === 'function' ? s.body() : s.body;
    const ln = wrapText(body, panelW - PAD * 2, 'md');
    const k = `${JSON.stringify(hs)}|${ln.length}|${s.extraH || 0}`;
    if (k === key) return;
    key = k;
    holes = hs;
    lines = ln;
    size = panelSize(ln.length, s.extraH || 0, panelW);
    panel = s.panelPos ? { x: s.panelPos.x, y: s.panelPos.y < 0 ? SCREEN.h - size.h + s.panelPos.y : s.panelPos.y } : placePanel(hs, size, { avoid: asList(s.avoid), prefer: s.prefer || null });
    const by = panel.y + size.h - PAD - BTN_H;
    layoutBtn = {
      skip: { x: panel.x + PAD, y: by, w: 62, h: BTN_H },
      next: { x: panel.x + size.w - PAD - 74, y: by, w: 74, h: BTN_H },
      prev: { x: panel.x + size.w - PAD - 74 - 4 - 50, y: by, w: 50, h: BTN_H },
    };
    if (offLabel) layoutBtn.off = { x: panel.x + PAD + 66, y: by, w: 76, h: BTN_H };
  }
  const hitOf = (r) => { // 터치 영역 ≥ 40 논리 px: 가로·세로 확장(패널 아래 여백까지)
    const w = Math.max(r.w, 40); const h = Math.max(r.h, 40);
    return { x: r.x - ((w - r.w) >> 1), y: r.y - ((h - r.h) >> 1), w, h };
  };
  const btnAt = (x, y) => {
    const s = cur();
    if (!s || phase !== 'show') return null;
    if (s.kind === 'info') {
      if (inRect(hitOf(layoutBtn.next), x, y)) return 'next';
      if (canGoBack(steps, i) && inRect(hitOf(layoutBtn.prev), x, y)) return 'prev';
    }
    if (layoutBtn.off && inRect(hitOf(layoutBtn.off), x, y)) return 'off';
    if (inRect(layoutBtn.skip, x, y) || inRect({ x: layoutBtn.skip.x - 4, y: layoutBtn.skip.y - 8, w: 70, h: 40 }, x, y)) return 'skip';
    return null;
  };

  function update() {
    if (!active) return;
    t++; phaseT++;
    const s = cur();
    if (!s) return;
    if (phase === 'gate') {
      if (!s.when || s.when()) { phase = 'show'; phaseT = 0; key = ''; if (s.onShow) s.onShow(); }
      else return;
    }
    layout();
    if (s.tick) s.tick(phaseT);
    if (s.kind === 'info') {
      if (nextFlag) { nextFlag = false; sfx('sfx_ui_click'); enter(i + 1); return; }
      if (prevFlag && canGoBack(steps, i)) { prevFlag = false; sfx('sfx_ui_click'); enter(i - 1); return; }
      prevFlag = false;
    } else if (s.done && s.done() && phaseT >= (s.minTicks || 0)) {
      if (doneAt < 0) doneAt = t;
      if (t - doneAt >= (s.after ?? 12)) { sfx('sfx_ui_click'); enter(i + 1); }
    }
  }

  function dashedRect(g, r, phaseN, color) {
    g.fillStyle = color;
    const dash = 5; const per = 8;
    const hz = (x0, x1, y) => { for (let x = x0 - ((phaseN % per) + per) % per; x < x1; x += per) { const a = Math.max(x, x0); const b = Math.min(x + dash, x1); if (b > a) g.fillRect(a, y, b - a, 2); } };
    const vt = (y0, y1, x) => { for (let y = y0 - ((phaseN % per) + per) % per; y < y1; y += per) { const a = Math.max(y, y0); const b = Math.min(y + dash, y1); if (b > a) g.fillRect(x, a, 2, b - a); } };
    hz(r.x, r.x + r.w, r.y); hz(r.x, r.x + r.w, r.y + r.h - 2);
    vt(r.y, r.y + r.h, r.x); vt(r.y, r.y + r.h, r.x + r.w - 2);
  }

  function drawArrow(g, a, reduce) {
    const bob = reduce ? 0 : [0, 1, 2, 2, 1, 0, -1, -1][(t >> 2) % 8];
    const n = a.size;
    const horiz = a.dir === 'up' || a.dir === 'down';
    // 화살촉: 끝(k=0)이 가장 좁고 k 가 커질수록 넓어진다. 먼저 1px 큰 검정 외곽, 다음 색.
    for (const [grow, color] of [[1, PAL[0]], [0, PAL[27]]]) {
      g.fillStyle = color;
      for (let k = 0; k < n; k++) {
        const half = (k >> 1) + grow;
        const along = a.dir === 'up' ? a.y + bob + k : a.dir === 'down' ? a.y - bob - k - 1 : a.dir === 'left' ? a.x + bob + k : a.x - bob - k - 1;
        if (horiz) g.fillRect(a.x - half, along, half * 2 + 1, 1);
        else g.fillRect(along, a.y - half, 1, half * 2 + 1);
      }
    }
  }

  function drawFinger(g, hint, reduce) {
    const f = fingerAt(hint.from, hint.to, t, hint.period || 70);
    // 이동 궤적(점선)
    g.fillStyle = PAL[29];
    for (let k = 0; k < 10; k++) { const px = Math.round(hint.from.x + ((hint.to.x - hint.from.x) * k) / 10); const py = Math.round(hint.from.y + ((hint.to.y - hint.from.y) * k) / 10); g.fillRect(px, py, 2, 2); }
    // 누르는 동안(press)은 눌린 색·1px 아래, 이동 중에는 흰 손
    const dy = f.press ? 0 : 1;
    const x0 = f.x - FINGER_TIP.x;
    const y0 = f.y - FINGER_TIP.y + dy;
    for (let r = 0; r < FINGER.length; r++) {
      const row = FINGER[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        g.fillStyle = ch === 'X' ? PAL[0] : f.press ? PAL[27] : PAL[31];
        g.fillRect(x0 + c, y0 + r, 1, 1);
      }
    }
    void reduce;
  }

  function drawButton(g, r, label, hv, primary) {
    drawButtonChrome(g, r.x, r.y, r.w, r.h, { state: hv ? 'hover' : 'normal', variant: primary ? 'primary' : 'normal' });
    drawText(g, label, r.x + (r.w >> 1), r.y + 6, { font: 'sm', align: 'center', color: primary ? C.yellow_4 : hv ? C.yellow_3 : C.white });
  }

  function render(g) {
    if (!active || phase !== 'show') return;
    const s = cur();
    if (!s) return;
    const reduce = !!(ctx.cycle && ctx.cycle.reduceFx);
    // 어둡게 + 구멍
    g.save();
    g.globalAlpha = DIM_ALPHA;
    g.fillStyle = PAL[0];
    g.beginPath();
    g.rect(0, 0, SCREEN.w, SCREEN.h);
    for (const h of holes) g.rect(h.x, h.y, h.w, h.h);
    g.fill('evenodd');
    g.restore();
    // 구멍 테두리: 네온 점선(펄스)
    const pulse = reduce ? 0 : (t >> 4) & 1;
    for (const h of holes) {
      const o = { x: h.x - 2, y: h.y - 2, w: h.w + 4, h: h.h + 4 };
      g.fillStyle = PAL[0];
      g.fillRect(o.x - 1, o.y - 1, o.w + 2, 1); g.fillRect(o.x - 1, o.y + o.h, o.w + 2, 1); g.fillRect(o.x - 1, o.y, 1, o.h); g.fillRect(o.x + o.w, o.y, 1, o.h);
      dashedRect(g, o, reduce ? 0 : t >> 1, pulse ? PAL[17] : PAL[27]);
    }
    const rect = { x: panel.x, y: panel.y, w: size.w, h: size.h };
    const ar = arrowFor(rect, holes);
    if (ar) drawArrow(g, ar, reduce);
    // 패널
    drawPanel(g, 'ui_frame_act_mauve', panel.x, panel.y, size.w, size.h);
    drawText(g, typeof s.title === 'function' ? s.title() : s.title, panel.x + PAD + 2, panel.y + PAD, { font: 'lg', color: C.yellow_3, shadow: true });
    const cd = chapterDots(steps, i);
    const dw = cd.dots.length * 7;
    cd.dots.forEach((d, k) => {
      const dx = panel.x + size.w - PAD - dw + k * 7; const dy = panel.y + PAD + 1;
      g.fillStyle = d === 'cur' ? PAL[27] : d === 'done' ? PAL[17] : PAL[3];
      g.fillRect(dx, dy, 5, 5);
      if (d === 'todo') { g.fillStyle = PAL[1]; g.fillRect(dx + 1, dy + 1, 3, 3); }
    });
    drawText(g, cd.label, panel.x + size.w - PAD, panel.y + PAD + 9, { font: 'sm', align: 'right', color: C.mauve_2 });
    const ty = panel.y + PAD + 24;
    const bodyText = typeof s.body === 'function' ? s.body() : s.body;
    drawKeywordLines(g, lines, bodyText, panel.x + PAD + 2, ty, { font: 'md', color: C.white, lineHeight: LINE_H });
    if (keywordPanel) drawKeywordPanel(g, keywordsFor([bodyText]), rect, null, { avoid: holes, detail: false });
    if (s.draw) s.draw(g, { x: panel.x + PAD, y: ty + lines.length * LINE_H + 2, w: size.w - PAD * 2, h: s.extraH || 0 }, t);
    // 버튼
    drawButton(g, layoutBtn.skip, '건너뛰기', hoverBtn === 'skip', false);
    if (layoutBtn.off) drawButton(g, layoutBtn.off, offLabel, hoverBtn === 'off', false);
    if (s.kind === 'info') {
      drawButton(g, layoutBtn.next, s.nextLabel || (i === steps.length - 1 ? '끝내기' : '다음 ▶'), hoverBtn === 'next', true);
      if (canGoBack(steps, i)) drawButton(g, layoutBtn.prev, '이전', hoverBtn === 'prev', false);
    } else {
      const lbl = s.kind === 'action' ? '직접 해 보세요!' : '지켜보세요…';
      drawText(g, lbl, panel.x + size.w - PAD - 2, panel.y + size.h - PAD - BTN_H + 6, { font: 'sm', align: 'right', color: s.kind === 'action' ? C.lime_3 : C.cyan_3, shadow: true });
    }
    // 힌트 손가락
    if (s.kind === 'action' && doneAt < 0) { const h = typeof s.hint === 'function' ? s.hint() : s.hint; if (h) drawFinger(g, h, reduce); }
  }

  function onInput(ev) {
    if (!active) return false;
    const s = cur();
    if (!s) return false;
    if (phase === 'gate') return false; // 연출 중: 입력은 그대로 통과(행동은 세션 가드가 막는다)
    const bt = ev.x === undefined ? null : btnAt(ev.x, ev.y);
    if (ev.type === 'keydown') {
      if (ev.key === 'Escape') { sfx('sfx_ui_cancel'); finish('skip'); return true; }
      if (s.kind === 'info') {
        if (ev.key === 'Enter' || ev.key === 'ArrowRight' || ev.key === ' ') { nextFlag = true; return true; }
        if (ev.key === 'ArrowLeft') { prevFlag = true; return true; }
        return true;
      }
      if (s.kind === 'watch') return true;
      return false;
    }
    if (ev.type === 'keyup') return s.kind !== 'action';
    if (ev.type === 'pointermove') {
      hoverBtn = bt;
      if (captured) return false;
    } else if (ev.type === 'pointerdown') {
      pressBtn = bt;
      if (bt) return true;
    } else if (ev.type === 'pointerup') {
      const pb = pressBtn; pressBtn = null;
      if (bt && pb === bt) {
        if (bt === 'skip') { sfx('sfx_ui_cancel'); finish('skip'); } else if (bt === 'off') { sfx('sfx_ui_cancel'); onOff(); finish('skip'); } else if (bt === 'next') nextFlag = true; else prevFlag = true;
        return true;
      }
      if (bt) return true;
    }
    const inPanel = ev.x !== undefined && inRect({ x: panel.x, y: panel.y, w: size.w, h: size.h }, ev.x, ev.y);
    if (s.kind !== 'action') return true;
    // action: 허용 구멍 안에서 시작한 입력만 통과(끌기·놓기는 구멍 밖이어도 이어서 통과)
    if (ev.type === 'pointerdown') {
      const ok = !inPanel && asList(s.allow || s.targets).some((r) => inRect(r, ev.x, ev.y));
      captured = ok;
      return !ok;
    }
    if (ev.type === 'pointerup') { const was = captured; captured = false; return !was; }
    if (ev.type === 'drag' || ev.type === 'longpress' || ev.type === 'flick') return !captured;
    if (ev.type === 'pointermove') return inPanel || !asList(s.allow || s.targets).some((r) => inRect(r, ev.x, ev.y));
    if (ev.type === 'contextmenu') return !asList(s.allow || s.targets).some((r) => inRect(r, ev.x, ev.y));
    return true;
  }

  return {
    get active() { return active; },
    get index() { return i; },
    get phase() { return phase; },
    update, render, onInput,
    current: cur,
    skip() { finish('skip'); },
    goto(n) { if (active) enter(n); },
    debug() {
      const s = cur();
      return { active, index: i, id: s ? s.id : null, kind: s ? s.kind : null, phase, holes, panel: { ...panel, ...size }, total: steps.length, buttons: layoutBtn };
    },
  };
}
