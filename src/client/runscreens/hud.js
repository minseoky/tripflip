// 런 화면 공통 상단 HUD(체력·별빛 조각·막/층·유물 줄·소모품 3칸·주머니/설정 버튼). 값은 부드럽게 따라가며(HP 바·골드 카운트), 툴팁·유물 보기 연결.
import { drawPanel } from '../gfx/sprites.js';
import { drawText, C } from '../text.js';
import { drawSlotIcon, drawGold } from './cards.js';

export const HUD_H = 32;
const RELIC_X = 168;
const RELIC_STEP = 28;
const ITEM_X = 400;

/** 최대 몇 칸까지 유물을 그릴지(나머지는 +N). */
export const relicSlotsFit = (itemsX = ITEM_X) => Math.floor((itemsX - 6 - RELIC_X) / RELIC_STEP);

export function createRunHud(ctx, ui, { compact = false, onChange = null } = {}) {
  const run = () => ctx.state.run;
  let hpShown = run() ? run().hp : 0;
  let hpGhost = hpShown;
  let goldShown = run() ? run().gold : 0;
  let bump = 0;
  let held = false;
  let tick = 0;
  let pouchBtn = null;
  let setBtn = null;
  const fit = relicSlotsFit();

  const relicRect = (i) => ({ x: RELIC_X + i * RELIC_STEP, y: 3, w: 26, h: 26 });
  const itemRect = (i) => ({ x: ITEM_X + i * 30, y: 2, w: 28, h: 28 });

  function openPouch() { ctx.scenes.push('pouchView', { mode: 'view' }); }

  function build() {
    pouchBtn = ui.button({ x: 498, y: 3, w: 78, h: 26, label: '주머니', font: 'sm', icon: 'icon_res_pouch', hotkey: 'p', onClick: openPouch });
    setBtn = ui.button({ x: 580, y: 3, w: 52, h: 26, label: '설정', font: 'sm', onClick: () => ctx.scenes.push('settings', { returnTo: null }) });
    syncLabels();
  }

  function syncLabels() {
    const r = run();
    if (r && pouchBtn) pouchBtn.label = `주머니 ${r.pouch.cards.length}`;
  }

  /** 툴팁 재등록(씬이 `ui.clearTips()` 한 뒤 또는 런 상태가 바뀐 뒤). extra(ui) 로 씬 고유 툴팁을 더한다. */
  function refresh(extra) {
    const r = run();
    ui.clearTips();
    syncLabels();
    if (!r) return;
    ui.tipRegion({ x: 6, y: 2, w: 150, h: 14 }, [`체력 ${r.hp}/${r.maxHp}`, '0 이 되면 런이 끝나요. 휴식·이벤트로 회복해요.'], 'hud_hp');
    ui.tipRegion({ x: 6, y: 17, w: 80, h: 13 }, ['별빛 조각', '상점에서 코인·유물·서비스를 사요. 코인을 건너뛰면 조금 받아요.'], 'hud_gold');
    r.relics.slice(0, fit).forEach((id, i) => {
      const rel = ctx.content.getRelic(id);
      ui.tipRegion(relicRect(i), [rel.name, rel.text], `hud_rel${i}`);
    });
    if (r.relics.length > fit) ui.tipRegion({ x: RELIC_X + fit * RELIC_STEP - 4, y: 3, w: 30, h: 26 }, [`유물 ${r.relics.length}개 — 눌러서 모두 보기`], 'hud_relmore');
    r.items.forEach((id, i) => {
      if (!id) { ui.tipRegion(itemRect(i), ['빈 소모품 칸', '전투 중에 한 번 쓸 수 있어요.'], `hud_item${i}`); return; }
      const it = ctx.content.getItem(id);
      ui.tipRegion(itemRect(i), [it.name, it.text], `hud_item${i}`);
    });
    if (extra) extra(ui);
  }

  function update() {
    tick++;
    const r = run();
    if (!r || held) { if (bump > 0) bump--; return; }
    if (hpShown !== r.hp) hpShown += Math.sign(r.hp - hpShown) * Math.max(1, Math.floor(Math.abs(r.hp - hpShown) / 8));
    if (hpGhost > hpShown) hpGhost -= 0.4;
    else hpGhost = hpShown;
    if (goldShown !== r.gold) goldShown += Math.sign(r.gold - goldShown) * Math.max(1, Math.floor(Math.abs(r.gold - goldShown) / 6));
    if (bump > 0) bump--;
    if (pouchBtn) pouchBtn.label = `주머니 ${r.pouch.cards.length}`;
  }

  function render(g) {
    const r = run();
    if (!r) return;
    drawPanel(g, 'ui_frame_dark', -8, -8, 656, HUD_H + 8, { alpha: 0.96 });
    // HP
    const bw = 96;
    drawPanel(g, 'ui_bar_hp', 8, 6, bw, 8, { frame: 0, slice: 3 });
    const fillW = Math.max(0, Math.round(((bw - 2) * Math.round(hpShown)) / Math.max(1, r.maxHp)));
    const ghostW = Math.max(0, Math.round(((bw - 2) * Math.round(hpGhost)) / Math.max(1, r.maxHp)));
    if (ghostW > fillW) { g.fillStyle = C.orange_2; g.fillRect(9 + fillW, 7, ghostW - fillW, 6); }
    if (fillW > 0) {
      g.save();
      g.beginPath();
      g.rect(9, 7, fillW, 6);
      g.clip();
      drawPanel(g, 'ui_bar_hp', 8, 6, bw, 8, { frame: 1, slice: 3 });
      g.restore();
    }
    drawText(g, `${Math.round(hpShown)}/${r.maxHp}`, 110, 4, { font: 'sm', color: C.white, shadow: true });
    // 골드 · 막/층
    drawGold(g, Math.round(goldShown), 8, 17, { font: 'sm' });
    const floor = Math.min(r.map.rows, r.nodeId ? r.map.nodes.find((n) => n.id === r.nodeId)?.row || 0 : 0);
    const actLabel = `${r.act === 4 ? '최종막' : `${r.act}막`} ${floor}/${r.map.rows}층`;
    drawText(g, actLabel, 76, 18, { font: 'sm', color: C.mauve_2, shadow: true });
    // 유물 줄
    r.relics.slice(0, fit).forEach((id, i) => {
      const rr = relicRect(i);
      drawSlotIcon(g, 'relic', ctx.content.getRelic(id).art, rr.x, rr.y, {});
    });
    if (r.relics.length > fit) drawText(g, `+${r.relics.length - fit}`, RELIC_X + fit * RELIC_STEP + 2, 11, { font: 'sm', color: C.yellow_3, shadow: true });
    // 소모품
    r.items.forEach((id, i) => {
      const rr = itemRect(i);
      if (!id) drawSlotIcon(g, 'item', null, rr.x, rr.y, { empty: true });
      else drawSlotIcon(g, 'item', ctx.content.getItem(id).art, rr.x, rr.y);
    });
    if (bump > 0 && pouchBtn && bump % 6 < 4) {
      g.fillStyle = C.yellow_3;
      g.fillRect(pouchBtn.x - 2, pouchBtn.y - 2, pouchBtn.w + 4, 1);
      g.fillRect(pouchBtn.x - 2, pouchBtn.y + pouchBtn.h + 1, pouchBtn.w + 4, 1);
      g.fillRect(pouchBtn.x - 2, pouchBtn.y - 1, 1, pouchBtn.h + 2);
      g.fillRect(pouchBtn.x + pouchBtn.w + 1, pouchBtn.y - 1, 1, pouchBtn.h + 2);
    }
  }

  /** 유물·소모품 영역 클릭 → 유물 보기. 처리했으면 true. */
  function onPointer(ev) {
    if (ev.type !== 'pointerup' || ev.afterLongPress || ev.dragged) return false;
    if (ev.y > HUD_H) return false;
    const r = run();
    if (!r) return false;
    if (ev.x >= RELIC_X - 2 && ev.x < ITEM_X - 6) { ctx.scenes.push('relicView', { tab: 'relic' }); return true; }
    if (ev.x >= ITEM_X - 2 && ev.x < ITEM_X + 92) { ctx.scenes.push('relicView', { tab: 'item' }); return true; }
    return false;
  }

  build();
  return {
    update, render, refresh, onPointer, bumpPouch() { bump = 24; },
    /** true 면 HP·골드 표시가 현재 값을 따라가지 않고 그대로 멈춘다(토스 연출이 끝난 뒤 변화가 보이도록). */
    hold(b) { held = !!b; },
    snap() { const r = run(); if (r) { hpShown = r.hp; hpGhost = r.hp; goldShown = r.gold; } },
    pouchTarget: () => ({ x: (pouchBtn ? pouchBtn.x : 498) - 8, y: 16 }),
    relicTarget: (i) => ({ x: relicRect(Math.min(i, fit - 1)).x + 13, y: 16 }),
    itemTarget: () => ({ x: ITEM_X + 14, y: 16 }),
    syncLabels, onChange,
  };
}
