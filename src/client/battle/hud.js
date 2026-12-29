// 전투 HUD: 상단 줄(체력·방어·별빛·유물·소모품·메뉴), 트립 게이지·행운, 모조 구슬·콜·정산·더미, 정산 미리보기.
import { drawAsset, drawIcon, drawPanel } from '../gfx/sprites.js';
import { drawText, measureText, PAL, C } from '../text.js';
import { drawBar, fillEllipse, strokeRect } from './draw.js';
import { luckText } from './model.js';
import { drawRelicFrame, relicRarity } from '../gfx/relicrarity.js';
import { relicUseState, observe, drawManualFx, iconAlpha, nowMs } from '../gfx/relicfx.js';
import { relicRowLayout, drawMoreButton, actFloorLabel, runFloor } from '../gfx/relictray.js';
import {
  HUD_H, RELIC, ITEM, MENU, SPEED, GOLD, FLOORINFO, GAUGE, LUCK, MOJO, CASHOUT, CALL, DRAW_PILE, gaugeCellY, itemRect, itemsX, touchRect,
} from './geom.js';

export const HUD_H_PX = HUD_H;

/**
 * 중립 버튼(UIQ1): midnight 바탕 + mauve_1 1px 선 — 보라 ui_button 을 대신한다. state = normal|hover|pressed|disabled, accent 색이 있으면 그 색 외곽 1px(활성 강조).
 * 반환 안쪽 사각형(글자 놓을 자리)은 호출부가 안다 — 여기선 바탕만 그린다.
 */
export function drawNeutralButton(g, r, { state = 'normal', accent = null, accentAlpha = 1 } = {}) {
  const dis = state === 'disabled';
  g.globalAlpha = dis ? 0.5 : 1;
  g.fillStyle = state === 'pressed' ? PAL[0] : state === 'hover' ? PAL[2] : PAL[1];
  g.fillRect(r.x, r.y, r.w, r.h);
  strokeRect(g, r.x, r.y, r.w, r.h, state === 'hover' ? PAL[30] : PAL[29]);
  if (state === 'hover' || state === 'normal') { g.fillStyle = PAL[31]; g.globalAlpha = (dis ? 0.5 : 1) * 0.12; g.fillRect(r.x + 1, r.y + 1, r.w - 2, 1); }
  g.globalAlpha = 1;
  if (accent) { g.globalAlpha = accentAlpha; strokeRect(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, accent); g.globalAlpha = 1; }
}

const stageOfCells = (trip, safe) => (trip <= safe ? 0 : trip <= safe + 3 ? 1 : trip <= 9 ? 2 : 3);

/** 트립 게이지 칸 단계(ui_trip_cells 규칙: s0 trip<=safe, s1 safe+1..safe+3, s2 ..9, s3 >=10). */
export const cellStage = stageOfCells;

/** 유물 한 칸(줄·트레이 공용). 사용형은 gfx/relicfx 가 금색 이중 테두리·배지를 그린다(FX19). 반환 { manual, info }. */
export function drawRelicCell(g, v, id, r, hov) {
  const def = v.content.getRelic(id);
  const sealed = v.disp.sealed.includes(id);
  const info = relicUseState({ def, sealed, uses: v.real.relicUses[id] ?? 0, tableCount: v.disp.table ? v.disp.table.length : null });
  const now = nowMs();
  const ob = def.manual ? observe(`b:${id}`, info, now, { firstFlash: true, reduce: v.reduceFx }) : null;
  const shown = ob ? ob.shown : info.state;
  const pu = v.pulse.relic[id] > 0;
  drawAsset(g, 'ui_slot_relic', r.x, r.y, { frame: hov || pu ? 1 : 0 });
  drawIcon(g, def.art, r.x + 1, r.y + 1 - (pu && !v.reduceFx ? Math.round(Math.sin(v.pulse.relic[id] / 3)) : 0), { alpha: sealed ? 0.4 : iconAlpha(shown) });
  drawRelicFrame(g, r.x, r.y, relicRarity(def), { manual: !!def.manual, hov: hov || pu, alpha: sealed ? 0.5 : 1 }); // FX23
  // 자원 변화의 원인이 이 유물이면 테두리 펄스(K11)
  if (v.res && v.res.hl.relic[id] > 0 && (v.reduceFx || Math.floor(v.res.hl.relic[id] / 5) % 2 === 0)) strokeRect(g, r.x - 1, r.y - 1, 28, 28, PAL[27]);
  if (pu) { g.globalAlpha = Math.min(1, v.pulse.relic[id] / 12); g.fillStyle = PAL[28]; g.fillRect(r.x, r.y + 26, 26, 1); g.fillRect(r.x, r.y - 1, 26, 1); g.globalAlpha = 1; }
  if (def.manual) drawManualFx(g, r, { info, ob, now, hov, reduce: v.reduceFx, target: { x: 320, y: 190 } });
  return { manual: info.state === 'ready', info };
}

