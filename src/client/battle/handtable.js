// 손패·테이블 그리기와 히트 영역. 손패 코인은 목표 슬롯으로 부드럽게 미끄러지고(정수 좌표), 테이블 코인은 착지 프레임 그대로 정지한다.
import { drawAsset, drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawCoin, drawCoinShadow, pxEllipse } from '../gfx/coins.js';
import { drawText, measureText, PAL, C } from '../text.js';
import { REST_FRAME } from '../tosscinema.js';
import { spinOpts } from '../coinrender.js';
import { rainbowIndex } from '../palettecycle.js';
import { tableSlot, TABLE_PANEL, handSlots, inRect } from './geom.js';
import { pxLine, FACE_COL } from './draw.js';

const STREAK_COL = [PAL[14], PAL[14], PAL[14], PAL[18], PAL[28], PAL[10], PAL[31], PAL[31]];

const disabled0 = (info, v) => !info.ok && !v.locked;

/** 테이블 코인 애니메이션 프레임: 플립(표 프레임 열) / 리토스(회전 후 결과 면에서 멈춤). */
function tableAnimFrame(e) {
  const a = e.anim;
  if (a.hop && a.t >= a.frames.length - 1) return a.end;
  return a.frames[Math.min(a.t, a.frames.length - 1)];
}

