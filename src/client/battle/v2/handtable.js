// 손·판 그리기와 히트 영역(Rules v2). 손 코인은 목표 칸으로 부드럽게 미끄러지고(정정수 좌표), 판 코인은 착지 프레임 그대로 정지한다.
// v1 과 달리: 손 코인 아래 앞/뒤 두 줄 요약("🔥2 6"), 유형 링(drawCoin), 비용·확률·막힘 표시 없음("던질 수 없음" 상태가 없다).
import { drawAsset, drawPanel } from '../../gfx/sprites.js';
import { drawCoin, drawCoinShadow, pxEllipse } from '../../gfx/coins.js';
import { handLines } from '../../gfx/coinfaces.js';
import { drawText, measureText, PAL, C } from '../../text.js';
import { REST_FRAME } from '../../tosscinema.js';
import { rainbowIndex } from '../../palettecycle.js';
import { tableSlot, TABLE_PANEL, handSlots, inRect } from '../geom.js';
import { pxLine } from '../draw.js';
import { drawBadge } from './bustbadge.js';
import { curseChipOf, chipWidth, drawCurseChip, COMPACT_W } from '../../gfx/cursechip.js';

const STREAK_COL = [PAL[14], PAL[14], PAL[14], PAL[18], PAL[28], PAL[10], PAL[31], PAL[31]];
const KIND_COL = { damage: () => C.orange_3, block: () => C.cyan_4, heal: () => C.lime_3, other: () => C.white };
const restFrame = (face) => REST_FRAME[face === 'J' ? 'E' : face];

function tableAnimFrame(e) {
  const a = e.anim;
  if (a.hop && a.t >= a.frames.length - 1) return a.end;
  return a.frames[Math.min(a.t, a.frames.length - 1)];
}

/** 손 코인 아래 한 줄을 그린다: [앞/뒤 점] 🔥n 값. cx = 코인 중심, y = 줄 위. 폭을 돌려준다. */
export function drawFaceLine(g, line, cx, y, { dim = false, strong = false } = {}) {
  const heat = line.heat > 0 ? `🔥${line.heat} ` : '';
  const value = line.value || '';
  const w = measureText(`${heat}${value}`, 'sm');
  const x0 = Math.round(cx - w / 2) + 2;
  g.globalAlpha = dim ? 0.55 : 1;
  g.fillStyle = PAL[0];
  g.fillRect(x0 - 7, y + 2, 5, 5);
  g.fillStyle = line.face === 'H' ? PAL[24] : PAL[13];
  g.fillRect(x0 - 6, y + 3, 3, 3);
  if (heat) drawText(g, heat.trimEnd(), x0, y, { font: 'sm', color: C.orange_3, outline: PAL[0] });
  const hw = heat ? measureText(heat, 'sm') : 0;
  drawText(g, value, x0 + hw, y, { font: 'sm', color: strong ? C.white : KIND_COL[line.kind]() , outline: PAL[0] });
  g.globalAlpha = 1;
  return w;
}