export function drawTopBar(g, v, hot) {
  const { disp, content } = v;
  // UIQ1: 상단 바는 P3 — midnight 0.9 뒤판 + mauve_1 선, 글자 그림자 없음(뒤판 위). 막 프레임 색은 UIQ2 가 무대 윗선으로 이미 그린다.
  g.globalAlpha = 0.9;
  g.fillStyle = PAL[1];
  g.fillRect(0, 0, 640, HUD_H);
  g.globalAlpha = 1;
  g.fillStyle = PAL[29];
  g.fillRect(0, HUD_H - 1, 640, 1);
  // 별빛 조각 · 현재 막/층 · 턴(체력은 캐릭터 머리 위 — stage.drawPlayerOverhead)
  drawIcon(g, 'icon_res_shard', GOLD.x - 2, GOLD.y - 1);
  const gold = v.run.gold + disp.goldDelta;
  drawText(g, `${gold}`, GOLD.x + 13, GOLD.y, { font: 'md', color: C.white });
  if (disp.goldDelta) drawText(g, `${disp.goldDelta > 0 ? '+' : '−'}${Math.abs(disp.goldDelta)}`, GOLD.x + 14 + measureText(`${gold}`, 'md') + 3, GOLD.y + 1, { font: 'sm', color: disp.goldDelta > 0 ? C.lime_3 : C.orange_4 });
  hot.push({ x: 4, y: 2, w: 76, h: 14, kind: 'gold' });
  const fl = actFloorLabel(v.run.act, runFloor(v.run));
  drawText(g, fl, FLOORINFO.x, FLOORINFO.y, { font: 'sm', color: C.mauve_2 });
  drawText(g, `${Math.max(1, disp.turn)}턴`, FLOORINFO.x + measureText(fl, 'sm') + 8, FLOORINFO.y, { font: 'sm', color: C.white });
  hot.push({ x: 4, y: 16, w: 80, h: 12, kind: 'floor' });
  // 유물 줄(다 안 들어가면 +N → 유물 트레이)
  const relics = disp.relics;
  const row = relicRowLayout({ count: relics.length, x0: RELIC.x, itemsX: itemsX(disp.items.length), y: RELIC.y });
  for (let i = 0; i < row.fit; i++) {
    const id = relics[i];
    const r = row.cells[i];
    const st = drawRelicCell(g, v, id, r, v.hover && v.hover.kind === 'relic' && v.hover.id === id);
    hot.push({ ...r, kind: 'relic', id, manual: st.manual });
  }
  if (row.more) {
    drawMoreButton(g, row.more, row.hidden, { active: v.relicTrayOpen });
    hot.push({ ...row.more, kind: 'relicMore' });
  }
  // 소모품
  disp.items.forEach((id, i) => {
    const r = itemRect(i, disp.items.length);
    const hov = v.hover && v.hover.kind === 'item' && v.hover.slot === i;
    const target = v.itemTargetSlot === i;
    const pu = v.pulse.item[i] > 0;
    if (id === null) { g.globalAlpha = 0.2; strokeRect(g, r.x, r.y, r.w, r.h, PAL[30]); g.globalAlpha = 1; } // UIQ1: 빈 칸 = 알파 0.2 실선(빨간 점선 상자 대신)
    else drawAsset(g, 'ui_slot_consum', r.x, r.y, { frame: hov || target || pu ? 1 : 0 });
    if (id !== null) drawIcon(g, content.getItem(id).art, r.x + 2, r.y + 2 + (hov ? -1 : 0) - (pu && !v.reduceFx ? 2 : 0));
    hot.push({ ...r, kind: 'item', slot: i, id });
  });
  // 메뉴
  const mh = v.hover && v.hover.kind === 'menu';
  drawNeutralButton(g, MENU, { state: mh ? 'hover' : 'normal' });
  g.fillStyle = mh ? C.white : C.mauve_2;
  for (let i = 0; i < 3; i++) g.fillRect(MENU.x + 9, MENU.y + 6 + i * 4, 14, 2);
  hot.push({ ...touchRect(MENU), kind: 'menu' });
  // 연출 속도(설정을 열지 않고 바로 바꾼다)
  const sh = v.hover && v.hover.kind === 'speed';
  const spd = v.speed || 1;
  drawNeutralButton(g, SPEED, { state: sh ? 'hover' : 'normal' });
  drawText(g, spd >= 3 ? '즉시' : `${spd}×`, SPEED.x + (SPEED.w >> 1), SPEED.y + 3, { font: 'sm', align: 'center', color: spd > 1 ? C.yellow_3 : C.mauve_2 });
  hot.push({ ...touchRect({ ...SPEED, y: SPEED.y + 4 }), y: SPEED.y - 3, h: 24, kind: 'speed' });
  return row;
}