export function createHandTable({ ctx, content, viewOf }) {
  const pos = new Map(); // inst → {x, y} 현재 중심
  const labels = new Map(); // inst → {shown, target, left}
  let ghostSlot = null;
  // 손패 칸 고정(DY-10): 던져서 코인이 빠져도 남은 코인은 제자리에 두고, 새 코인이 들어올 때(턴 시작·드로우)만 다시 모아 정렬한다.
  let slotMap = new Map(); // inst → 칸 번호
  let slotN = 0;

  /** disp.hand 와 같은 순서의 칸 배열. */
  function layout(v) {
    const hand = v.disp.hand;
    if (!hand.length || hand.some((c) => !slotMap.has(c.inst))) {
      slotMap = new Map(hand.map((c, i) => [c.inst, i]));
      slotN = hand.length;
    }
    const all = handSlots(slotN || 1);
    return hand.map((c) => all[slotMap.get(c.inst)]);
  }

  /** 손패 코인의 표시 중심(부드러운 이동 반영). */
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
    // 판돈 숫자 목표값(카운트업은 8틱): 정산 미리보기 기준
    for (const e of v.disp.table) {
      const pv = v.previewMap.get(e.inst);
      if (!pv || e.miss || e.hidden || e.labelShow === false) continue;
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

  /** 새로 뽑힌 코인을 시작 위치(뽑기 더미)에 놓는다. */
  function spawnAt(inst, x, y) { pos.set(inst, { x, y }); }
  /** 손패 칸 고정(DY-10) 때문에 현재 장수 n 의 i 번째가 아니라 이 칸·칸 수가 실제 위치다(튜토리얼 스포트라이트용). */
  function slotOf(inst) { return slotMap.has(inst) ? { i: slotMap.get(inst), n: slotN || 1 } : null; }
  function handCenter(inst, i, n) { const s = handSlots(n)[i]; const p = pos.get(inst); return p ? { x: Math.round(p.x), y: Math.round(p.y) } : { x: s.cx, y: s.cy }; }
  function leaveGhost(x, y) { ghostSlot = { x, y, t: 16 }; }
  function setLabel(inst, target, ticks = 8) {
    const l = labels.get(inst);
    if (!l) labels.set(inst, { shown: 0, target, left: ticks });
    else if (l.target !== target) { l.target = target; l.left = ticks; }
  }

  // ── 히트 테스트 ──
  function hitHand(v, x, y) {
    const slots = layout(v);
    for (let i = v.disp.hand.length - 1; i >= 0; i--) {
      const c = v.disp.hand[i];
      const s = slots[i];
      const p = pos.get(c.inst);
      const cx = p ? Math.round(p.x) : s.cx;
      const cy = p ? Math.round(p.y) : s.cy;
      // 손패 슬롯 기준(40×44, 충돌 시 앞 코인 우선)
      if (inRect({ x: s.hit.x, y: s.hit.y, w: s.hit.w, h: s.hit.h }, x, y) || inRect({ x: cx - 16, y: cy - 18, w: 32, h: 34 }, x, y)) return i;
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

  // ── 테이블 ──
  function drawTable(g, v) {
    const { disp, clock, flights } = v;
    const r = TABLE_PANEL;
    if (ghostSlot) {
      g.globalAlpha = ghostSlot.t / 16;
      drawAsset(g, 'ui_coin_slot', ghostSlot.x - 16, ghostSlot.y - 16);
      g.globalAlpha = 1;
    }
    // 판(천)
    g.globalAlpha = 0.62;
    drawPanel(g, 'ui_frame_dark', r.x, r.y, r.w, r.h);
    g.globalAlpha = 1;
    const n = disp.table.length;
    for (let i = 0; i < 10; i++) {
      const s = tableSlot(i);
      const on = i === n && v.selReady;
      drawAsset(g, 'ui_coin_slot', s.x, s.y, { alpha: i < n ? 0.25 : on ? 1 : 0.55 });
      if (on && (v.reduceFx || Math.floor(v.t / 20) % 2 === 0)) {
        g.fillStyle = PAL[27];
        g.fillRect(s.x + 6, s.y + 29, 20, 1);
      }
    }
    // 공명 선(코인 아래)
    for (let i = 1; i < n; i++) {
      const e = disp.table[i];
      if (!(e.streakAt >= 2) || !e.resOn) continue;
      const a = tableSlot(i - 1);
      const b = tableSlot(i);
      const col = STREAK_COL[Math.min(7, e.streakAt)];
      const flick = v.reduceFx ? 0 : (Math.floor(v.t / 4) + i) % 2;
      pxLine(g, a.cx, a.cy + flick, b.cx, b.cy + flick, col);
      if (v.res && v.res.hl.coin[e.inst] > 0) { pxLine(g, a.cx, a.cy - 1, b.cx, b.cy - 1, PAL[31]); pxLine(g, a.cx, a.cy + 2, b.cx, b.cy + 2, col); } // 공명 보상의 원인 선 강조(K11)
      if (!flick) pxLine(g, a.cx, a.cy + 1, b.cx, b.cy + 1, PAL[3]);
    }
    // 코인
    for (let i = 0; i < n; i++) {
      const e = disp.table[i];
      const fl = flights.get(e.inst);
      if (fl && fl.visible) continue; // 비행 중이면 비행 객체가 그린다
      if (e.hidden) continue; // 정산 중 날아간 코인
      const s = tableSlot(i);
      const view = viewOf(e);
      const frame = e.anim ? tableAnimFrame(e) : REST_FRAME[e.face];
      const hop = e.anim && e.anim.hop ? Math.round(e.anim.hop * 4 * (e.anim.t / 12) * (1 - e.anim.t / 12)) : 0;
      const rise = e.appear > 0 ? e.appear : 0;
      const opt = v.pendingOpts && v.pendingOpts.has(e.inst);
      const dim = v.pendingOpts && !opt;
      if (v.melting) continue;
      drawCoinShadow(g, s.cx, s.cy + 14, hop, 1);
      drawCoin(g, view, { x: s.x, y: s.y - (opt ? 2 : 0) - hop - rise, frame, clock, selected: false, disabled: dim, alpha: e.miss ? 0.55 : rise ? 1 - rise / 10 : 1, aura: e.anim || rise ? false : 'subtle' });
      if (e.face === 'E' && !e.anim) {
        // 세워진 코인: 무지개 후광(색만 천천히 돈다)
        for (let k = 0; k < 3; k++) pxEllipse(g, s.cx, s.cy, 5 + k * 2, 15 + (k === 2 ? 1 : 0), PAL[rainbowIndex(ctx.cycle.cycles, clock, k * 2)]);
      }
      if (!e.anim) coinMarks(g, v, e, s, i);
      if (e.pulse > 0) pxEllipse(g, s.cx, s.cy, 17, 15, STREAK_COL[Math.min(7, e.streakAt || 2)]);
      if (v.res && v.res.hl.coin[e.inst] > 0 && (v.reduceFx || Math.floor(v.res.hl.coin[e.inst] / 5) % 2 === 0)) { pxEllipse(g, s.cx, s.cy, 18, 17, PAL[27]); pxEllipse(g, s.cx, s.cy, 19, 18, PAL[27]); } // 원인 코인 테두리 펄스(K11)
      if (opt) {
        const k = v.reduceFx ? 1 : 0.5 + 0.5 * Math.sin(v.t / 6);
        g.globalAlpha = 0.5 + 0.5 * k;
        pxEllipse(g, s.cx, s.cy - 2, 18, 17, PAL[27]);
        pxEllipse(g, s.cx, s.cy - 2, 19, 18, PAL[27]);
        g.globalAlpha = 1;
      }
    }
    // 판돈 숫자
    for (let i = 0; i < n; i++) {
      const e = disp.table[i];
      const fl = flights.get(e.inst);
      if (fl && fl.visible && !fl.landed) continue;
      if (v.melting || e.hidden || e.anim) continue;
      const s = tableSlot(i);
      const pv = v.previewMap.get(e.inst);
      if (!pv || e.miss) continue;
      const val = pv.damage > 0 ? pv.damage : pv.block > 0 ? pv.block : pv.heal;
      if (!(val > 0)) continue;
      if (e.labelShow === false) continue;
      const lab = labels.get(e.inst);
      if (!lab) continue;
      const txt = `${Math.round(lab.shown)}`;
      const col = pv.damage > 0 ? C.orange_3 : pv.block > 0 ? C.cyan_4 : C.lime_3;
      const w = measureText(txt, 'sm');
      const ty = i >= 5 ? s.y + 33 : s.y + 26;
      const letter = v.colorAssist ? (e.face === 'H' ? 'H' : e.face === 'T' ? 'T' : 'E') : '';
      const full = letter ? `${letter}${txt}` : txt;
      void w;
      drawText(g, full, s.cx, ty - (i >= 5 ? 0 : 1), { font: 'sm', align: 'center', color: col, outline: PAL[0] });
    }
  }

  /** 테이블 코인 위 표식: 콜 적중 금테 / 미스 회색 X / 콜 아이콘 / 푸시 표시. */
  function coinMarks(g, v, e, s, i) {
    void i;
    if (e.called && e.callShown !== false) {
      if (e.hit === true) {
        pxEllipse(g, s.cx, s.cy, 17, 16, PAL[27]);
        pxEllipse(g, s.cx, s.cy, 18, 17, PAL[26]);
      } else if (e.miss) {
        g.fillStyle = PAL[30];
        for (let k = -9; k <= 9; k++) { g.fillRect(s.cx + k, s.cy + k, 2, 2); g.fillRect(s.cx + k, s.cy - k, 2, 2); }
        g.fillStyle = PAL[0];
        for (let k = -9; k <= 9; k++) { g.fillRect(s.cx + k + 2, s.cy + k + 1, 1, 1); }
      }
    }
    if (e.called) drawIcon(g, e.called === 'H' ? 'icon_face_h' : 'icon_face_t', s.x - 4, s.y - 6, { alpha: e.hit === null ? 0.7 : 1 });
    if (e.pushed) {
      g.fillStyle = PAL[28];
      g.fillRect(s.x + 24, s.y + 1, 2, 4);
      g.fillRect(s.x + 24, s.y + 6, 2, 2);
    }
    if (e.streakAt >= 2 && e.resOn) drawText(g, `×${e.streakAt}`, s.x + 28, s.y - 8, { font: 'sm', color: STREAK_COL[Math.min(7, e.streakAt)], outline: PAL[0] });
  }

  // ── 손패 ──
  function drawHand(g, v) {
    const { disp, clock } = v;
    const n = disp.hand.length;
    const slots = layout(v);
    const order = disp.hand.map((c, i) => i).sort((a, b) => {
      const w = (i) => (disp.hand[i].inst === v.dragInst ? 3 : disp.hand[i].inst === v.selInst ? 2 : disp.hand[i].inst === v.hoverInst ? 1 : 0);
      return w(a) - w(b);
    });
    for (const i of order) {
      const c = disp.hand[i];
      const s = slots[i];
      const info = v.handInfo(c.inst);
      const view = viewOf(c);
      const sel = c.inst === v.selInst;
      const hov = c.inst === v.hoverInst && !v.dragInst;
      const dragging = c.inst === v.dragInst;
      const optPending = v.pendingHand && v.pendingHand.has(c.inst);
      let p = posOf(c.inst, s.cx, s.cy);
      let cx = Math.round(p.x);
      let cy = Math.round(p.y);
      let scale = 1;
      if (dragging && v.dragPos) { cx = v.dragPos.x; cy = v.dragPos.y; scale = v.dragArmed ? 1 : 1; }
      const lift = sel || hov ? 2 : 0;
      const idle = !lift && !v.reduceFx && !dragging && !disabled0(info, v) ? Math.round(Math.sin((v.t + i * 11) / 22)) : 0;
      const disabled = v.locked ? false : v.pendingHand ? !optPending : !info.ok;
      if (!dragging) drawCoinShadow(g, cx, cy + 15, lift ? 12 : 0, 0.8);
      else drawCoinShadow(g, cx, s.cy + 15, 30, 0.7);
      drawCoin(g, view, { x: cx - 16 * scale, y: cy - 16 * scale + (dragging ? 0 : -lift) + idle, ...(hov ? spinOpts(v.t, v.reduceFx) : { frame: 0 }), scale, selected: sel || (optPending && Math.floor(v.t / 8) % 2 === 0), disabled, clock, aura: 'subtle', hover: hov });
      // S1: 던질 수 없는(회색) 코인에는 막힘 아이콘 — 모조 구슬에 사선
      if (disabled && !dragging && !v.pendingHand && !v.locked) {
        const ix = cx - 15;
        const iy = cy - 17 - lift;
        drawIcon(g, 'icon_res_mojo', ix, iy, { alpha: 0.9 });
        g.fillStyle = PAL[0]; for (let k = 0; k < 12; k++) g.fillRect(ix + k + 1, iy + 12 - k, 2, 2);
        g.fillStyle = PAL[28]; for (let k = 0; k < 12; k++) g.fillRect(ix + k, iy + 12 - k, 2, 2);
      }
      // 비용 배지
      if (!dragging) {
        const bx = cx + 5;
        const by = cy + 4 - lift;
        const cost = info.cost ?? view.cost;
        g.fillStyle = PAL[0];
        g.fillRect(bx, by, 12, 12);
        g.fillStyle = cost === 0 ? PAL[17] : disabled ? PAL[29] : PAL[28];
        g.fillRect(bx + 1, by + 1, 10, 10);
        drawText(g, `${cost}`, bx + 6, by + 2, { font: 'sm', align: 'center', color: PAL[0] });
        if (v.showProb && info.pH != null) {
          drawText(g, `${info.pH}%`, cx, cy + 19, { font: 'sm', align: 'center', color: disabled ? C.mauve_1 : info.pH >= 50 ? C.orange_3 : C.cyan_3, outline: PAL[0] });
        }
        // 푸시 코인: 선택·호버한 코인 위에만 작은 ▼ 표시(전체 안내 배지는 아래에서 한 번)
        if (info.mode === 'push' && !disabled && (sel || hov)) {
          g.fillStyle = PAL[28];
          for (let k = 0; k < 4; k++) g.fillRect(cx - 3 + k, cy - 24 - lift + k, 7 - k * 2, 1);
        }
      }
    }
    // "한 번 더?" 배지 — 푸시로 던지는 중임을 손패 위에 한 번만(1Hz 깜빡임, 효과 줄이기 시 정지)
    const pushing = disp.hand.length && !v.locked && !v.pendingHand && disp.hand.some((c) => { const i = v.handInfo(c.inst); return i.ok && i.mode === 'push'; });
    if (pushing && slots.length && (v.reduceFx || Math.floor(v.t / 30) % 2 === 0)) {
      const mid = Math.round((slots[0].cx + slots[slots.length - 1].cx) / 2);
      drawPanel(g, 'ui_badge_pill', mid - 36, 254, 72, 16, { frame: 1, slice: 5 });
      drawText(g, '한 번 더? (푸시)', mid, 257, { font: 'sm', align: 'center', color: C.yellow_4 });
    }
  }

  return { update, spawnAt, handCenter, slotOf, leaveGhost, setLabel, hitHand, hitTable, drawTable, drawHand, pos, labels, FACE_COL };
}
