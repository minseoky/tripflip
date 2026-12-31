// 상점(SCR_shop): 문어 딜러(초상·idle·타이핑 대사) · 코인 5·유물 2·소모품 3 진열(가격·구매 불가 회색·품절) · 서비스 4(제거/강화/합성/리포지 — 대상은 주머니 격자 pick 모드).
import { spinOpts } from '../coinrender.js';
import { josaQ } from '../josa.js';
import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, wrapText, measureText, C, PAL } from '../text.js';
import { upgradableFaces, mergeCandidates, transformCandidates } from '../../shared/pouch.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { createPendingFlow } from '../runscreens/pending.js';
import { drawCoinCard, drawGold, drawSlotIcon, drawFaceLines, rarityColor, rarityLabel, dimRect, drawInflowChip } from '../runscreens/cards.js';
import { drawCoinName, coinNameWidth } from '../gfx/coinname.js';
import { coinNameText } from '../coinname.js';
import { shopNameLines, shopNameY, SHOP_SLOT, SHOP_PRICE_DY, SHOP_SVC } from './shop_name_model.js';
import { drawRelicChips } from '../gfx/relicrarity.js';
import { removeTargets } from '../runscreens/model.js';
import { curseChipOf, drawCurseChip, chipWidth, synergyLine, curseCounts } from '../gfx/cursechip.js';
import { relicRarity } from '../gfx/relicrarity.js';
import { startCoach } from '../tutorial/run_coach.js';
import { tagText } from '../tags.js';
import { drawStratRow, drawStratIcons } from '../gfx/stratchip.js';
import { MARK_TIP, stratChips } from '../strat.js';
import { detailStack } from '../runscreens/relic_fit.js';
import { drawKeywordText, drawKeywordLayout, keywordsFor, drawKeywordPanel } from '../keywords/draw.js';
import { createPanelFocus } from './shop_panel.js';
import { coinTooltipModel, shopCoinPanel } from '../coininfo.js';
import { tipState } from '../tipstate.js';
import { createDimTrack } from './shop_dim.js';

