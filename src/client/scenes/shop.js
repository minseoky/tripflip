// 상점(SCR_shop): 문어 딜러(초상·idle·타이핑 대사) · 코인 5·유물 2·소모품 3 진열(가격·구매 불가 회색·품절) · 서비스 4(제거/강화/합성/리포지 — 대상은 주머니 격자 pick 모드).
import { spinOpts } from '../coinrender.js';
import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { upgradableFaces, mergeCandidates, transformCandidates } from '../../shared/pouch.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { createPendingFlow } from '../runscreens/pending.js';
import { drawCoinCard, drawGold, drawSlotIcon, drawFaceLines, rarityColor, rarityLabel, dimRect } from '../runscreens/cards.js';
import { drawUseChip } from '../gfx/relicfx.js';
import { splitRelicText } from '../runscreens/model.js';
import { startCoach } from '../tutorial/run_coach.js';
import { tagText } from '../tags.js';
import { coinSubline } from '../gfx/coinfaces.js';
import { drawKeywordText, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';

const SERVICES = [
  { id: 'remove', label: '코인 제거', text: ['주머니에서 코인 한 장을 영구히 없애요.', '제거할수록 다음엔 더 비싸져요. (이번 상점에서는 한 번만)'] },
  { id: 'upgrade', label: '면 강화', text: ['코인 한 면을 강화해요(▲). 앞면/뒷면 중 하나를 골라요.', '양면을 강화하려면 두 번 받으세요.'] },
]; // S1: 서비스는 제거·강화 2종만(합성·리포지 UI 는 숨김 — 엔진 op buyMerge·buyReforge 는 그대로)

export function createShopScene(ctx) {
  let ui = null;
  let hud = null;
  let pending = null;
  let coach = null;
  let t = 0;
  let say = { text: '', shown: 0, born: 0 };
  let lines = null;
  let talkCount = 0;
  let sel = null; // 터치 첫 탭 선택
  let lastHoverKey = null;
  let lastBrowse = -999;
  let svcAction = null;
  let flyers = [];
  let leaving = 0;
  let hoverKey = null;
  let svcBtns = [];

  const run = () => ctx.state.run;
  let lastShop = null;
  const shop = () => { const s = run().shop; if (s) lastShop = s; return lastShop; };
  const gold = () => run().gold;

  /** 호버 중인 칸 종류(coin/relic/item/svc-remove…). 딜러가 엉뚱한 칸 얘기를 하지 않게 browse 대사를 거른다(HW-22). */
  function hoverKind(key) {
    if (!key) return null;
    const [k, i] = key.split(':');
    return k === 'svc' ? `svc-${SERVICES[Number(i)] ? SERVICES[Number(i)].id : ''}` : k;
  }
  const BROWSE_TOPIC = { coin: /앞면|뒷면|희귀/, relic: /유물/, item: /캔디/, 'svc-remove': /제거/, 'svc-reforge': /리포지/ };
  const ANY_TOPIC = Object.values(BROWSE_TOPIC);

  function speak(kind, about = null) {
    let arr = (lines && lines[kind]) || [];
    if (kind === 'browse' && about) {
      const mine = BROWSE_TOPIC[about];
      arr = arr.filter((l) => (mine && mine.test(l)) || !ANY_TOPIC.some((re) => re.test(l)));
    }
    if (!arr.length) return;
    talkCount++;
    const txt = arr[(run().stats.floors * 3 + talkCount * 5 + (run().seed.length % 7)) % arr.length];
    say = { text: txt, shown: 0, born: t, kind, about };
  }

  function slotKey(kind, i) { return `${kind}:${i}`; }

  function serviceInfo(id) {
    const r = run();
    const sh = shop();
    const price = id === 'remove' ? sh.removeCost : sh.services[id];
    let why = '';
    let targets = null;
    if (id === 'remove') {
      if (sh.removeUsed) why = '이번 상점에서는 이미 제거했어요';
      else targets = r.pouch.cards.map((c) => c.inst);
    } else if (id === 'upgrade') targets = upgradableFaces(ctx.content, r.pouch);
    else if (id === 'merge') targets = mergeCandidates(ctx.content, r.pouch);
    else targets = r.pouch.cards.filter((c) => transformCandidates(ctx.content, c.id, { speciesId: r.speciesId, unlockedCoins: r.unlocks.coins }).length);
    if (!why && (!targets || !targets.length)) why = id === 'merge' ? '합성할 같은 코인 두 장이 없어요' : '대상이 될 코인이 없어요';
    if (!why && price > r.gold) why = '별빛 조각이 모자라요';
    return { price, why, targets };
  }

  function openService(id) {
    const info = serviceInfo(id);
    if (info.why) { ctx.ui.toast(info.why, { tone: 'warn' }); ctx.audio.playSfx('sfx_ui_cancel'); if (info.why.includes('모자라')) speak('poor'); return; }
    const r = run();
    let spec;
    if (id === 'remove') spec = { mode: 'single', kind: 'remove', title: '제거할 코인을 고르세요', entries: info.targets.map((inst) => ({ inst })), required: false, price: info.price };
    else if (id === 'upgrade') {
      const by = new Map();
      for (const o of info.targets) { if (!by.has(o.inst)) by.set(o.inst, []); by.get(o.inst).push(o.face); }
      spec = { mode: 'face', kind: 'upgrade', title: '강화할 코인과 면을 고르세요', entries: [...by].map(([inst, faces]) => ({ inst, faces })), required: false, price: info.price };
    } else if (id === 'merge') spec = { mode: 'merge', kind: 'merge', title: '합성할 같은 코인 두 장', groups: info.targets, required: false, price: info.price };
    else spec = { mode: 'face', kind: 'reforge', title: '리포지할 코인과 면을 고르세요', entries: info.targets.map((c) => ({ inst: c.inst, faces: ['H', 'T'] })), required: false, price: info.price };
    svcAction = id;
    void r;
    ctx.scenes.push('pouchView', { mode: 'pick', pick: spec });
  }

  function afterBuy(res, flyKind, from) {
    if (!res) return;
    ctx.audio.playSfx('sfx_shop_buy');
    hud.snap();
    hud.refresh();
    const ev = res.events.find((e) => e.t === 'purchased');
    if (ev) speak(ev.kind === 'remove' ? 'remove' : ev.kind === 'upgrade' ? 'upgrade' : ev.kind === 'merge' ? 'merge' : ev.kind === 'reforge' ? 'reforge' : 'buy');
    if (flyKind && from) flyers.push({ kind: flyKind, from, to: flyKind === 'coin' ? hud.pouchTarget() : flyKind === 'item' ? hud.itemTarget() : hud.relicTarget(run().relics.length - 1), t: 0, art: ev && ev.id });
    if (res.run.screen !== 'shop') { leaving = 1; setTimeout0(() => routeRun(ctx, res.run)); return; }
    pending.check();
  }

  const setTimeout0 = (fn) => ctx.tweens.wait(20, fn);

  function buy(kind, i, rect) {
    const sh = shop();
    const list = sh[kind === 'coin' ? 'coins' : kind === 'relic' ? 'relics' : 'items'];
    const it = list[i];
    if (!it || it.sold) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    if (it.price > gold()) { speak('poor'); ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast('별빛 조각이 모자라요', { tone: 'warn' }); return; }
    const type = kind === 'coin' ? 'buyCoin' : kind === 'relic' ? 'buyRelic' : 'buyItem';
    const res = runAct(ctx, { type, index: i });
    afterBuy(res, kind, { x: rect.x + (rect.w >> 1), y: rect.y + (rect.h >> 1) });
  }

  function makeSlots() {
    const sh = shop();
    sh.coins.forEach((c, i) => {
      const rect = { x: 172 + i * 70 + 11, y: 54, w: 48, h: 84 };
      ui.add({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, skey: slotKey('coin', i), kindOf: 'coin', i, activate: () => slotClick('coin', i, rect),
        render: (g, st) => renderCoin(g, i, rect, st) });
    });
    sh.relics.forEach((c, i) => {
      const rect = { x: 538, y: 54 + i * 46, w: 90, h: 44 };
      ui.add({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, skey: slotKey('relic', i), kindOf: 'relic', i, activate: () => slotClick('relic', i, rect),
        render: (g, st) => renderRelic(g, i, rect, st) });
    });
    sh.items.forEach((c, i) => {
      const rect = { x: 170 + i * 154, y: 168, w: 148, h: 34 };
      ui.add({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, skey: slotKey('item', i), kindOf: 'item', i, activate: () => slotClick('item', i, rect),
        render: (g, st) => renderItem(g, i, rect, st) });
    });
  }

  function slotClick(kind, i, rect) {
    const key = slotKey(kind, i);
    if (sel !== key) { sel = key; ctx.audio.playSfx('sfx_ui_click'); return; } // 첫 클릭=선택·미리보기, 같은 곳 재클릭=구매(마우스·터치 공통, FX16-7)
    sel = null;
    buy(kind, i, rect);
  }

  function renderCoin(g, i, rect, st) {
    const c = shop().coins[i];
    const view = ctx.content.coinView({ id: c.id, up: { H: 0, T: 0 }, merged: false });
    const poor = !c.sold && c.price > gold();
    const hot = (st.hover || sel === slotKey('coin', i)) && !c.sold;
    drawCoinCard(g, { ...view, up: { H: 0, T: 0 } }, rect.x, rect.y, { scale: 1, ...(hot ? spinOpts(t, ctx.cycle.reduceFx) : {}), hover: hot, disabled: c.sold || poor, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
    const name = view.name;
    drawText(g, name, rect.x + 24, rect.y + 67, { font: 'sm', align: 'center', color: c.sold || poor ? C.mauve_1 : rarityColor(view.rarity), shadow: true });
    if (c.sold) drawText(g, '품절', rect.x + 24, rect.y + 24, { font: 'md', align: 'center', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 24 - ((measureText(String(c.price), 'sm') + 14) >> 1), rect.y + 78, { font: 'sm', color: poor ? C.orange_3 : C.yellow_3 });
  }

  function renderRelic(g, i, rect, st) {
    const c = shop().relics[i];
    const rel = ctx.content.getRelic(c.id);
    const poor = !c.sold && c.price > gold();
    const hot = (st.hover || sel === slotKey('relic', i)) && !c.sold;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_panel', rect.x, rect.y, rect.w, rect.h, { alpha: 0.95 });
    drawSlotIcon(g, 'relic', rel.art, rect.x + 4, rect.y + 4, { hover: hot, alpha: c.sold || poor ? 0.45 : 1, def: rel });
    const words = rel.name.split(' ');
    const lines2 = words.length > 1 && wrapText(rel.name, 52, 'sm').length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : wrapText(rel.name, 52, 'sm'); // 단어 중간 줄바꿈 금지(HW-22)
    drawText(g, lines2.slice(0, 2).join('\n'), rect.x + 33, rect.y + 5, { font: 'sm', color: c.sold || poor ? C.mauve_1 : C.yellow_3, shadow: true });
    if (c.sold) drawText(g, '품절', rect.x + 33, rect.y + 28, { font: 'sm', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 33, rect.y + 30, { font: 'sm', color: poor ? C.orange_3 : C.yellow_3 });
  }

  function renderItem(g, i, rect, st) {
    const c = shop().items[i];
    const it = ctx.content.getItem(c.id);
    const poor = !c.sold && (c.price > gold() || !run().items.includes(null));
    const hot = (st.hover || sel === slotKey('item', i)) && !c.sold;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_panel', rect.x, rect.y, rect.w, rect.h, { alpha: 0.95 });
    drawSlotIcon(g, 'item', it.art, rect.x + 3, rect.y + 3, { hover: hot, alpha: c.sold || poor ? 0.45 : 1 });
    drawText(g, it.name, rect.x + 35, rect.y + 5, { font: 'sm', color: c.sold || poor ? C.mauve_1 : C.cyan_3, shadow: true });
    if (c.sold) drawText(g, '품절', rect.x + 35, rect.y + 19, { font: 'sm', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 35, rect.y + 19, { font: 'sm', color: c.price > gold() ? C.orange_3 : C.yellow_3 });
  }

  function detailFor(key) {
    if (!key) return null;
    const [kind, idx] = key.split(':');
    const i = Number(idx);
    const sh = shop();
    if (kind === 'coin') return { kind, view: ctx.content.coinView({ id: sh.coins[i].id, up: { H: 0, T: 0 }, merged: false }), price: sh.coins[i].price, sold: sh.coins[i].sold };
    if (kind === 'relic') return { kind, def: ctx.content.getRelic(sh.relics[i].id), price: sh.relics[i].price, sold: sh.relics[i].sold };
    if (kind === 'item') return { kind, def: ctx.content.getItem(sh.items[i].id), price: sh.items[i].price, sold: sh.items[i].sold };
    return { kind: 'service', svc: SERVICES[i] };
  }

  /** 설명에 나온 용어(딜러 말풍선 자리에 패널로 뜬다). */
  function shopKeywords(d) {
    const texts = !d ? [] : d.kind === 'coin' ? ['H', 'T', 'E'].map((f) => d.view.faces[f] && d.view.faces[f].text) : d.kind === 'service' ? d.svc.text : [d.def.text];
    return keywordsFor(texts);
  }

  function drawDetail(g) {
    drawPanel(g, 'ui_frame_dark', 166, 262, 362, 86, { alpha: 0.95 });
    const d = detailFor(hoverKey || sel);
    if (!(coach && coach.card && coach.card.active)) drawKeywordPanel(g, shopKeywords(d), null, null, { at: { x: 13, y: 42, w: 142, maxH: 98 } });
    if (!d) { drawText(g, ctx.touch ? '진열대의 물건을 눌러 보세요. 한 번 더 누르면 사요.' : '진열대의 물건을 눌러 보세요. 한 번 더 누르면 사요.', 178, 296, { font: 'sm', color: C.mauve_2, shadow: true }); return; }
    if (sel && (!hoverKey || hoverKey === sel) && d.kind !== 'service' && !d.sold) drawText(g, `한 번 더 누르면 사요 · ${d.price}`, 520, 338, { font: 'sm', color: C.lime_3, align: 'right', shadow: true });
    if (d.kind === 'coin') {
      const v = d.view;
      drawText(g, v.name, 176, 268, { font: 'md', color: rarityColor(v.rarity), shadow: true });
      drawText(g, coinSubline(v, { rarity: rarityLabel(v.rarity), odds: true, tags: v.tags.length ? tagText(v.tags) : '' }), 520, 270, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
      drawFaceLines(g, v, 176, 286, 344, { faces: ['H', 'T', 'E'], gap: 2 });
    } else if (d.kind === 'relic') {
      const { gain, cost } = splitRelicText(d.def.text);
      drawText(g, d.def.name, 176, 268, { font: 'md', color: C.yellow_3, shadow: true });
      if (d.def.manual) drawUseChip(g, 176 + measureText(d.def.name, 'md') + 6, 269);
      drawKeywordText(g, gain.join(', ') || d.def.text, 176, 285, { font: 'sm', color: C.white, shadow: true, maxWidth: 340 });
      if (cost.length) drawKeywordText(g, `대가: ${cost.join(', ')}`, 176, 311, { font: 'sm', color: C.orange_3, shadow: true, maxWidth: 340 });
      if (d.def.flavor) drawText(g, d.def.flavor, 176, 325, { font: 'sm', color: C.violet_4, shadow: true, maxWidth: 340 });
    } else if (d.kind === 'item') {
      drawText(g, d.def.name, 176, 268, { font: 'md', color: C.cyan_3, shadow: true });
      drawKeywordText(g, d.def.text, 176, 285, { font: 'sm', color: C.white, shadow: true, maxWidth: 340 });
      if (d.def.flavor) drawText(g, d.def.flavor, 176, 311, { font: 'sm', color: C.violet_4, shadow: true, maxWidth: 340 });
      drawText(g, '전투 중에 한 번 쓸 수 있어요', 520, 270, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
    } else {
      drawText(g, d.svc.label, 176, 268, { font: 'md', color: C.yellow_3, shadow: true });
      d.svc.text.reduce((yy, line) => yy + drawKeywordText(g, line, 176, yy, { font: 'sm', color: C.white, shadow: true, maxWidth: 344, lineHeight: 12 }), 286);
    }
  }

  /** 이벤트에서 열린 특수 상점(할인·단일 구매) 안내 배너 — 상단 HUD 빈 자리. */
  function drawEventBanner(g) {
    const sh = shop();
    if (!sh || (!sh.single && !(sh.discountPct > 0))) return;
    const txt = [sh.single ? '하나만 살 수 있어요' : '', sh.discountPct > 0 ? `${sh.discountPct}% 할인` : ''].filter(Boolean).join(' · ');
    const w = measureText(txt, 'md') + 24;
    const x = 320 - (w >> 1) - 40;
    drawPanel(g, 'ui_badge_pill', x, 6, w, 20, { slice: 4 });
    drawText(g, txt, x + 12, 10, { font: 'md', color: C.yellow_3, shadow: true });
  }

  function drawDealer(g) {
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 22) * 2);
    const sway = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 37));
    drawPanel(g, 'ui_frame_dark', 8, 150, 152, 150, { alpha: 0.6 });
    drawAsset(g, 'portrait_octopus_dealer', 16 + sway, 158 + bob, { scale: 2 });
    drawText(g, '문어 딜러', 84, 286, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
    if (coach && coach.card && coach.card.active) return; // 해설 카드가 떠 있는 동안은 말풍선을 숨긴다(설명 레이어 1개, FX16-3)
    // 말풍선
    const bw = 152;
    const bh = 106;
    drawPanel(g, 'ui_bubble', 8, 38, bw, bh, { slice: 8 });
    drawAsset(g, 'ui_bubble_tail', 40, 38 + bh - 2, { frame: 0 });
    const shown = say.text.slice(0, Math.floor(say.shown));
    if (!shopKeywords(detailFor(hoverKey || sel)).length) drawText(g, shown, 18, 47, { font: 'sm', color: C.paper, maxWidth: bw - 20, lineHeight: 12 });
    void PAL;
  }

  function serviceLayout() {
    svcBtns.forEach((b, i) => {
      const info = serviceInfo(SERVICES[i].id);
      b.disabled = false;
      b.label = `${SERVICES[i].label} ${info.price}`;
      b.warn = !!info.why;
    });
  }

  return {
    enter() {
      t = 0;
      leaving = 0;
      flyers = [];
      sel = null;
      lastShop = null;
      if (!guardScreen(ctx, 'shop')) return;
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      lines = (ctx.raw.flavor && ctx.raw.flavor.shop) || {};
      pending = createPendingFlow(ctx, { ui, refresh: () => { hud.snap(); hud.refresh(tips); }, onSettled: () => { hud.snap(); hud.refresh(tips); } });
      makeSlots();
      svcBtns = SERVICES.map((s, i) => ui.button({ x: 188 + i * 208, y: 218, w: 196, h: 34, label: s.label, font: 'sm', onClick: () => openService(s.id) }));
      svcBtns.forEach((b, i) => { b.key2 = slotKey('svc', i); });
      ui.button({ x: 536, y: 300, w: 96, h: 40, label: '떠나기', variant: 'primary', hotkey: 'Escape', onClick: () => {
        speak('leave');
        const res = runAct(ctx, { type: 'leaveShop' });
        if (res) { leaving = 1; ctx.tweens.wait(34, () => routeRun(ctx, res.run)); }
      } });
      hud.refresh(tips);
      speak(run().modifiers.shopDiscountPct > 0 ? 'discount' : 'greet');
      ctx.audio.playBgm('bgm_hub', { loop: true });
      serviceLayout();
      coach = startCoach(ctx, 'shop', {
        coins: { x: 164, y: 34, w: 366, h: 114 }, relics: { x: 534, y: 34, w: 98, h: 114 }, items: { x: 164, y: 152, w: 468, h: 54 },
        services: { x: 164, y: 208, w: 468, h: 50 }, leave: { x: 536, y: 300, w: 96, h: 40 },
      }, { gate: () => !pending.active && !ui.hasModal() });
    },
    onResume(result) {
      if (pending && pending.onResume(result)) { hud.snap(); return; }
      const action = svcAction;
      svcAction = null;
      if (!action || !result) { hud.refresh(tips); return; }
      const r = run();
      const card = r.pouch.cards.find((c) => c.inst === (result.inst || result.a));
      let res = null;
      if (action === 'remove') res = runAct(ctx, { type: 'buyRemove', inst: result.inst });
      else if (action === 'upgrade') res = runAct(ctx, { type: 'buyUpgrade', inst: result.inst, face: result.face });
      else if (action === 'merge') res = runAct(ctx, { type: 'buyMerge', a: result.a, b: result.b });
      else if (action === 'reforge') res = runAct(ctx, { type: 'buyReforge', inst: result.inst, face: result.face });
      if (res) {
        const view = card ? ctx.content.coinView(card) : null;
        ctx.audio.playSfx(action === 'remove' ? 'sfx_remove' : action === 'merge' ? 'sfx_merge' : 'sfx_upgrade');
        ctx.fx.burst('star', 130, 220, { count: 10 });
        ctx.fx.play('fx_ring', 84, 218, { ticksPer: 2 });
        afterBuy(res, null, null);
        if (action === 'reforge') {
          const ev = res.events.find((e) => e.t === 'coinReforged');
          if (ev && view) ctx.ui.toast(`「${view.name}」의 ${result.face === 'H' ? '앞면' : '뒷면'}이 「${ctx.content.getCoin(ev.from).name}」의 것으로 바뀌었어요`, { tone: 'good', frames: 150 });
        } else if (view) ctx.ui.toast(`「${view.name}」 ${action === 'remove' ? '제거' : action === 'merge' ? '합성' : '강화'} 완료`, { tone: 'good' });
        hud.refresh(tips);
      }
      serviceLayout();
    },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      hud.update();
      ui.update();
      pending.update();
      const hw = ui.hovered();
      hoverKey = hw && (hw.skey || hw.key2) ? (hw.skey || hw.key2) : null;
      const hk = hoverKind(hoverKey);
      const stale = say.kind === 'browse' && say.about && hk && hk !== say.about; // 이전 호버 대사가 남아 있으면 즉시 교체
      if (hoverKey && hoverKey !== lastHoverKey && (stale || (t - lastBrowse > 150 && t - say.born > 120))) { lastBrowse = t; speak('browse', hk); }
      lastHoverKey = hoverKey;
      if (say.shown < say.text.length) { say.shown += 1.2; if (Math.floor(say.shown) % 3 === 0 && t % 2 === 0) ctx.audio.playSfx('sfx_text_tick'); }
      for (const f of flyers) f.t++;
      flyers = flyers.filter((f) => f.t < 28);
      if (t % 20 === 0) serviceLayout();
    },
    render(g) {
      if (!ui) return;
      drawBackground(g, 'bg_booth', ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, dim: 0.3 });
      dimRect(g, 0, 0, 640, 360, 0.25);
      drawDealer(g);
      // 진열대 패널
      drawPanel(g, 'ui_frame_warm', 164, 34, 366, 114, { alpha: 0.9 });
      drawText(g, '코인', 174, 38, { font: 'sm', color: C.yellow_3, shadow: true });
      drawPanel(g, 'ui_frame_warm', 534, 34, 98, 114, { alpha: 0.9 });
      drawText(g, '유물', 544, 38, { font: 'sm', color: C.yellow_3, shadow: true });
      drawPanel(g, 'ui_frame_cool', 164, 152, 468, 54, { alpha: 0.9 });
      drawText(g, '소모품', 174, 155, { font: 'sm', color: C.cyan_3, shadow: true });
      drawPanel(g, 'ui_frame_neon', 164, 208, 468, 50, { alpha: 0.9 });
      drawText(g, '서비스', 174, 210, { font: 'sm', color: C.lime_3, shadow: true });
      drawDetail(g);
      hud.render(g);
      drawEventBanner(g);
      ui.render(g);
      hud.renderTray(g);
      // 서비스 버튼 위 불가 표시
      svcBtns.forEach((b) => { if (b.warn) { g.globalAlpha = 0.45; g.fillStyle = PAL[0]; g.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6); g.globalAlpha = 1; } });
      // 구매 연출(날아가는 물건)
      for (const f of flyers) {
        const u = f.t / 28;
        const x = Math.round(f.from.x + (f.to.x - f.from.x) * u * u);
        const y = Math.round(f.from.y + (f.to.y - f.from.y) * u * u - Math.sin(u * Math.PI) * 36);
        const kindArt = f.kind === 'coin' ? null : f.kind === 'relic' ? ctx.content.getRelic(f.art).art : ctx.content.getItem(f.art).art;
        if (f.kind === 'coin') drawAsset(g, 'coin_body', x - 16, y - 16, { frame: Math.floor(f.t / 2) % 12 });
        else drawIcon(g, kindArt, x - 12, y - 12);
      }
      pending.render(g);
      if (coach) coach.render(g);
      void dimRect;
    },
    onInput(ev) {
      if (!ui || leaving) return;
      if (coach && coach.onInput(ev)) return;
      if (pending.active) { pending.onInput(ev); return; }
      if (hud.onPointer(ev)) return;
      if (ev.type === 'pointerdown' && !ui.widgetAt(ev.x, ev.y)) sel = null;
      ui.onInput(ev);
    },
    exit() { ui = null; coach = null; },
  };

  function tips(u) {
    SERVICES.forEach((s, i) => {
      const b = svcBtns[i];
      if (!b) return;
      u.tipRegion({ x: b.x, y: b.y, w: b.w, h: b.h }, [s.label, ...s.text], `svc${i}`);
    });
  }
}