/** 트립 게이지(ui_trip_gauge_bg_s4/s5 + ui_trip_cells) 와 옆 글자. */
export function drawGauge(g, v, hot) {
  const p = v.disp.player;
  const safe = Math.max(1, Math.min(12, v.effSafe));
  const bg = safe >= 5 ? 'ui_trip_gauge_bg_s5' : 'ui_trip_gauge_bg_s4';
  const assetSafe = safe >= 5 ? 5 : 4;
  const stage = cellStage(v.gaugeShown, safe);
  drawAsset(g, bg, GAUGE.x, GAUGE.y);
  const n = Math.max(0, Math.min(12, Math.floor(v.gaugeShown)));
  const pulse = v.reduceFx ? 0 : Math.sin(v.t / 9.5);
  for (let k = 0; k < n; k++) {
    const danger = k >= safe;
    const frame = (danger ? 4 : 0) + stage;
    const cy = gaugeCellY(k);
    drawAsset(g, 'ui_trip_cells', GAUGE.x + GAUGE.cellX, cy, { frame });
    if (danger && pulse > 0.3) {
      g.globalAlpha = 0.22;
      g.fillStyle = PAL[31];
      g.fillRect(GAUGE.x + GAUGE.cellX + 1, cy + 1, GAUGE.cellW - 2, 2);
      g.globalAlpha = 1;
    }
  }
  // 실제 안전선이 자산과 다르면 시안 선을 덧그린다
  if (safe !== assetSafe) {
    g.fillStyle = PAL[14];
    g.fillRect(GAUGE.x + 4, gaugeCellY(safe - 1) - 1, 18, 1);
  }
  // 다음 토스로 늘어날 칸(외곽선 점선)
  if (v.nextTrip != null && v.nextTrip > n && !v.locked) {
    const to = Math.min(12, v.nextTrip);
    for (let k = n; k < to; k++) {
      const cy = gaugeCellY(k);
      g.fillStyle = k >= safe ? PAL[9] : PAL[14];
      const on = v.reduceFx || (Math.floor(v.t / 15) % 2 === 0);
      if (on) {
        g.fillRect(GAUGE.x + GAUGE.cellX, cy, GAUGE.cellW, 1);
        g.fillRect(GAUGE.x + GAUGE.cellX, cy + GAUGE.cellH - 1, GAUGE.cellW, 1);
        g.fillRect(GAUGE.x + GAUGE.cellX, cy, 1, GAUGE.cellH);
        g.fillRect(GAUGE.x + GAUGE.cellX + GAUGE.cellW - 1, cy, 1, GAUGE.cellH);
      }
    }
  }
  // 글자: 트립 값 + 다음 토스 배드 트립 확률
  const tc = stage >= 2 ? C.magenta_3 : stage === 1 ? C.orange_3 : C.cyan_3;
  drawText(g, `트립 ${p.trip}`, 2, GAUGE.y + GAUGE.h + 3, { font: 'sm', color: tc, outline: PAL[0] });
  const pct = v.bustPct;
  const ranged = pct > 0 && v.bust && !v.bust.exact; // [FX9] 면·코인에 따라 다르면 최댓값을 "최대"로
  if (pct > 0) {
    drawText(g, ranged ? '배드 트립' : '다음 토스', 2, GAUGE.y + GAUGE.h + 14, { font: 'sm', color: C.violet_4, outline: PAL[0] });
    drawText(g, ranged ? `최대 ${pct}%` : `배드 ${pct}%`, 2, GAUGE.y + GAUGE.h + 25, { font: 'sm', color: pct >= 40 ? C.magenta_3 : C.orange_3, outline: PAL[0] });
  } else {
    drawText(g, '안전', 2, GAUGE.y + GAUGE.h + 14, { font: 'sm', color: C.lime_3, outline: PAL[0] });
  }
  hot.push({ x: 0, y: GAUGE.y, w: 40, h: GAUGE.h + 36, kind: 'gauge' });
}