const SERVICES = [
  { id: 'remove', label: '코인 제거', text: ['주머니에서 코인 한 장을 영구히 없애요.', '제거할 때마다 20 비싸져요. 이번 상점에서는 1번.', '저주 코인은 35에, 저주 유물 해제는 90.'] },
  { id: 'upgrade', label: '면 강화', text: ['코인 한 면을 강화해요(▲). 앞면/뒷면 중 하나를 골라요.', '양면은 두 번 받아야 해요. 이번 상점에서는 1번.'] },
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
  const focus = createPanelFocus();
  let dim = createDimTrack();
  const stats = { coinBuilds: 0, dimStarts: 0 }; // FX59 회귀 훅: 코인 칸을 만든 횟수·흐림 전환이 시작된 횟수(구매로 다른 칸이 다시 그려지면 늘어난다)

  /** 칸별 「살 수 없음」 목표를 알린다(값이 같으면 아무 일도 없다). */
  function syncDim() {
    const sh = shop();
    if (!sh) return;
    const before = dim.moving().length;
    [['coin', sh.coins], ['relic', sh.relics], ['item', sh.items]].forEach(([kind, list]) => list.forEach((c, i) => dim.set(slotKey(kind, i), !c.sold && c.price > gold() ? 1 : 0)));
    stats.dimStarts += Math.max(0, dim.moving().length - before);
  }
  let detailKey = null; // 터치 길게 누르기로 상세를 펼친 코인 칸
  let svcBtns = [];
  let relicBtn = null;
  let buyBtn = null;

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
    let relicTargets = [];
    if (id === 'remove') {
      relicTargets = curseRelicsHeld();
      if (sh.removeUsed) why = '이번 상점에서는 이미 제거했어요';
      else {
        const isCurse = (c) => ctx.content.getCoin(c.id).rarity === 'curse';
        const list = removeTargets(sh, r.pouch.cards, r.gold, isCurse);
        targets = list.map((x) => x.inst);
        if (!list.length && !relicTargets.some(() => r.gold >= sh.removeCurseRelicCost) && r.pouch.cards.length) return { price, why: '칩이 모자라요', targets: [], relicTargets };
      }
    } else if (id === 'upgrade') {
      if (sh.upgradeUsed) return { price, why: '이번 상점에서는 이미 강화했어요', targets: [], relicTargets };
      targets = upgradableFaces(ctx.content, r.pouch);
    }
    else if (id === 'merge') targets = mergeCandidates(ctx.content, r.pouch);
    else targets = r.pouch.cards.filter((c) => transformCandidates(ctx.content, c.id, { speciesId: r.speciesId, unlockedCoins: r.unlocks.coins }).length);
    if (id === 'remove' && !why && !(targets && targets.length) && relicTargets.some(() => r.gold >= sh.removeCurseRelicCost)) return { price, why: '', targets: [], relicTargets };
    if (!why && (!targets || !targets.length)) why = id === 'merge' ? '합성할 같은 코인 두 장이 없어요' : '대상이 될 코인이 없어요';
    if (!why && id !== 'remove' && price > r.gold) why = '칩이 모자라요';
    return { price, why, targets, relicTargets };
  }

  const curseRelicsHeld = () => run().relics.filter((id) => relicRarity(ctx.content.getRelic(id)) === 'curse');

  function openRelicRemoval() {
    const sh = shop();
    const list = curseRelicsHeld();
    if (sh.removeUsed) { ctx.ui.toast('이번 상점에서는 이미 제거했어요', { tone: 'warn' }); return; }
    if (gold() < sh.removeCurseRelicCost) { ctx.ui.toast('칩이 모자라요', { tone: 'warn' }); speak('poor'); return; }
    ui.modal({
      title: `저주 유물 해제 (${sh.removeCurseRelicCost})`, body: '어느 유물을 떼어 낼까요? 해제하면 되돌릴 수 없어요.', width: 400,
      buttons: [...list.slice(0, 3).map((id) => ({ label: ctx.content.getRelic(id).name, onClick: () => {
        const res = runAct(ctx, { type: 'buyRemove', relicId: id });
        if (res) { ctx.audio.playSfx('sfx_remove'); ctx.fx.burst('star', 130, 220, { count: 10 }); afterBuy(res, null, null); hud.refresh(tips); serviceLayout(); }
      } })), { label: '돌아가기' }],
    });
  }

  function openService(id) {
    const info = serviceInfo(id);
    if (info.why) { ctx.ui.toast(info.why, { tone: 'warn' }); ctx.audio.playSfx('sfx_ui_cancel'); if (info.why.includes('모자라')) speak('poor'); else if (id === 'upgrade' && shop().upgradeUsed) say = { text: '강화는 상점마다 한 번뿐이에요.', shown: 0, born: t, kind: 'once', about: null }; return; }
    const r = run();
    let spec;
    if (id === 'remove') spec = { mode: 'single', kind: 'remove', title: '제거할 코인을 골라요', entries: info.targets.map((inst) => ({ inst })), required: false, price: info.price, curseCost: shop().removeCurseCost };
    else if (id === 'upgrade') {
      const by = new Map();
      for (const o of info.targets) { if (!by.has(o.inst)) by.set(o.inst, []); by.get(o.inst).push(o.face); }
      spec = { mode: 'face', kind: 'upgrade', title: '강화할 코인과 면을 골라요', entries: [...by].map(([inst, faces]) => ({ inst, faces })), required: false, price: info.price };
    } else if (id === 'merge') spec = { mode: 'merge', kind: 'merge', title: '합성할 같은 코인 두 장', groups: info.targets, required: false, price: info.price };
    else spec = { mode: 'face', kind: 'reforge', title: '리포지할 코인과 면을 골라요', entries: info.targets.map((c) => ({ inst: c.inst, faces: ['H', 'T'] })), required: false, price: info.price };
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
    if (kind === 'dealer') {
      if (!sh.dealer || sh.dealer.taken) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
      const res = runAct(ctx, { type: 'takeDealer' });
      afterBuy(res, 'coin', { x: rect.x + (rect.w >> 1), y: rect.y + (rect.h >> 1) });
      if (res) ctx.ui.toast(`저주 코인을 받고 칩 +${sh.dealer.bonusGold}`, { tone: 'warn', frames: 120 });
      return;
    }
    const list = sh[kind === 'coin' ? 'coins' : kind === 'relic' ? 'relics' : 'items'];
    const it = list[i];
    if (!it || it.sold) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    if (it.price > gold()) { speak('poor'); ctx.audio.playSfx('sfx_ui_cancel'); ctx.ui.toast('칩이 모자라요', { tone: 'warn' }); return; }
    if (kind === 'item' && !run().items.includes(null)) { openItemSwap(i, rect); return; } // FX29b: 칸이 가득이면 바꿀 소모품을 먼저 고른다
    const type = kind === 'coin' ? 'buyCoin' : kind === 'relic' ? 'buyRelic' : 'buyItem';
    const res = runAct(ctx, { type, index: i });
    afterBuy(res, kind, { x: rect.x + (rect.w >> 1), y: rect.y + (rect.h >> 1) });
  }

  /** 「어떤 소모품과 바꿀까요?」: 가진 소모품 중 하나를 골라 새 것으로 바꾼다(취소 가능, 환불 없음). */
  function openItemSwap(i, rect) {
    const it = shop().items[i];
    const fresh = ctx.content.getItem(it.id);
    const held = run().items.map((id, slot) => (id ? { id, slot } : null)).filter(Boolean);
    const names = held.map((h) => ctx.content.getItem(h.id).name);
    ui.modal({
      title: '어떤 소모품과 바꿀까요?',
      body: `소모품 칸이 가득 찼어요. 고른 소모품은 사라지고 ${josaQ(fresh.name, '을/를')} ${it.price}에 사요. 사라진 소모품 값은 돌려받지 못해요.`,
      width: 560,
      buttons: [...held.map((h, k) => ({ label: names.indexOf(names[k]) !== k || names.lastIndexOf(names[k]) !== k ? `${names[k]} (${h.slot + 1}번)` : names[k], onClick: () => {
        const res = runAct(ctx, { type: 'buyItem', index: i, replaceSlot: h.slot });
        if (res) sel = null;
        afterBuy(res, 'item', { x: rect.x + (rect.w >> 1), y: rect.y + (rect.h >> 1) });
      } })), { label: '취소' }],
    });
  }

  /** 지금 고른 칸의 구매 버튼 상태: { label, ok, why }. 고른 게 없으면 비활성. */
  function buyState() {
    const [kind, idx] = sel ? sel.split(':') : [];
    const sh = shop();
    if (!sh || !kind) return { label: '구매', ok: false, why: '' };
    if (kind === 'dealer') return sh.dealer && !sh.dealer.taken ? { label: '받기', ok: true, why: '' } : { label: '받음', ok: false, why: '이미 받았어요' };
    const it = sh[kind === 'coin' ? 'coins' : kind === 'relic' ? 'relics' : 'items'][Number(idx)];
    if (!it) return { label: '구매', ok: false, why: '' };
    if (it.sold) return { label: '품절', ok: false, why: '품절이에요' };
    if (it.price > gold()) return { label: `구매 ${it.price}`, ok: false, why: '칩이 모자라요' };
    if (kind === 'item' && !run().items.includes(null)) return { label: `교체 구매 ${it.price}`, ok: true, why: '칸이 가득해요 · 바꿀 소모품을 골라요' };
    return { label: `구매 ${it.price}`, ok: true, why: '살 수 있어요' };
  }

  function buySelected() {
    const [kind, idx] = sel ? sel.split(':') : [];
    if (!kind || !buyState().ok) { ctx.audio.playSfx('sfx_ui_cancel'); return; }
    const rect = slotRect(kind, Number(idx));
    if (!(kind === 'item' && !run().items.includes(null))) sel = null; // 교체 선택은 취소할 수 있으니 고른 채로 둔다
    buy(kind, Number(idx), rect);
  }

  const slotRect = (kind, i) => {
    const sh = shop();
    const off = sh.dealer ? 1 : 0;
    if (kind === 'dealer') return { x: 183, y: 54, w: 48, h: SHOP_SLOT.h };
    if (kind === 'coin') return { x: 172 + (i + off) * 70 + 11, y: 54, w: 48, h: SHOP_SLOT.h };
    if (kind === 'relic') return { x: 538, y: 54 + i * 46, w: 90, h: 44 };
    return { x: 170 + i * 154, y: 168, w: 148, h: 34 };
  };

  function makeSlots() {
    const sh = shop();
    const off = sh.dealer ? 1 : 0; // 뒷골목 명함: 딜러 진열이 첫 칸, 일반 코인은 한 칸씩 밀린다
    if (sh.dealer) {
      const rect = { x: 172 + 11, y: 54, w: 48, h: SHOP_SLOT.h };
      ui.add({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, skey: slotKey('dealer', 0), kindOf: 'dealer', i: 0, activate: () => slotClick('dealer', 0, rect),
        render: (g, st) => renderDealer(g, rect, st) });
    }
    sh.coins.forEach((c, i) => {
      stats.coinBuilds++;
      const rect = { x: 172 + (i + off) * 70 + 11, y: 54, w: 48, h: SHOP_SLOT.h };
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
    // FX29b: 칸을 누르면 선택·상세만(마우스·터치 공통). 사는 건 상세 옆 「구매」 버튼뿐이라 같은 칸을 두 번 눌러도 사지 않는다.
    sel = slotKey(kind, i);
    ctx.audio.playSfx('sfx_ui_click');
    void rect;
  }

  /** FX72: 코인 이름은 칸 폭 64 안에서 낱말 단위 2줄까지(줄임표 없음). 가격 줄은 1·2줄 모두 같은 높이. */
  function drawShopName(g, view, rect, color, dim) {
    const lines = shopNameLines(coinNameText(view));
    lines.forEach((ln, i) => drawText(g, ln, rect.x + 24, rect.y + shopNameY(i), { font: 'sm', align: 'center', color, shadow: true }));
    void dim;
  }

  function renderCoin(g, i, rect, st) {
    const c = shop().coins[i];
    const view = ctx.content.coinView({ id: c.id, up: { H: 0, T: 0 }, merged: false });
    const dv = dim.get(slotKey('coin', i)); // FX59: 살 수 없음은 한 프레임에 바뀌지 않고 흐려진다(오라·색 교체 없음)
    const poor = !c.sold && dv > 0.5;
    const hot = (st.hover || sel === slotKey('coin', i)) && !c.sold;
    drawCoinCard(g, { ...view, up: { H: 0, T: 0 } }, rect.x, rect.y, { scale: 1, ...(hot ? spinOpts(t, ctx.cycle.reduceFx) : {}), hover: hot, disabled: c.sold, alpha: c.sold ? 1 : 1 - 0.5 * dv, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
    drawShopName(g, view, rect, c.sold || poor ? C.mauve_1 : rarityColor(view.rarity), c.sold || poor);
    if (c.sold) drawText(g, '품절', rect.x + 24, rect.y + 24, { font: 'md', align: 'center', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 24 - ((measureText(String(c.price), 'sm') + 14) >> 1), rect.y + SHOP_PRICE_DY, { font: 'sm', color: poor ? C.orange_3 : C.yellow_3 });
    drawSlotChip(g, view, rect, c.sold || poor);
    if (!c.sold) drawStratIcons(g, view, rect.x + 24, rect.y + 38, { mark: !!c.mark, tick: t, reduceFx: ctx.cycle.reduceFx, alpha: poor ? 0.5 : 1 }); // 카드의 빈 이름 띠에
  }

  function drawSlotChip(g, view, rect, dim) {
    const chip = curseChipOf(view);
    if (!chip) return;
    drawCurseChip(g, chip, rect.x + 24 - (chipWidth(measureText, chip) >> 1), rect.y - 5, { drawText, measure: measureText, dim });
  }

  function renderDealer(g, rect, st) {
    const d = shop().dealer;
    const view = ctx.content.coinView({ id: d.id, up: { H: 0, T: 0 }, merged: false });
    const hot = (st.hover || sel === slotKey('dealer', 0)) && !d.taken;
    drawCoinCard(g, view, rect.x, rect.y, { scale: 1, ...(hot ? spinOpts(t, ctx.cycle.reduceFx) : {}), hover: hot, disabled: d.taken, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
    drawShopName(g, view, rect, d.taken ? C.mauve_1 : rarityColor(view.rarity), d.taken);
    if (d.taken) drawText(g, '받음', rect.x + 24, rect.y + 24, { font: 'md', align: 'center', color: C.orange_3, shadow: true });
    else drawText(g, `+${d.bonusGold}`, rect.x + 24, rect.y + SHOP_PRICE_DY, { font: 'sm', align: 'center', color: C.lime_3, shadow: true });
    drawSlotChip(g, view, rect, d.taken);
  }

  function renderRelic(g, i, rect, st) {
    const c = shop().relics[i];
    const rel = ctx.content.getRelic(c.id);
    const dv = dim.get(slotKey('relic', i));
    const poor = !c.sold && dv > 0.5;
    const hot = (st.hover || sel === slotKey('relic', i)) && !c.sold;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_act_mauve', rect.x, rect.y, rect.w, rect.h, { alpha: 0.95 });
    drawSlotIcon(g, 'relic', rel.art, rect.x + 4, rect.y + 4, { hover: hot, alpha: c.sold ? 0.45 : 1 - 0.55 * dv, def: rel, aura: !c.sold, auraClip: { x: -13, y: -13, w: 144, h: 34 } });
    const words = rel.name.split(' ');
    const lines2 = words.length > 1 && wrapText(rel.name, 52, 'sm').length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : wrapText(rel.name, 52, 'sm'); // 단어 중간 줄바꿈 금지(HW-22)
    drawText(g, lines2.slice(0, 2).join('\n'), rect.x + 33, rect.y + 5, { font: 'sm', color: c.sold || poor ? C.mauve_1 : C.yellow_3, shadow: true });
    if (c.sold) drawText(g, '품절', rect.x + 33, rect.y + 28, { font: 'sm', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 33, rect.y + 30, { font: 'sm', color: poor ? C.orange_3 : C.yellow_3 });
  }

  function renderItem(g, i, rect, st) {
    const c = shop().items[i];
    const it = ctx.content.getItem(c.id);
    const dv = dim.get(slotKey('item', i));
    const poor = !c.sold && dv > 0.5; // 칸이 가득이어도 비활성이 아니다: 상세를 볼 수 있고 구매하면 교체를 고른다(FX29b)
    const full = !c.sold && !run().items.includes(null);
    const hot = (st.hover || sel === slotKey('item', i)) && !c.sold;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_act_mauve', rect.x, rect.y, rect.w, rect.h, { alpha: 0.95 });
    drawSlotIcon(g, 'item', it.art, rect.x + 3, rect.y + 3, { hover: hot, alpha: c.sold ? 0.45 : 1 - 0.55 * dv });
    drawText(g, it.name, rect.x + 35, rect.y + 5, { font: 'sm', color: c.sold || poor ? C.mauve_1 : C.cyan_3, shadow: true });
    if (c.sold) drawText(g, '품절', rect.x + 35, rect.y + 19, { font: 'sm', color: C.orange_3, shadow: true });
    else drawGold(g, c.price, rect.x + 35, rect.y + 19, { font: 'sm', color: c.price > gold() ? C.orange_3 : C.yellow_3 });
    if (full && !poor) drawText(g, '교체', rect.x + rect.w - 6, rect.y + 19, { font: 'sm', align: 'right', color: C.cyan_3, shadow: true });
  }

  /** 아래 상세 패널이 보여 줄 칸(FX57): 가리키는 칸(코인 포함, 선택은 안 바꿈)이 있으면 그 칸, 없으면 고른 칸. */
  const panelKey = () => focus.key(sel);

  function detailFor(key) {
    if (!key) return null;
    const [kind, idx] = key.split(':');
    const i = Number(idx);
    const sh = shop();
    if (kind === 'dealer') return { kind: 'coin', dealer: sh.dealer, view: ctx.content.coinView({ id: sh.dealer.id, up: { H: 0, T: 0 }, merged: false }), price: 0, sold: sh.dealer.taken };
    if (kind === 'coin') return { kind, view: ctx.content.coinView({ id: sh.coins[i].id, up: { H: 0, T: 0 }, merged: false }), price: sh.coins[i].price, sold: sh.coins[i].sold, mark: !!sh.coins[i].mark };
    if (kind === 'relic') return { kind, def: ctx.content.getRelic(sh.relics[i].id), price: sh.relics[i].price, sold: sh.relics[i].sold };
    if (kind === 'item') return { kind, def: ctx.content.getItem(sh.items[i].id), price: sh.items[i].price, sold: sh.items[i].sold };
    const svc = SERVICES[i];
    // 소진된 서비스(제거·강화)는 설명 대신 사유 한 줄(토스트와 같은 문구).
    const used = (svc.id === 'remove' && sh.removeUsed) ? '이번 상점에서는 이미 제거했어요.' : (svc.id === 'upgrade' && sh.upgradeUsed) ? '이번 상점에서는 이미 강화했어요.' : null;
    return { kind: 'service', svc, lines: used ? [used] : svc.text };
  }

  /** 설명에 나온 용어(딜러 말풍선 자리에 패널로 뜬다). */
  function shopKeywords(d) {
    const texts = !d ? [] : d.kind === 'coin' ? ['H', 'T', 'E'].map((f) => d.view.faces[f] && d.view.faces[f].text) : d.kind === 'service' ? d.lines : [d.def.text];
    return keywordsFor(texts);
  }

  /** FX57: Shift/길게 누르기 상세 — 태그·직업 줄을 패널 안(바닥 338)에서만 이어 그린다. */
  function drawCoinDetail(g, v, x, y0) {
    const m = coinTooltipModel(v, { level: 'detail' });
    const rows = [m.tagLine, ...m.chips.filter((c) => c.kind !== 'curse').map((c) => c.text)].filter(Boolean);
    let y = y0;
    for (const r of rows) {
      const h = wrapText(r, 344, 'sm').length * 10 + 1;
      if (y + h > 338) break;
      drawText(g, r, x, y, { font: 'sm', color: C.cyan_3, shadow: true, maxWidth: 344 });
      y += h;
    }
  }

  function drawDetail(g) {
    drawPanel(g, 'ui_frame_dark', 166, 262, 362, 86, { alpha: 0.95 });
    const d = detailFor(panelKey());
    if (!(coach && coach.card && coach.card.active)) drawKeywordPanel(g, shopKeywords(d), null, null, { at: { x: 13, y: 42, w: 142, maxH: 98 } });
    if (!d) { drawText(g, '올리거나 누르면 설명이 떠요. 사려면 「구매」 버튼을 눌러요.', 178, 296, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 340 }); return; }
    if (sel && panelKey() === sel && d.kind !== 'service') {
      const bs = buyState();
      if (bs.why) drawText(g, bs.why, 520, 338, { font: 'sm', color: bs.ok ? C.lime_3 : C.orange_3, align: 'right', shadow: true });
    }
    if (d.kind === 'coin') {
      const v = d.view;
      drawCoinName(g, v, 176, 268, { font: 'md', color: rarityColor(v.rarity) });
      const chip = curseChipOf(v);
      let chipX = 176 + coinNameWidth(v, 'md') + 6;
      if (chip) { drawCurseChip(g, chip, chipX, 269, { drawText, measure: measureText }); chipX += chipWidth(measureText, chip) + 6; }
      // FX75: 부제(희귀도·유형·태그)와 확률(앞·뒤·잭팟)을 다른 줄로 — 한 줄에 몰아 잭팟이 빠지거나 잘리지 않게.
      const panel = shopCoinPanel(v, { rarity: rarityLabel(v.rarity), tags: v.tags.length && !stratChips(v).length ? tagText(v.tags) : '' });
      drawStratRow(g, v, chipX, 268, { align: 'left', maxW: 520 - measureText(panel.sub, 'sm') - 10 - chipX, mark: !!d.mark, tick: t, reduceFx: ctx.cycle.reduceFx });
      drawText(g, panel.sub, 520, 270, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
      drawText(g, panel.oddsText, 176, 283, { font: 'sm', color: C.mauve_2, shadow: true });
      const fy = 294;
      const fh = drawFaceLines(g, v, 176, fy, 344, { faces: ['H', 'T', 'E'], gap: 2, maxH: 346 - fy }); // FX76: 잭팟 줄이 두 줄이어도 패널(바닥 348) 안
      const extra = d.dealer ? `뒷골목 거래: 받으면 칩 +${d.dealer.bonusGold}, 저주가 주머니에 들어와요` : chip && chip.held ? chip.held : null;
      if (extra) drawText(g, extra, 176, fy + fh, { font: 'sm', color: d.dealer ? C.orange_3 : C.violet_3, shadow: true, maxWidth: 344 });
      const syn = synergyLine(v, curseCounts(ctx.content, { hand: [], table: [], drawPile: [], discardPile: run().pouch.cards }));
      if (syn) drawText(g, syn.text.replace('보유', '보유 중'), 176, fy + fh + (extra ? 11 : 0), { font: 'sm', color: syn.active ? C.lime_3 : C.mauve_2, shadow: true });
      if (tipState.shift || detailKey === panelKey()) drawCoinDetail(g, v, 176, fy + fh + (extra ? 11 : 0) + (syn ? 11 : 0));
      if (d.mark) drawText(g, MARK_TIP, 176, fy + fh + (extra ? 11 : 0) + (syn ? 11 : 0), { font: 'sm', color: C.lime_3, shadow: true, maxWidth: 344 });
    } else if (d.kind === 'relic') {
      // FX38: 본문·대가·설명을 잰 높이로 쌓는다(고정 y 로 겹치지 않게). 바닥(338)을 넘으면 설명(flavor)부터 뺀다.
      const L = detailStack(d.def, 340, { y0: 17, limit: 70 });
      drawText(g, d.def.name, 176, 268, { font: 'md', color: C.yellow_3, shadow: true });
      const chw = drawRelicChips(g, 176 + measureText(d.def.name, 'md') + 6, 269, d.def);
      drawInflowChip(g, 176 + measureText(d.def.name, 'md') + 12 + chw, 269, d.def);
      drawKeywordLayout(g, L.body.kl, 176, 268 + L.body.y, { font: 'sm', color: C.white, shadow: true });
      if (L.cost) drawKeywordLayout(g, L.cost.kl, 176, 268 + L.cost.y, { font: 'sm', color: C.orange_3, shadow: true });
      if (L.flavor) drawText(g, d.def.flavor, 176, 268 + L.flavor.y, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 340 });
    } else if (d.kind === 'item') {
      drawText(g, d.def.name, 176, 268, { font: 'md', color: C.cyan_3, shadow: true });
      drawKeywordText(g, d.def.text, 176, 285, { font: 'sm', color: C.white, shadow: true, maxWidth: 340 });
      if (d.def.flavor) drawText(g, d.def.flavor, 176, 311, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 340 });
      drawText(g, '전투 중에 한 번 쓸 수 있어요', 520, 270, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
    } else {
      drawText(g, d.svc.label, 176, 268, { font: 'md', color: C.yellow_3, shadow: true });
      d.lines.reduce((yy, line) => yy + drawKeywordText(g, line, 176, yy, { font: 'sm', color: C.white, shadow: true, maxWidth: 344, lineHeight: 12 }), 286);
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
    if (!shopKeywords(detailFor(panelKey())).length) drawText(g, shown, 18, 47, { font: 'sm', color: C.paper, maxWidth: bw - 20, lineHeight: 12 });
    void PAL;
  }

  function serviceLayout() {
    svcBtns.forEach((b, i) => {
      const info = serviceInfo(SERVICES[i].id);
      b.disabled = false;
      const hasCurse = SERVICES[i].id === 'remove' && run().pouch.cards.some((c) => ctx.content.getCoin(c.id).rarity === 'curse');
      b.label = `${SERVICES[i].label} ${info.price}${hasCurse ? `/${shop().removeCurseCost}` : ''}`;
      b.priceText = `${info.price}${hasCurse ? `/${shop().removeCurseCost}` : ''}`;
      b.warn = !!info.why;
    });
    if (relicBtn) relicBtn.warn = shop().removeUsed || gold() < shop().removeCurseRelicCost;
  }

  return {
    enter() {
      t = 0;
      leaving = 0;
      flyers = [];
      sel = null;
      lastShop = null;
      dim = createDimTrack();
      stats.coinBuilds = 0;
      stats.dimStarts = 0;
      ctx.shopStats = () => ({ ...stats });
      if (!guardScreen(ctx, 'shop')) return;
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      lines = (ctx.raw.flavor && ctx.raw.flavor.shop) || {};
      pending = createPendingFlow(ctx, { ui, refresh: () => { hud.snap(); hud.refresh(tips); }, onSettled: () => { hud.snap(); hud.refresh(tips); } });
      ctx.assets.load((a) => (a.kind === 'relic' || a.kind === 'consum') && ctx.assets.status(a.id) !== 'loaded', { priority: 9 }); // 유물·소모품 아이콘 우선 로드
      makeSlots();
      syncDim();
      const three = curseRelicsHeld().length > 0; // 저주 유물이 있으면 「저주 유물 해제」 버튼이 세 번째로 붙는다(제거 서비스의 일부, 횟수 제한 공유)
      const bw = three ? 146 : 196;
      const step = three ? 154 : 208;
      const x0 = three ? 172 : 188;
      svcBtns = SERVICES.map((s, i) => ui.button({ x: x0 + i * step, y: SHOP_SVC.btnY, w: bw, h: SHOP_SVC.btnH, label: s.label, font: 'sm', onClick: () => openService(s.id) }));
      svcBtns.forEach((b, i) => { b.key2 = slotKey('svc', i); });
      relicBtn = three ? ui.button({ x: x0 + 2 * step, y: SHOP_SVC.btnY, w: bw, h: SHOP_SVC.btnH, label: `저주 유물 해제 ${shop().removeCurseRelicCost}`, font: 'sm', onClick: openRelicRemoval }) : null;
      buyBtn = ui.button({ x: 536, y: 262, w: 96, h: 34, label: '구매', font: 'md', variant: 'primary', hotkey: 'Enter', onClick: buySelected });
      buyBtn.disabled = true;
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
          if (ev && view) ctx.ui.toast(`「${coinNameText(view)}」의 ${result.face === 'H' ? '앞면' : '뒷면'}이 「${ctx.content.getCoin(ev.from).name}」의 것으로 바뀌었어요`, { tone: 'good', frames: 150 });
        } else if (view) ctx.ui.toast(`「${coinNameText(view)}」 ${action === 'remove' ? '제거' : action === 'merge' ? '합성' : '강화'} 완료`, { tone: 'good' });
        hud.refresh(tips);
      }
      serviceLayout();
    },
    update() {
      if (!ui) return;
      t++;
      syncDim();
      dim.tick();
      if (coach) coach.update();
      hud.update();
      ui.update();
      pending.update();
      if (buyBtn) { const bs = buyState(); buyBtn.label = bs.label; buyBtn.disabled = !bs.ok; buyBtn.priceText = (/(\d+)$/.exec(bs.label) || [])[1] || ''; }
      const hw = ui.hovered();
      hoverKey = hw && (hw.skey || hw.key2) ? (hw.skey || hw.key2) : null;
      focus.update(hoverKey, t);
      if (detailKey && detailKey !== panelKey()) detailKey = null;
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
      drawPanel(g, 'ui_frame_warm', 164, 34, 366, 118, { alpha: 0.9 });
      drawText(g, '코인', 174, 38, { font: 'sm', color: C.yellow_3, shadow: true });
      drawPanel(g, 'ui_frame_warm', 534, 34, 98, 118, { alpha: 0.9 });
      drawText(g, '유물', 544, 38, { font: 'sm', color: C.yellow_3, shadow: true });
      drawPanel(g, 'ui_frame_cool', 164, 156, 468, 50, { alpha: 0.9 });
      drawText(g, '소모품', 174, 158, { font: 'sm', color: C.cyan_3, shadow: true });
      drawPanel(g, 'ui_frame_act_mauve', 164, 208, 468, 50, { alpha: 0.9 });
      drawText(g, '서비스', 174, 210, { font: 'sm', color: C.lime_3, shadow: true });
      drawDetail(g);
      hud.render(g);
      drawEventBanner(g);
      ui.render(g);
      hud.renderTray(g);
      // 서비스 버튼 위 불가 표시
      [...svcBtns, relicBtn].forEach((b) => { if (b && b.warn) { g.globalAlpha = 0.45; g.fillStyle = PAL[0]; g.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6); g.globalAlpha = 1; } });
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
      if (ev.type === 'pointerdown') detailKey = null;
      if (ev.type === 'longpress' && ev.pointerType !== 'mouse') { const w = ui.widgetAt(ev.x, ev.y); if (w && w.kindOf === 'coin') { detailKey = w.skey; sel = w.skey; } }
      if (ev.type === 'pointerdown' && !ui.widgetAt(ev.x, ev.y)) sel = null;
      ui.onInput(ev);
    },
    exit() { ui = null; coach = null; },
  };

  function tips(u) {
    // FX57: 상점 칸(코인·유물·소모품)의 떠다니는 툴팁은 없다 — 하단 설명창이 호버·선택을 보여 준다(Shift/길게 누르기 = 패널 안 상세).
    SERVICES.forEach((s, i) => {
      const b = svcBtns[i];
      if (!b) return;
      u.tipRegion({ x: b.x, y: b.y, w: b.w, h: b.h }, [s.label, ...s.text], `svc${i}`);
    });
  }
}
