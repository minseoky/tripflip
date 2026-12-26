// 공용 UI 위젯: 버튼 세트(호버·눌림·키보드 포커스·SFX), 패널, 툴팁, 토스트.
import { drawText, measureText, wrapText, C, FONTS } from './text.js';

export function drawPanel(g, ctx, x, y, w, h) {
  ctx.renderer.drawNine(g, 'ui_frame_9', x, y, w, h);
}

export function createButtonSet(ctx) {
  let items = [];
  let hover = -1;
  let pressed = -1;
  let focus = -1;
  let focusVisible = false;

  const enabled = (i) => i >= 0 && i < items.length && !items[i].disabled;
  const hit = (x, y) => {
    for (let i = items.length - 1; i >= 0; i--) {
      const b = items[i];
      if (!b.disabled && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return i;
    }
    return -1;
  };
  const sfx = (n) => ctx.audio && ctx.audio.playSfx(n);

  function step(dir) {
    if (!items.length) return;
    let i = focus;
    for (let n = 0; n < items.length; n++) {
      i = (i + dir + items.length) % items.length;
      if (enabled(i)) { focus = i; focusVisible = true; sfx('sfx_card_hover'); return; }
    }
  }

  function click(i) {
    sfx('sfx_ui_click');
    return items[i].id;
  }

  let lastRender = 0;
  const api = {
    set(list) {
      // 호버·눌림·포커스는 id 로 이어받는다(타이틀처럼 주기적으로 set 하는 씬에서 클릭이 끊기지 않게)
      const idOf = (i) => (i >= 0 && items[i] ? items[i].id : null);
      const keep = idOf(focus);
      const keepHover = idOf(hover);
      const keepPressed = idOf(pressed);
      items = list.map((b) => ({ font: 'md', ...b, h: Math.max(20, b.h || 20) }));
      const find = (id) => (id === null ? -1 : items.findIndex((b) => b.id === id));
      hover = find(keepHover);
      pressed = find(keepPressed);
      focus = find(keep);
    },
    focus(id) {
      focus = items.findIndex((b) => b.id === id);
      focusVisible = focus >= 0;
    },
    hovered: () => (hover >= 0 ? items[hover].id : null),

    onInput(ev) {
      if (ev.type === 'pointermove') {
        const h = hit(ev.x, ev.y);
        if (h !== hover) {
          hover = h;
          if (h >= 0) { sfx('sfx_card_hover'); focus = h; focusVisible = false; }
        }
      } else if (ev.type === 'pointerdown' && ev.button === 0) {
        hover = hit(ev.x, ev.y);
        pressed = hover;
        if (hover >= 0) { focus = hover; focusVisible = false; }
      } else if (ev.type === 'pointerup') {
        const h = hit(ev.x, ev.y);
        const p = pressed;
        pressed = -1;
        if (ev.pointerType && ev.pointerType !== 'mouse') hover = -1;
        if (p >= 0 && p === h && !ev.afterLongPress) return click(p);
      } else if (ev.type === 'keydown') {
        const k = ev.key;
        for (let i = 0; i < items.length; i++) if (items[i].hotkey === k && enabled(i)) return click(i);
        if (k === 'ArrowDown' || k === 'ArrowRight' || (k === 'Tab')) { if (focus < 0) focus = -1; step(1); } else if (k === 'ArrowUp' || k === 'ArrowLeft') { if (focus < 0) focus = 0; step(-1); } else if ((k === 'Enter' || k === ' ') && enabled(focus)) return click(focus);
      }
      return null;
    },

    render(g) {
      const r = ctx.renderer;
      if (ctx.debug) lastRender = performance.now();
      for (let i = 0; i < items.length; i++) {
        const b = items[i];
        const isHover = i === hover || (i === focus && focusVisible);
        const state = b.disabled ? 'disabled' : isHover ? 'hover' : 'normal';
        const dy = b.disabled ? 0 : i === pressed && i === hover ? 1 : isHover ? -1 : 0;
        r.drawNine(g, 'ui_button', b.x, b.y + dy, b.w, b.h, { state });
        const f = FONTS[b.font] || FONTS.md;
        let lx = b.x + (b.w >> 1);
        if (b.icon) {
          const tw = measureText(b.label, b.font);
          r.drawIcon(g, b.icon, lx - ((tw + 14) >> 1), b.y + dy + ((b.h - 12) >> 1), {});
          lx += 7;
        }
        drawText(g, b.label, lx, b.y + dy + ((b.h - f.lh) >> 1) + 1, { font: b.font, align: 'center', color: b.disabled ? C.gray : C.paper, shadow: !b.disabled });
        if (i === focus && focusVisible && !b.disabled) {
          g.strokeStyle = C.cyan;
          g.lineWidth = 1;
          g.strokeRect(b.x - 0.5, b.y + dy - 0.5, b.w + 1, b.h + 1);
        }
      }
    },
    // 디버그(?debug=1) 전용: QA 도구가 현재 보이는 버튼을 찾는다
    debugItems: () => items,
    debugLastRender: () => lastRender,
  };
  if (ctx.debug) {
    const sets = ctx.debugButtonSets || (ctx.debugButtonSets = new Set());
    const now = performance.now();
    for (const s of sets) if (s.debugLastRender() > 0 && now - s.debugLastRender() > 2000) sets.delete(s);
    sets.add(api);
  }
  return api;
}

export function drawTooltip(g, ctx, x, y, text, { maxWidth = 140 } = {}) {
  const lines = Array.isArray(text) ? text.flatMap((t) => wrapText(t, maxWidth, 'sm')) : wrapText(text, maxWidth, 'sm');
  const w = Math.min(maxWidth, Math.max(...lines.map((l) => measureText(l, 'sm')))) + 16;
  const h = lines.length * 10 + 14;
  let tx = x + 8;
  let ty = y + 8;
  if (tx + w > 636) tx = x - 8 - w;
  if (ty + h > 356) ty = y - 8 - h;
  tx = Math.max(4, tx);
  ty = Math.max(4, ty);
  drawPanel(g, ctx, tx, ty, w, h);
  drawText(g, lines.join('\n'), tx + 8, ty + 7, { font: 'sm', color: C.paper });
}

export function createToasts() {
  const list = [];
  return {
    push(msg, { frames = 120, color = C.paper } = {}) {
      list.push({ msg: String(msg), t: 0, frames, color });
      if (list.length > 3) list.shift();
    },
    update() {
      for (const t of list) t.t++;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].frames) list.splice(i, 1);
    },
    render(g) {
      list.forEach((t, i) => {
        const slide = Math.min(1, t.t / 10);
        const out = Math.min(1, (t.frames - t.t) / 10);
        const y = Math.round(-26 + 34 * Math.min(slide, out) + i * 28);
        const x = 200;
        g.fillStyle = C.pink;
        g.fillRect(x, y, 240, 24);
        g.fillStyle = C.indigo;
        g.fillRect(x + 1, y + 1, 238, 22);
        drawText(g, t.msg, x + 120, y + 6, { font: 'md', align: 'center', color: t.color, shadow: true, maxWidth: 228 });
      });
    },
    count: () => list.length,
  };
}