/** 행운 표시(☀ 앞면 유리 / ☾ 뒷면 유리). 값 변화 시 번쩍(맥박) — reduceFx 면 정지. */
export function drawLuck(g, v, hot) {
  const L = v.luckShown;
  const pulse = v.luckPulse > 0 && !v.reduceFx ? 1 : 0;
  // 배드 바이브가 확률을 건드리는 동안: 위젯이 떨리고 마젠타 테두리가 깜빡인다(초당 3회 이하)
  const vib = v.pulse.vibe > 0 && !v.reduceFx;
  const jx = vib ? (Math.floor(v.t / 3) % 2 ? 1 : -1) : 0;
  if (vib && Math.floor(v.t / 10) % 2 === 0) {
    g.fillStyle = PAL[9];
    g.fillRect(LUCK.x - 3, LUCK.y - 4, LUCK.w + 8, 1);
    g.fillRect(LUCK.x - 3, LUCK.y + 20, LUCK.w + 8, 1);
    g.fillRect(LUCK.x - 3, LUCK.y - 4, 1, 25);
    g.fillRect(LUCK.x + LUCK.w + 4, LUCK.y - 4, 1, 25);
  }
  drawIcon(g, 'icon_res_luck', LUCK.x - 1 + jx, LUCK.y - 2 - pulse);
  const col = L > 0 ? C.orange_3 : L < 0 ? C.cyan_3 : C.mauve_2;
  drawText(g, luckText(L), LUCK.x + 13 + jx, LUCK.y - 1, { font: 'md', color: vib ? C.magenta_3 : col, outline: PAL[0] });
  // 중앙 0 기준 양방향 막대(−60..60)
  const bx = LUCK.x + jx;
  const by = LUCK.y + 13;
  const w = LUCK.w;
  g.fillStyle = PAL[0];
  g.fillRect(bx - 1, by - 1, w + 2, 7);
  g.fillStyle = PAL[3];
  g.fillRect(bx, by, w, 5);
  const half = w >> 1;
  const f = Math.max(-1, Math.min(1, L / 60));
  g.fillStyle = L >= 0 ? PAL[24] : PAL[13];
  if (L >= 0) g.fillRect(bx + half, by + 1, Math.max(L > 0 ? 1 : 0, Math.round(half * f)), 3);
  else g.fillRect(bx + half + Math.round(half * f), by + 1, Math.max(1, Math.round(half * -f)), 3);
  g.fillStyle = PAL[31];
  g.fillRect(bx + half, by - 1, 1, 7);
  hot.push({ x: 0, y: LUCK.y - 4, w: 52, h: 22, kind: 'luck' });
}

