// 런 화면 공통 상단 HUD(체력·별빛 조각·막/층·유물 줄·소모품 3칸·주머니/설정 버튼). 값은 부드럽게 따라가며(HP 바·골드 카운트), 툴팁·유물 보기 연결.
import { drawPanel } from '../gfx/sprites.js';
import { drawText, measureText, C } from '../text.js';
import { drawSlotIcon } from './cards.js';
import { drawIcon } from '../gfx/sprites.js';
import { relicRowLayout, drawMoreButton, createRelicTray, actFloorLabel, runFloor } from '../gfx/relictray.js';
import { relicUseState, useTipLines } from '../gfx/relicfx.js';
import { relicTitle } from '../gfx/relicrarity.js';
import { drawLinesTip } from '../battle/tips.js';

export const HUD_H = 32;
const RELIC_X = 84;
const ITEM_X = 480;
const ITEM_STEP = 29;
const POUCH_X = 569;
/** 소모품 줄 시작 x: 주머니 버튼 왼쪽 4px 여백에 오른쪽 정렬(3칸까지는 기존 ITEM_X 유지). n = 칸 수. */
export const runItemsX = (n = 3) => Math.min(ITEM_X, POUCH_X - 4 - (n * ITEM_STEP - 1));
/** i 번째 소모품 칸(n 칸 기준). */
export const runItemRect = (i, n = 3) => ({ x: runItemsX(n) + i * ITEM_STEP, y: 2, w: 28, h: 28 });
const BAR_W = 72;