export function createHandTable({ ctx, content, viewOf }) {
  const pos = new Map(); // inst → {x, y} 현재 중심
  const labels = new Map(); // inst → {shown, target, left}
  let ghostSlot = null;
  let slotMap = new Map(); // inst → 칸 번호(손 칸 고정: 던져서 빠져도 남은 코인은 제자리, 새 코인이 들어올 때만 다시 모은다)
  let slotN = 0;
  const lineCache = new Map(); // 코인 id|강화 → handLines

  const linesOf = (c) => {
    const view = viewOf(c);
    const key = `${c.id}|${c.up ? `${c.up.H}${c.up.T}` : '00'}|${c.merged ? 1 : 0}|${c.swapped ? 1 : 0}`;
    let l = lineCache.get(key);
    if (!l) { l = handLines(view); lineCache.set(key, l); }
    return l;
  };

  /** 손 칸 배정(순수에 가깝게): 이미 있던 코인은 제자리를 지키고, 새로 들어온 코인은 빈 칸부터 채운다(FX16-2 — 한 장이 들어올 때 나머지가 우르르 밀리지 않게). */
  function layout(v) {
    const hand = v.disp.hand;
    const fresh = hand.filter((c) => !slotMap.has(c.inst));
    if (!hand.length || fresh.length === hand.length) {
      slotMap = new Map(hand.map((c, i) => [c.inst, i]));
      slotN = hand.length;
    } else if (fresh.length) {
      const used = new Set(hand.filter((c) => slotMap.has(c.inst)).map((c) => slotMap.get(c.inst)));
      for (const c of fresh) {
        let k = 0;
        while (k < slotN && used.has(k)) k++;
        if (k >= slotN) slotN = k + 1;
        used.add(k);
        slotMap.set(c.inst, k);
      }
    }
    const all = handSlots(slotN || 1);
    return hand.map((c) => all[slotMap.get(c.inst)]);
  }
  /** 손 코인이 아직 제자리로 미끄러지는 중인가(이 동안 손 입력을 잠근다 — 노린 코인이 아닌 코인이 눌리는 것을 막는다). */
  function settling(v) {
    const slots = layout(v);
    return v.disp.hand.some((c, i) => {
      const p = pos.get(c.inst);
      return !!p && v.dragInst !== c.inst && (Math.abs(slots[i].cx - p.x) > 2 || Math.abs(slots[i].cy - p.y) > 2);
    });
  }
  /** 손 칸 번호(0부터)의 코인 inst — 숫자 키가 보이는 칸 순서를 따르게 한다. 없으면 null. */
  function instAtSlot(v, n) {
    layout(v);
    for (const c of v.disp.hand) if (slotMap.get(c.inst) === n) return c.inst;
    return null;
  }
  function posOf(inst, tx, ty) {
    let p = pos.get(inst);
    if (!p) { p = { x: tx, y: ty }; pos.set(inst, p); }
    return p;
  }

  function update(v) {
    const slots = layout(v);
    v.disp.hand.forEach((c, i) => {
      const s = slots[i];
      const p = pos.get(c.inst);
      if (!p) return;
      if (v.dragInst === c.inst) return;
      const dx = s.cx - p.x;
      const dy = s.cy - p.y;
      p.x += Math.abs(dx) <= 1 ? dx : Math.sign(dx) * Math.max(1, Math.ceil(Math.abs(dx) / 3));
      p.y += Math.abs(dy) <= 1 ? dy : Math.sign(dy) * Math.max(1, Math.ceil(Math.abs(dy) / 3));
    });
    for (const [inst, p] of pos) if (!v.disp.hand.some((c) => c.inst === inst) && !(p.keep && p.keep-- > 0)) pos.delete(inst);
    for (const e of v.disp.table) {
      const pv = v.previewMap.get(e.inst);
      if (!pv || e.hidden || e.labelShow === false) continue;
      const val = pv.damage > 0 ? pv.damage : pv.block > 0 ? pv.block : pv.heal;
      if (val > 0) setLabel(e.inst, val);
    }
    for (const l of labels.values()) {
      if (l.shown < l.target) l.shown = Math.min(l.target, l.shown + Math.max(1, Math.ceil((l.target - l.shown) / Math.max(1, l.left))));
      else if (l.shown > l.target) l.shown = Math.max(l.target, l.shown - Math.max(1, Math.ceil((l.shown - l.target) / Math.max(1, l.left))));
      if (l.left > 0) l.left--;
    }
    if (ghostSlot && --ghostSlot.t <= 0) ghostSlot = null;
  }

  function spawnAt(inst, x, y) { pos.set(inst, { x, y }); }
  function slotOf(inst) { return slotMap.has(inst) ? { i: slotMap.get(inst), n: slotN || 1 } : null; }
  function handCenter(inst, i, n) { const s = handSlots(n)[i]; const p = pos.get(inst); return p ? { x: Math.round(p.x), y: Math.round(p.y) } : { x: s.cx, y: s.cy }; }
  function leaveGhost(x, y) { ghostSlot = { x, y, t: 16 }; }
  function setLabel(inst, target, ticks = 8) {
    const l = labels.get(inst);
    if (!l) labels.set(inst, { shown: 0, target, left: ticks });
    else if (l.target !== target) { l.target = target; l.left = ticks; }
  }

  function hitHand(v, x, y) {
    const slots = layout(v);
    for (let i = v.disp.hand.length - 1; i >= 0; i--) {
      const c = v.disp.hand[i];
      const s = slots[i];
      const p = pos.get(c.inst);
      const cx = p ? Math.round(p.x) : s.cx;
      const cy = p ? Math.round(p.y) : s.cy;
      if (inRect({ x: s.hit.x, y: s.hit.y, w: s.hit.w, h: s.hit.h + 14 }, x, y) || inRect({ x: cx - 16, y: cy - 18, w: 32, h: 48 }, x, y)) return i;
    }
    return -1;
  }
  function hitTable(v, x, y) {
    for (let i = v.disp.table.length - 1; i >= 0; i--) {
      const s = tableSlot(i);
      if (inRect({ x: s.x - 2, y: s.y - 2, w: 36, h: 36 }, x, y)) return i;
    }
    return -1;
  }

  // ── 판 ──
  function drawTable(g, v) {
    const { disp, clock, flights } = v;
    const r = TABLE_PANEL;
    if (ghostSlot) {
      g.globalAlpha = ghostSlot.t / 16;
      drawAsset(g, 'ui_coin_slot', ghostSlot.x - 16, ghostSlot.y - 16);
      g.globalAlpha = 1;
    }
    g.globalAlpha = 0.62;
    drawPanel(g, 'ui_frame_dark', r.x, r.y, r.w, r.h);
    g.globalAlpha = 1;
    const n = disp.table.length;
    for (let i = 0; i < 10; i++) {
      const s = tableSlot(i);
      const on = i === n && v.selReady;
      drawAsset(g, 'ui_coin_slot', s.x, s.y, { alpha: i < n ? 0.25 : on ? 1 : 0.55 });
      if (on && (v.reduceFx || Math.floor(v.t / 20) % 2 === 0)) { g.fillStyle = PAL[27]; g.fillRect(s.x + 6, s.y + 29, 20, 1); }
    }
    // 연속(같은 면 이어짐) 선 — 연속을 쓰는 코인·유물을 위한 가벼운 표시
    for (let i = 1; i < n; i++) {
      const e = disp.table[i];
      if (!(e.streakAt >= 2)) continue;
      const a = tableSlot(i - 1);
      const b = tableSlot(i);
      const col = STREAK_COL[Math.min(7, e.streakAt)];
      pxLine(g, a.cx, a.cy + 1, b.cx, b.cy + 1, col);
    }
    for (let i = 0; i < n; i++) {
      const e = disp.table[i];
      const fl = flights.get(e.inst);
      if (fl && fl.visible) continue;
      if (e.hidden) continue;
      const s = tableSlot(i);
      const view = viewOf(e);
      const frame = e.anim ? tableAnimFrame(e) : restFrame(e.face);
      const hop = e.anim && e.anim.hop ? Math.round(e.anim.hop * 4 * (e.anim.t / 12) * (1 - e.anim.t / 12)) : 0;
      const rise = e.appear > 0 ? e.appear : 0;
      const opt = v.pendingOpts && v.pendingOpts.has(e.inst);
      const dim = v.pendingOpts && !opt;
      if (v.melting) continue;
      drawCoinShadow(g, s.cx, s.cy + 14, hop, 1);
      drawCoin(g, view, { x: s.x, y: s.y - (opt ? 2 : 0) - hop - rise, frame, clock, selected: false, disabled: dim, alpha: rise ? 1 - rise / 10 : 1, aura: e.anim || rise ? false : 'subtle' });
      if (e.face === 'J' && !e.anim) { // 세워진 코인(잭팟): 무지개 후광
        for (let k = 0; k < 3; k++) pxEllipse(g, s.cx, s.cy, 5 + k * 2, 15 + (k === 2 ? 1 : 0), PAL[rainbowIndex(ctx.cycle.cycles, clock, k * 2)]);
      }
      if (e.streakAt >= 2 && !e.anim) drawText(g, `×${e.streakAt}`, s.x + 28, s.y - 8, { font: 'sm', color: STREAK_COL[Math.min(7, e.streakAt)], outline: PAL[0] });
      if (e.pulse > 0) pxEllipse(g, s.cx, s.cy, 17, 15, STREAK_COL[Math.min(7, e.streakAt || 2)]);
      if (v.res && v.res.hl.coin[e.inst] > 0 && (v.reduceFx || Math.floor(v.res.hl.coin[e.inst] / 5) % 2 === 0)) { pxEllipse(g, s.cx, s.cy, 18, 17, PAL[27]); pxEllipse(g, s.cx, s.cy, 19, 18, PAL[27]); }
      if (opt) {
        const k = v.reduceFx ? 1 : 0.5 + 0.5 * Math.sin(v.t / 6);
        g.globalAlpha = 0.5 + 0.5 * k;
        pxEllipse(g, s.cx, s.cy - 2, 18, 17, PAL[27]);
        pxEllipse(g, s.cx, s.cy - 2, 19, 18, PAL[27]);
        g.globalAlpha = 1;
      }
    }
    // 판돈 숫자(지금 정산하면 이 코인이 내는 값)
    for (let i = 0; i < n; i++) {
      const e = disp.table[i];
      const fl = flights.get(e.inst);
      if (fl && fl.visible && !fl.landed) continue;
      if (v.melting || e.hidden || e.anim) continue;
      const s = tableSlot(i);
      const pv = v.previewMap.get(e.inst);
      if (!pv) continue;
      if (pv.over && e.labelShow !== false) { // FX18: 앞 코인들로 적이 이미 쓰러짐 — 이 코인의 피해는 필요 없다(회색 "초과")
        drawText(g, '초과', s.cx, i >= 5 ? s.y + 33 : s.y + 25, { font: 'sm', align: 'center', color: C.mauve_2, outline: PAL[0] });
        continue;
      }
      const val = pv.damage > 0 ? pv.damage : pv.block > 0 ? pv.block : pv.heal;
      if (!(val > 0)) continue;
      if (e.labelShow === false) continue;
      const lab = labels.get(e.inst);
      if (!lab) continue;
      const txt = `${Math.round(lab.shown)}`;
      const col = pv.damage > 0 ? C.orange_3 : pv.block > 0 ? C.cyan_4 : C.lime_3;
      const ty = i >= 5 ? s.y + 33 : s.y + 26;
      const letter = v.colorAssist ? (e.face === 'H' ? 'H' : e.face === 'T' ? 'T' : 'J') : '';
      drawText(g, letter ? `${letter}${txt}` : txt, s.cx, ty - (i >= 5 ? 0 : 1), { font: 'sm', align: 'center', color: col, outline: PAL[0] });
    }
  }

  // ── 손 ──
  function drawHand(g, v) {
    const { disp, clock } = v;
    const slots = layout(v);
    const order = disp.hand.map((c, i) => i).sort((a, b) => {
      const w = (i) => (disp.hand[i].inst === v.dragInst ? 3 : disp.hand[i].inst === v.selInst ? 2 : disp.hand[i].inst === v.hoverInst ? 1 : 0);
      return w(a) - w(b);
    });
    const crowded = slots.length > 1 && disp.hand.filter((c) => curseChipOf(viewOf(c))).length > 1 && (slots[1].cx - slots[0].cx) < 62;
    for (const i of order) {
      const c = disp.hand[i];
      const s = slots[i];
      const view = viewOf(c);
      const sel = c.inst === v.selInst;
      const hov = c.inst === v.hoverInst && !v.dragInst;
      const dragging = c.inst === v.dragInst;
      const optPending = v.pendingHand && v.pendingHand.has(c.inst);
      const p = posOf(c.inst, s.cx, s.cy);
      let cx = Math.round(p.x);
      let cy = Math.round(p.y);
      if (dragging && v.dragPos) { cx = v.dragPos.x; cy = v.dragPos.y; }
      const lift = sel || hov ? 2 : 0;
      const idle = !lift && !v.reduceFx && !dragging ? Math.round(Math.sin((v.t + i * 11) / 22)) : 0;
      const disabled = v.pendingHand ? !optPending : false; // 선택 대기 중에만 흐리게(던질 수 없음 상태는 없다)
      if (!dragging) drawCoinShadow(g, cx, cy + 15, lift ? 12 : 0, 0.8);
      else drawCoinShadow(g, cx, s.cy + 15, 30, 0.7);
      drawCoin(g, view, { x: cx - 16, y: cy - 16 + (dragging ? 0 : -lift) + idle, frame: 0, scale: 1, selected: sel || (optPending && Math.floor(v.t / 8) % 2 === 0), disabled, clock, aura: 'subtle', hover: hov });
      const chip = !dragging ? curseChipOf(view) : null;
      if (chip) { // D3: 타이밍 칩(색+아이콘). 이웃과 겹치면 아이콘만, 호버·선택한 코인은 라벨까지. 손에 남으면 칩은 1.5/s 로 테두리 점멸(효과 줄이기: 정적)
        const full = !crowded || hov || sel;
        const tw = full ? chipWidth(measureText, chip) : COMPACT_W;
        const bx = Math.round(cx - tw / 2);
        const by = cy - 22 - lift + idle;
        drawCurseChip(g, chip, bx, by, { drawText, measure: measureText, compact: !full, pulse: chip.timing === 'endTurnHeld' && v.endTurnWarn && !v.reduceFx && Math.floor(v.t / 20) % 2 === 0 ? 1 : 0 });
      }
      const bd = !dragging && v.badges && !v.locked && !v.pendingUi && v.showProb ? v.badges.get(c.inst) : null; // FX26: 이 코인을 던지면 터질 확률 배지
      if (bd) drawBadge(g, bd, cx, cy - 31 - lift + idle, { dim: !!disabled, strong: sel || hov });
      if (!dragging && view.jackpotText) drawText(g, '★', cx + 11, cy - 17 - lift + idle, { font: 'sm', color: C.yellow_4, shadow: true }); // FX44: 잭팟 줄이 있는 코인(툴팁에 내용)
      if (!dragging) { // 앞/뒤 두 줄 요약
        const lines = linesOf(c);
        const dim = !!disabled;
        drawFaceLine(g, lines[0], cx, cy + 19 - lift, { dim, strong: sel });
        drawFaceLine(g, lines[1], cx, cy + 31 - lift, { dim, strong: sel }); // 열기 배지(15px)가 위·아랫줄에서 겹치지 않게 줄 간격 12
      }
    }
  }

  return { update, settling, instAtSlot, spawnAt, handCenter, slotOf, leaveGhost, setLabel, hitHand, hitTable, drawTable, drawHand, pos, labels };
}