/** 모조 구슬(세로 열, 6개 넘으면 +n) · 콜 버튼 · 더미 카운트. */
export function drawBottomLeft(g, v, hot) {
  const p = v.disp.player;
  drawText(g, '모조', 8, 283, { font: 'sm', color: C.violet_4, outline: PAL[0] });
  const mj = v.mojoShown ?? p.mojo; // 늘어날 땐 한 알씩 점등(session.tickSession)
  const max = Math.max(3, mj, p.mojo);
  const shown = Math.min(6, max);
  for (let i = 0; i < shown; i++) {
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const x = MOJO.x + col * MOJO.pitch;
    const y = MOJO.y + row * MOJO.pitch;
    const on = i < mj;
    drawIcon(g, 'icon_res_mojo', x - 6, y - 6 + (on && v.mojoPulse > 0 && i === mj - 1 && !v.reduceFx ? -2 : 0), { alpha: on ? 1 : 0.28 });
  }
  if (mj > 6) drawText(g, `+${mj - 6}`, MOJO.x + MOJO.pitch + 8, MOJO.y + 14, { font: 'sm', color: C.violet_4, outline: PAL[0] });
  hot.push({ x: 2, y: 280, w: 40, h: 56, kind: 'mojo' });
  // 콜
  drawText(g, `콜 ${p.callsLeft}`, 48, 281, { font: 'sm', color: p.callsLeft > 0 ? C.yellow_3 : C.mauve_1, outline: PAL[0] });
  for (const f of ['H', 'T']) {
    const r = CALL[f];
    const dis = p.callsLeft <= 0 || v.locked;
    const sel = v.callSel === f;
    const hov = v.hover && v.hover.kind === 'call' && v.hover.face === f;
    drawPanel(g, 'ui_button', r.x, r.y + (sel ? 1 : 0), r.w, r.h, { frame: dis ? 2 : sel ? 3 : hov ? 1 : 0 });
    drawIcon(g, f === 'H' ? 'icon_face_h' : 'icon_face_t', r.x + 3, r.y + 4 + (sel ? 1 : 0), { alpha: dis ? 0.4 : 1 });
    drawText(g, f === 'H' ? '앞' : '뒤', r.x + 17, r.y + 5 + (sel ? 1 : 0), { font: 'sm', color: dis ? C.mauve_1 : f === 'H' ? C.orange_3 : C.cyan_3, shadow: !dis });
    if (sel) {
      g.fillStyle = PAL[27];
      g.fillRect(r.x - 1, r.y - 1, r.w + 2, 1);
      g.fillRect(r.x - 1, r.y + r.h + 1, r.w + 2, 1);
      g.fillRect(r.x - 1, r.y, 1, r.h + 1);
      g.fillRect(r.x + r.w, r.y, 1, r.h + 1);
    }
    hot.push({ ...touchRect(r, 36), kind: 'call', face: f });
  }
  // 더미
  // S1: 더미(뽑기·버림·소멸) 숫자는 전투 HUD 에서 숨긴다 — 주머니 버튼 하나만 두고, 장수는 주머니 화면에서 본다
  const r = DRAW_PILE;
  const hov = v.hover && v.hover.kind === 'pile';
  drawPanel(g, 'ui_badge_pill', r.x, r.y, r.w, r.h, { frame: hov ? 1 : 0, slice: 5 });
  drawIcon(g, 'icon_res_pouch', r.x + 3, r.y + 2);
  drawText(g, '주머니', r.x + r.w - 5, r.y + 3, { font: 'sm', align: 'right', color: C.white });
  hot.push({ ...touchRect(r, 36), kind: 'pile', pile: 'draw' });
}

/** 정산 버튼 + 예상 피해/방어/회복 + 배수. */
export function drawCashout(g, v, hot) {
  const r = CASHOUT;
  const empty = v.disp.table.length === 0;
  const dis = v.locked || v.pendingUi;
  const hov = v.hover && v.hover.kind === 'cashout';
  const press = v.pressKind === 'cashout' && hov;
  drawPanel(g, 'ui_button', r.x, r.y + (press ? 1 : hov && !dis ? -1 : 0), r.w, r.h, { frame: dis ? 2 : press ? 3 : hov ? 1 : 0 });
  const label = empty ? '턴 종료' : '정산';
  drawText(g, label, r.x + (r.w >> 1), r.y + 8 + (press ? 1 : 0), { font: 'md', align: 'center', color: dis ? C.mauve_1 : C.yellow_4, shadow: !dis });
  if (!dis && !empty && !v.reduceFx) {
    const cyc = [9, 24, 27, 17, 13, 20];
    const k = Math.floor(v.t / 10);
    const tw = measureText(label, 'md');
    const x0 = r.x + (r.w >> 1) - (tw >> 1);
    for (let i = 0; i < tw; i += 4) { g.fillStyle = PAL[cyc[((i >> 2) + k) % 6]]; g.fillRect(x0 + i, r.y + 21, Math.min(4, tw - i), 1); }
  }
  hot.push({ ...touchRect(r), kind: 'cashout' });
  // 예상
  const pv = v.previewShown;
  const lines = [];
  if (!empty) {
    if (pv.damage > 0) lines.push([`피해 ${Math.round(pv.damage)}`, C.orange_3]);
    if (pv.block > 0) lines.push([`방어 ${Math.round(pv.block)}`, C.cyan_3]);
    if (pv.heal > 0) lines.push([`회복 ${Math.round(pv.heal)}`, C.lime_3]);
  }
  const mult = v.mult;
  let y = r.y - 12 - lines.length * 12;
  if (!empty) {
    const mcol = mult >= 1.5 ? C.magenta_3 : mult >= 1.3 ? C.orange_3 : C.mauve_2;
    drawText(g, `배수 ×${mult.toFixed(1)}`, r.x + r.w, y - 12, { font: 'sm', align: 'right', color: mcol, outline: PAL[0] });
  }
  for (const [txt, col] of lines) {
    drawText(g, txt, r.x + r.w, y, { font: 'md', align: 'right', color: col, outline: PAL[0] });
    y += 12;
  }
}

export { fillEllipse };