/** 유물 줄 배치(count 개). 다 안 들어가면 +N 버튼 칸을 빼고 나머지만 보인다. */
export const runRelicRow = (count, n = 3) => relicRowLayout({ count, x0: RELIC_X, itemsX: runItemsX(n), y: 3 });
/** 최대 몇 칸까지 유물을 그릴지(나머지는 +N). */
export const relicSlotsFit = (count = 99, n = 3) => runRelicRow(count, n).fit;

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
  let relicHold = 0; // FX55: 날아 들어오는 중인 유물 수 — 도착할 때까지 줄에 그리지 않는다
  let relicFlash = { i: -1, k: 0 };
  const nItems = () => (run() ? run().items.length : 3);
  const rowNow = () => runRelicRow(run() ? Math.max(0, run().relics.length - relicHold) : 0, nItems());
  const itemRect = (i) => runItemRect(i, nItems());
  const tray = createRelicTray({
    getIds: () => (run() ? run().relics : []), artOf: (id) => ctx.content.getRelic(id).art, top: HUD_H, anchorX: RELIC_X - 4,
    defOf: (id) => ctx.content.getRelic(id),
    drawTip: (g, id, rect) => { const d = ctx.content.getRelic(id); drawLinesTip(g, [...useTipLines(relicUseState({ def: d, outside: true })), { text: relicTitle(d), color: C.yellow_3, font: 'md' }, { text: d.text, color: C.white }], rect, 'right'); },
    onCell: (id, i) => { tray.close(); ctx.scenes.push('relicView', { tab: 'relic', select: i }); },
  });

  function openPouch() { ctx.scenes.push('pouchView', { mode: 'view' }); }

  function build() {
    pouchBtn = ui.button({ x: POUCH_X, y: 3, w: 36, h: 26, label: '주머니', shortLabel: '0', font: 'sm', icon: 'icon_res_pouch', hotkey: 'p', onClick: openPouch });
    setBtn = ui.button({ x: 607, y: 3, w: 29, h: 26, label: '설정', font: 'sm', onClick: () => ctx.scenes.push('settings', { returnTo: null }) });
    syncLabels();
  }

  function syncLabels() {
    const r = run();
    if (r && pouchBtn) { pouchBtn.label = `주머니 ${r.pouch.cards.length}`; pouchBtn.shortLabel = `${r.pouch.cards.length}`; }
  }

  /** 툴팁 재등록(씬이 `ui.clearTips()` 한 뒤 또는 런 상태가 바뀐 뒤). extra(ui) 로 씬 고유 툴팁을 더한다. */
  function refresh(extra) {
    const r = run();
    ui.clearTips();
    syncLabels();
    if (!r) return;
    const goldW = 14 + measureText(String(r.gold), 'sm');
    ui.tipRegion({ x: 4, y: 2, w: 78, h: 14 }, [`체력 ${r.hp}/${r.maxHp}`, '0 이 되면 런이 끝나요. 휴식·이벤트로 회복해요.'], 'hud_hp');
    ui.tipRegion({ x: 4, y: 17, w: goldW + 6, h: 13 }, ['별빛 조각', `상점에서 써요. 보상 코인을 건너뛰면 +${5 + ((r.modifiers && r.modifiers.skipGoldBonus) || 0)}.`], 'hud_gold');
    ui.tipRegion({ x: 4 + goldW + 6, y: 17, w: 76 - goldW - 4, h: 13 }, [`${r.act >= 4 ? '최종막' : `${r.act}막`} ${Math.max(1, runFloor(r))}/${r.map.rows}층`, '맨 위 층의 보스를 쓰러뜨리면 다음 막으로 가요.'], 'hud_floor');
    const row = rowNow();
    row.cells.forEach((rr, i) => {
      const rel = ctx.content.getRelic(r.relics[i]);
      ui.tipRegion(rr, [rel.name, rel.text, ...(rel.manual ? [`사용형 유물 · 전투 중 클릭해서 사용(전투당 ${rel.manual.perCombat}회)`] : [])], `hud_rel${i}`);
    });
    ui.tipRegion({ x: pouchBtn.x, y: pouchBtn.y, w: pouchBtn.w, h: pouchBtn.h }, ['주머니', `가진 코인 ${r.pouch.cards.length}장. 눌러서 확인해요(P).`], 'hud_pouch');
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
    if (pouchBtn) { pouchBtn.label = `주머니 ${r.pouch.cards.length}`; pouchBtn.shortLabel = `${r.pouch.cards.length}`; }
  }

  function render(g) {
    const r = run();
    if (!r) return;
    drawPanel(g, 'ui_frame_dark', -8, -8, 656, HUD_H + 8, { alpha: 0.96 });
    // HP(작은 막대 안에 숫자)
    const bw = BAR_W;
    drawPanel(g, 'ui_bar_hp', 6, 4, bw, 10, { frame: 0, slice: 3 });
    const fillW = Math.max(0, Math.round(((bw - 2) * Math.round(hpShown)) / Math.max(1, r.maxHp)));
    const ghostW = Math.max(0, Math.round(((bw - 2) * Math.round(hpGhost)) / Math.max(1, r.maxHp)));
    if (ghostW > fillW) { g.fillStyle = C.orange_2; g.fillRect(7 + fillW, 5, ghostW - fillW, 8); }
    if (fillW > 0) {
      g.save();
      g.beginPath();
      g.rect(7, 5, fillW, 8);
      g.clip();
      drawPanel(g, 'ui_bar_hp', 6, 4, bw, 10, { frame: 1, slice: 3 });
      g.restore();
    }
    drawText(g, `${Math.round(hpShown)}/${r.maxHp}`, 6 + (bw >> 1), 4, { font: 'sm', align: 'center', color: C.white, outline: C.void });
    // 별빛 조각 · 막/층
    const gtxt = String(Math.round(goldShown));
    drawIcon(g, 'icon_res_shard', 5, 16);
    drawText(g, gtxt, 19, 18, { font: 'sm', color: C.yellow_3, shadow: true });
    drawText(g, actFloorLabel(r.act, runFloor(r)), 6 + 14 + measureText(gtxt, 'sm') + 6, 18, { font: 'sm', color: C.mauve_2, shadow: true });
    // 유물 줄(넘치면 +N → 트레이)
    const row = rowNow();
    row.cells.forEach((rr, i) => { const d = ctx.content.getRelic(r.relics[i]); drawSlotIcon(g, 'relic', d.art, rr.x, rr.y, { def: d }); });
    tray.sync(row, RELIC_X - 4);
    if (row.more) drawMoreButton(g, row.more, row.hidden, { active: tray.isOpen() });
    if (relicFlash.k > 0) { // FX55: 도착한 칸 반짝(T1) — 줄 밖이면 +N 칸
      const fr = relicFlash.i < row.cells.length ? row.cells[relicFlash.i] : row.more;
      if (fr) { g.globalAlpha = Math.min(1, relicFlash.k); g.fillStyle = C.yellow_3; g.fillRect(fr.x - 1, fr.y - 1, fr.w + 2, 1); g.fillRect(fr.x - 1, fr.y + fr.h, fr.w + 2, 1); g.fillRect(fr.x - 1, fr.y, 1, fr.h); g.fillRect(fr.x + fr.w, fr.y, 1, fr.h); g.globalAlpha = 1; }
    }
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

  /** 유물 트레이가 열려 있으면 입력을 모두 소비한다. 유물·소모품 영역 클릭 → 유물 보기. 처리했으면 true. */
  function onPointer(ev) {
    if (tray.onInput(ev)) return true;
    if (ev.type !== 'pointerup' || ev.afterLongPress || ev.dragged) return false;
    if (ev.y > HUD_H) return false;
    const r = run();
    if (!r) return false;
    const ix = runItemsX(nItems());
    if (ev.x >= RELIC_X - 2 && ev.x < ix - 6) { ctx.scenes.push('relicView', { tab: 'relic' }); return true; }
    if (ev.x >= ix - 2 && ev.x < ix + nItems() * ITEM_STEP + 2) { ctx.scenes.push('relicView', { tab: 'item' }); return true; }
    return false;
  }

  build();
  return {
    update, render, refresh, onPointer, bumpPouch() { bump = 24; },
    /** true 면 HP·골드 표시가 현재 값을 따라가지 않고 그대로 멈춘다(토스 연출이 끝난 뒤 변화가 보이도록). */
    hold(b) { held = !!b; },
    snap() { const r = run(); if (r) { hpShown = r.hp; hpGhost = r.hp; goldShown = r.gold; } },
    pouchTarget: () => ({ x: (pouchBtn ? pouchBtn.x : 569) + 6, y: 16 }),
    /** i 번째(0부터) 유물이 들어갈 자리 — 줄 밖이면 +N 버튼. 아직 안 받은 유물이면 받은 뒤 개수 기준. */
    relicTarget: (i) => {
      const row = runRelicRow(Math.max(i + 1, run() ? run().relics.length : 0), nItems());
      const c = i < row.fit ? row.cells[i] : row.more;
      return { x: c.x + (c.w >> 1), y: 16 };
    },
    /** 오버레이(트레이)는 화면 컨텐츠 맨 위에 그린다. 씬 render 끝에서 호출. */
    /** FX55: 날아 들어오는 유물 n 개를 줄에서 숨긴다(0 이면 해제). */
    holdRelics(n) { relicHold = Math.max(0, n | 0); },
    /** FX55: i 번째 칸 반짝 강도 k(0~1, 0 이면 끔). */
    flashRelic(i, k) { relicFlash = { i, k }; },
    renderTray: (g) => tray.render(g),
    trayOpen: () => tray.isOpen(),
    closeTray: () => tray.close(),
    itemTarget: () => ({ x: runItemsX(nItems()) + 14, y: 16 }),
    syncLabels, onChange,
  };
}
