// 전투 보상(SCR_reward): 골드 팝(카운트업) · 코인 3택1(카드·앞/뒷/에지 효과·호버·툴팁·주머니로 빨려 들어가는 선택 연출) · 소모품 · 유물(정예 자동, 보스 3택1+대가) · 계속.
import { spinOpts } from '../coinrender.js';
import { josa, josaQ } from '../josa.js';
import { drawBackground, drawPanel, drawIcon, drawNumber } from '../gfx/sprites.js';
import { drawCoin, drawCoinTip } from '../gfx/coins.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, measureText, C, PAL } from '../text.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { createPicker } from '../runscreens/picker.js';
import { createPendingFlow } from '../runscreens/pending.js';
import { drawCoinCard, dimRect, drawGold, drawInflowChip } from '../runscreens/cards.js';
import { drawRelicChips, drawRelicAura, relicChipsWidth } from '../gfx/relicrarity.js';
import { splitRelicText, rewardCoinEntry, rewardCoinId, rewardRelicEntries, COIN_BUNDLE_LINE } from '../runscreens/model.js';
import { autoCardLayout, panelHeightFor } from '../runscreens/relic_fit.js';
import { COIN_AREA, rewardRight, RIGHT_W } from '../runscreens/reward_layout.js';
import { ITEM_TAGS, ITEM_FULL_NOTE } from '../runscreens/item_row.js';
import { flyPose, flyTicks, FLY } from '../runscreens/flytray.js';
import { startCoach } from '../tutorial/run_coach.js';
import { drawKeywordText, drawKeywordLayout, keywordPanelTip, hasKeywords } from '../keywords/draw.js';
import { HELP_LINE } from '../strat.js';

const TITLES = { normal: '승리!', elite: '정예 격파!', boss: '보스 격파!', event: '이벤트 보상' };

/** FX29b: 건너뛰기 보상 한 줄 — 전투 보상(골드·코인·유물)과 따로 보여 준다. 금액 기록이 없는 옛 저장은 null. */
export function skipRewardLine(r) {
  const cr = r && r.coinResult;
  return cr && cr.result === 'skipped' && Number.isFinite(cr.gold) ? `코인을 건너뛰고 +${cr.gold} 칩` : null;
}

/** 코인 보상을 마친 뒤 문구(엔진 coinResult 정본). 기록이 없는 옛 저장은 중립 문구. */
export function coinResultText(r) {
  const res = r && r.coinResult && r.coinResult.result;
  if (res === 'skipped') return '코인을 건너뛰고 칩을 받았어요';
  if (res === 'picked') return '코인을 주머니에 넣었어요';
  return '코인 보상을 마쳤어요';
}

export function createRewardScene(ctx) {
  let ui = null;
  let hud = null;
  let pending = null;
  let coinPicker = null;
  let relicPicker = null;
  let itemPicker = null;
  let skipBtn = null;
  let autoHover = false;
  let autoSel = false;
  let autoDown = false;
  let relicSkipBtn = null;
  let goBtn = null;
  let t = 0;
  let goldPop = null;
  let chosen = null;
  let flavor = '';
  let leaving = false;
  let coach = null;
  let relicFly = null; // FX55: 자동 유물 카드가 유물 줄로 날아가는 중 { t, from, to, idx }
  let landFlash = null; // 도착 칸 반짝 { i, t }
  let takeGuard = 0; // 유물 수령 직후 연타가 올라온 소모품 칸을 받지 않도록 잠깐 입력을 막는다(틱)
  let itemSlide = null; // 유물 카드가 빠진 뒤 소모품 칸이 올라오는 중 { t, dy }

  const run = () => ctx.state.run;
  const rw = () => run().reward;
  const pick = (arr, n) => arr[n % arr.length];
  const itemsFull = () => run().items.every(Boolean);

  /** 오른쪽 패널 좌표(코인 영역 x12~428 과 겹치지 않는다 — reward_layout.js). */
  function rl() {
    const r = rw();
    const gone = r.taken.relic && !r.relicSkipped; // FX55: 받은 유물 카드는 화면에서 빠진다
    const relicN = gone ? 0 : r.relics.length + (r.relicAuto ? 0 : (r.release ?? []).length ? 1 : 0);
    return rewardRight({ relicMode: !relicN ? 'none' : r.relicAuto ? 'auto' : 'pick', relicN, hasItem: !!r.item, itemNote: !!r.item && !r.taken.item && itemsFull(), hasGold: r.gold > 0, relicH: r.relicAuto && r.relics.length ? panelHeightFor(ctx.content.getRelic(r.relics[0]), RIGHT_W) : 76 });
  }

  function refresh() {
    const r = rw();
    if (!r) { routeRun(ctx); return; }
    // 정예 자동 유물 패널: 가리키면 키워드 패널(보스 3택1·소모품은 picker 가 처리)
    hud.refresh((u) => {
      if (r.relics.length && r.relicAuto && !r.taken.relic && hasKeywords([ctx.content.getRelic(r.relics[0]).text])) u.tipRegion(rl().relic, keywordPanelTip([ctx.content.getRelic(r.relics[0]).text]), 'auto_relic');
      // FX30: 방금 주머니에 넣은 코인 카드 — 가리키면(터치: 길게 누르면) 지금 주머니 속 모습(강화 묶음 포함)의 전체 정보
      u.tipRegion({ x: 168, y: 100, w: 104, h: 140 }, (g, anchor) => {
        if (!chosen || coinPicker.active) return;
        const cards = run().pouch.cards.filter((c) => c.id === chosen.view.id);
        const view = cards.length ? ctx.content.coinView(cards[cards.length - 1]) : chosen.view;
        drawCoinTip(g, view, anchor, { prefer: ctx.touch ? 'above' : 'right' });
      }, 'rw_chosen', { coin: true });
      // HW-29: 숨은 규칙(같은 코인 3장이면 보상에서 빠짐)은 플레이버가 아니라 제목 줄 툴팁으로 알린다
      if (!r.taken.coins && r.coins.length) u.tipRegion({ x: COIN_AREA.x, y: COIN_AREA.y - 36, w: COIN_AREA.w, h: 36 }, ['보상 코인', '주머니에 같은 코인이 3장 있으면 그 코인은 보상에 더 나오지 않아요.', ...(!r.taken.relic && r.relics.length ? [`카드를 눌러 받아요. 받지 않으면 사라져요.${relicSkipGold() > 0 ? ` 받지 않으면 칩 +${relicSkipGold()}.` : ''}`] : []), HELP_LINE], 'rw_dup');
    });
    hud.syncLabels();
    // 코인
    if (!r.taken.coins && r.coins.length) {
      coinPicker.open({
        title: '코인을 하나 골라요', info: true, sub: r.coins.some((c) => typeof c === 'object') ? COIN_BUNDLE_LINE : flavor, entries: r.coins.map((c, i) => rewardCoinEntry(c, !!(r.coinMarks && r.coinMarks[i]))), target: () => hud.pouchTarget(),
        onPick: (i) => { const res = runAct(ctx, { type: 'takeCoin', index: i }); if (res) { chosen = { view: ctx.content.coinView({ id: rewardCoinId(r.coins[i]), up: { H: 0, T: 0 }, merged: false }), t: 0 }; hud.bumpPouch(); } coinPicker.close(); if (!pending.check()) refresh(); },
      });
    } else coinPicker.close();
    // 유물(보스 선택형)
    if ((r.relics.length || (r.release ?? []).length) && !r.relicAuto && !r.taken.relic) {
      const entries = rewardRelicEntries(r);
      relicPicker.open({
        title: '', entries, target: (e) => hud.relicTarget(e.release ? Math.max(0, run().relics.length - 1) : run().relics.length - 1),
        // FX55: 받는 순간 상태 확정 → 카드가 유물 줄로 날아가고 나머지는 사라진다. 해제형은 기존처럼 연출 뒤 확정.
        commit: (i, e) => {
          if (e.release) return undefined;
          const slide = slideFrom();
          if (!runAct(ctx, { type: 'takeRelic', index: i })) return false;
          hud.holdRelics(1);
          startSlide(slide);
          return true;
        },
        onDone: () => { land(run().relics.length - 1); relicPicker.close(); hud.snap(); if (!pending.check()) refresh(); },
        onPick: (i) => {
          const e = entries[i];
          const finish = (res) => { relicPicker.close(); if (res) hud.snap(); if (!pending.check()) refresh(); };
          if (e.release && e.releaseIds.length > 1) { // 해제할 저주 유물을 고른다(선택기 항목은 첫 유물 대표 행)
            ui.modal({ title: '해제할 저주 유물', body: '이 유물을 받지 않는 대신 하나를 떼어 내요.', width: 400, buttons: [...e.releaseIds.slice(0, 3).map((id) => ({ label: ctx.content.getRelic(id).name, onClick: () => finish(runAct(ctx, { type: 'releaseRelic', relicId: id })) })), { label: '돌아가기', onClick: () => refresh() }] });
            return;
          }
          finish(e.release ? runAct(ctx, { type: 'releaseRelic', relicId: e.id }) : runAct(ctx, { type: 'takeRelic', index: i }));
        },
      });
    } else relicPicker.close();
    // 소모품
    if (r.item && !r.taken.item) {
      itemPicker.setRect(rl().item);
      itemPicker.open({
        title: '', entries: [{ kind: 'item', id: r.item, tag: itemsFull() ? ITEM_TAGS.replace : ITEM_TAGS.plain }], target: () => hud.itemTarget(),
        onPick: () => { const res = runAct(ctx, { type: 'takeItem' }); itemPicker.close(); if (res && !pending.check()) refresh(); },
      });
    } else itemPicker.close();
    // FX37/FX40: 유물 받지 않기 — 카드를 눌러 받고, 받지 않기는 작은 보조 버튼(자동·선택형 공통)
    const relicOpen = !r.taken.relic && (r.relics.length > 0 || (r.release ?? []).length > 0);
    if (!(relicOpen && r.relicAuto)) { autoHover = false; autoSel = false; autoDown = false; }
    relicSkipBtn.hidden = !relicOpen;
    relicSkipBtn.label = relicSkipLabel();
    skipBtn.hidden = r.taken.coins || !r.coins.length;
    skipBtn.label = `건너뛰기 +${ctx.content.constants.SKIP_GOLD + run().modifiers.skipGoldBonus}`;
    const allDone = r.taken.coins && r.taken.item && r.taken.relic;
    goBtn.variant = allDone ? 'primary' : 'normal';
  }

  const relicSkipGold = () => (ctx.content.constants.RELIC_SKIP_GOLD ?? ctx.content.constants.SKIP_GOLD) | 0;
  const relicSkipLabel = () => (relicSkipGold() > 0 ? `받지 않기 +${relicSkipGold()}` : '받지 않기');

  /** FX40: 자동 유물 카드 = 버튼. 소모품 카드(picker)와 같은 규칙 — 마우스 클릭=수령, 터치 첫 탭=강조·한 번 더 탭=수령. */
  const autoOpen = () => { const r = rw(); return !!(r && r.relicAuto && r.relics.length && !r.taken.relic && !r.relicSkipped); };
  const onAutoCard = (ev) => {
    if (!autoOpen()) return false;
    const rc = rl().relic;
    if (!rc || ev.x === undefined) return false;
    const inside = ev.x >= rc.x && ev.x < rc.x + rc.w && ev.y >= rc.y && ev.y < rc.y + rc.h;
    if (ev.type === 'pointermove') {
      const touch = ev.pointerType === 'touch';
      if (inside && !autoHover && !touch) ctx.audio.playSfx('sfx_ui_hover');
      autoHover = inside && !touch;
      return inside;
    }
    if (ev.type === 'pointerdown' && ev.button === 0) { autoDown = inside; return inside; }
    if (ev.type === 'pointerup') {
      const was = autoDown;
      autoDown = false;
      if (!inside || !was || ev.afterLongPress || ev.dragged) return inside;
      if (ev.pointerType === 'touch' && !autoSel) { autoSel = true; ctx.audio.playSfx('sfx_ui_click'); return true; }
      takeAutoRelic();
      return true;
    }
    if (ev.type === 'longpress') { if (inside) autoSel = true; return inside; }
    if (ev.type === 'keydown' && (ev.key === 'Enter' || ev.key === ' ' || ev.key === '1') && !ui.focused()) { takeAutoRelic(); return true; }
    return false;
  };

  /** FX55: 유물 카드가 빠지면 소모품 칸이 올라온다 — 빠지기 전 위치를 재 두었다가 부드럽게 이어 붙인다. */
  const slideFrom = () => { const it = rl().item; return it ? it.y : null; };
  function startSlide(oldY) {
    takeGuard = 24;
    const it = rl().item;
    itemSlide = oldY != null && it && oldY !== it.y && !ctx.cycle.reduceFx ? { t: 0, dy: oldY - it.y } : null;
  }
  /** 유물 줄 i 번째 칸에 도착: 줄에 나타나고 한 번 반짝. */
  function land(i) {
    hud.holdRelics(0);
    landFlash = { i, t: 0 };
    refresh(); // 새 칸 툴팁까지 다시 건다
  }

  function takeAutoRelic() {
    if (relicFly) return;
    const rc = { ...rl().relic };
    const slide = slideFrom();
    const n0 = run().relics.length;
    const res = runAct(ctx, { type: 'takeRelic', index: 0 });
    if (!res) return;
    ctx.audio.playSfx('sfx_relic_get');
    autoHover = false; autoSel = false; autoDown = false;
    hud.snap();
    if (run().relics.length > n0) { // 상태는 이미 확정 — 카드는 연출만 남는다
      hud.holdRelics(1);
      relicFly = { t: 0, from: rc, idx: run().relics.length - 1, to: hud.relicTarget(run().relics.length - 1), rel: ctx.content.getRelic(res.run.relics[res.run.relics.length - 1]) };
    }
    refresh();
    startSlide(slide);
    if (!relicFly) pending.check();
  }

  function proceed() {
    const r = rw();
    // 주인님 결정(2026-12-29): 받지 않은 코인·유물·소모품은 묻지 않고 그대로 사라진다(확인 모달 없음).
    const res = runAct(ctx, { type: 'proceed' });
    if (!res) return;
    leaving = true;
    routeRun(ctx, res.run);
  }

  function drawFlyingAuto(g) {
    const f = relicFly;
    const pose = flyPose({ from: f.from, to: f.to, t: f.t, reduceFx: ctx.cycle.reduceFx });
    if (pose.alpha <= 0) return;
    g.save();
    g.globalAlpha = pose.alpha;
    g.translate(Math.round(pose.x), Math.round(pose.y));
    g.scale(pose.scale, pose.scale);
    g.translate(-(f.from.x + (f.from.w >> 1)), -(f.from.y + (f.from.h >> 1)));
    drawAutoRelic(g, f.from);
    g.restore();
  }

  function drawAutoRelic(g, rc) {
    const r = rw();
    const rel = ctx.content.getRelic(r.relics[0]);
    const hot = (autoHover || autoSel) && !r.taken.relic && !r.relicSkipped;
    drawPanel(g, hot ? 'ui_frame_neon' : 'ui_frame_warm', rc.x, rc.y, rc.w, rc.h);
    if (r.relicSkipped) g.globalAlpha = 0.45; // 받지 않은 유물은 흐리게
    // 라벨은 패널 맨 윗줄 배지로 분리(이름과 같은 줄에 두지 않는다)
    const skipped = !!r.relicSkipped;
    drawText(g, skipped ? '유물을 받지 않았어요' : r.taken.relic ? '유물 획득' : '유물을 받을까요?', rc.x + 10, rc.y + 6, { font: 'sm', color: skipped ? C.mauve_2 : r.taken.relic ? C.lime_3 : C.cyan_3, shadow: true });
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 10) * 2);
    drawRelicAura(g, rel, rc.x + 34, rc.y + 46 + bob, 48, { reduceFx: ctx.cycle.reduceFx, clip: { x: -32, y: -28, w: 64, h: 58 } });
    drawIcon(g, rel.art, rc.x + 10, rc.y + 22 + bob, { scale: 2 });
    // FX38: 이름·칩·본문·대가 줄 좌표는 relic_fit 이 잰 값 — 칩 줄과 본문은 세로로 갈라져 겹치지 않고, 패널 높이(rc.h)가 설명 길이를 따른다.
    const L = autoCardLayout(rel, rc.w);
    drawText(g, L.head.nameLines.join('\n'), rc.x + L.name.x, rc.y + L.name.y, { font: 'md', color: C.yellow_3, shadow: true, lineHeight: 12 });
    drawInflowChip(g, rc.x + L.chips.x + relicChipsWidth(rel) + 3, rc.y + L.chips.y, rel);
    drawRelicChips(g, rc.x + L.chips.x, rc.y + L.chips.y, rel);
    drawKeywordLayout(g, L.body.kl, rc.x + L.body.x, rc.y + L.body.y, { font: 'sm', color: C.white, shadow: true });
    if (L.cost) drawKeywordLayout(g, L.cost.kl, rc.x + L.cost.x, rc.y + L.cost.y, { font: 'sm', color: C.orange_3, shadow: true }); // FX37: 받기 전에 단점이 보인다
    g.globalAlpha = 1;
  }

  return {
    enter() {
      t = 0;
      leaving = false;
      chosen = null;
      if (!guardScreen(ctx, 'reward')) return;
      ui = createUi(ctx);
      hud = createRunHud(ctx, ui);
      const r = rw();
      // FX24-1: 결과 문구의 정본은 엔진 기록(reward.coinResult). 재진입(확인 창·이어하기)에도 '고른 코인' 장면을 복원한다
      if (r && r.coinResult && r.coinResult.result === 'picked') chosen = { view: ctx.content.coinView({ id: r.coinResult.id, up: { H: 0, T: 0 }, merged: false }), t: 60 };
      const lines = (ctx.raw.flavor && ctx.raw.flavor.reward) || {};
      flavor = lines.coin ? pick(lines.coin, run().stats.floors + run().act) : '';
      const L = rl();
      coinPicker = createPicker(ctx, ui, COIN_AREA, { layout: 'cols', deferTip: true });
      relicPicker = createPicker(ctx, ui, L.relic || { x: 440, y: 92, w: 192, h: 64 }, { layout: 'rows', rowH: L.rowH, deferFly: true });
      itemPicker = createPicker(ctx, ui, L.item || { x: 440, y: 92, w: 192, h: 64 }, { layout: 'rows', rowH: L.rowH });
      pending = createPendingFlow(ctx, { ui, refresh, onSettled: () => refresh() });
      skipBtn = ui.button({ ...L.skip, label: '건너뛰기', font: 'sm', onClick: () => {
        const res = runAct(ctx, { type: 'skipCoins' }); // 주인님 결정: 다시 묻지 않는다
        if (res) { ctx.audio.playSfx('sfx_gold'); hud.snap(); refresh(); }
      } });
      relicSkipBtn = { hidden: true }; // 주인님 결정: 유물은 「계속」을 누르면 받지 않고 넘어간다 — 별도 버튼 없음
      goBtn = ui.button({ ...L.go, label: '계속', variant: 'normal', hotkey: 'c', onClick: proceed });
      goldPop = r.gold > 0 ? { n: r.gold, shown: 0, hold: 0 } : null;
      refresh();
      coach = startCoach(ctx, 'reward', {
        coins: () => (coinPicker.active ? { ...COIN_AREA } : null),
        skip: () => (skipBtn.hidden ? null : { ...L.skip }),
        gold: () => (goldPop ? { ...L.gold } : null),
        go: { ...L.go },
      }, { gate: () => !pending.active && !ui.hasModal() });
      if (r.kind === 'boss') ctx.audio.playBgm('bgm_victory', { loop: false });
      if (!ctx.cycle.reduceFx && r.kind !== 'normal') ctx.fx.burst('star', 220, 44, { count: 14, speed: 1.6 });
      ctx.audio.playSfx('sfx_gold');
      if (pending.check()) return;
    },
    onResume(result) { if (pending && !pending.onResume(result)) { hud.snap(); refresh(); } },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      hud.update();
      ui.update();
      pending.update();
      if (!pending.active) { coinPicker.update(); relicPicker.update(); itemPicker.update(); }
      if (goldPop && goldPop.shown < goldPop.n) {
        goldPop.shown = Math.min(goldPop.n, goldPop.shown + Math.max(1, Math.ceil(goldPop.n / 30)));
        if (t % 3 === 0) ctx.audio.playSfx('sfx_coin_tick');
      }
      if (chosen) chosen.t++;
      if (takeGuard > 0) takeGuard--;
      if (relicFly) {
        relicFly.t++;
        if (relicFly.t % 2 === 0 && relicFly.t > FLY.lift && relicFly.t < flyTicks(false) && !ctx.cycle.reduceFx) {
          const p = flyPose({ from: relicFly.from, to: relicFly.to, t: relicFly.t });
          ctx.fx.burst('spark', p.x, p.y, { count: 1 });
        }
        if (relicFly.t >= flyTicks(ctx.cycle.reduceFx)) { const i = relicFly.idx; relicFly = null; ctx.audio.playSfx('sfx_relic_get'); land(i); pending.check(); }
      }
      if (landFlash) {
        landFlash.t++;
        const k = 1 - landFlash.t / FLY.flash;
        hud.flashRelic(landFlash.i, k > 0 && (ctx.cycle.reduceFx || landFlash.t % 4 < 3) ? k : 0);
        if (landFlash.t >= FLY.flash) { hud.flashRelic(-1, 0); landFlash = null; }
      }
      if (itemSlide) {
        itemSlide.t++;
        const it = rl().item;
        if (it && itemSlide.t < 14) itemPicker.setRect({ ...it, y: it.y + Math.round(itemSlide.dy * (1 - itemSlide.t / 14) ** 2) });
        else { if (it) itemPicker.setRect(it); itemSlide = null; }
      }
    },
    render(g) {
      if (!ui) return;
      const r = rw();
      if (!r) return;
      const a = ctx.content.getAct(run().act);
      drawBackground(g, a.bg, ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, dim: 0.4 });
      dimRect(g, 0, 0, 640, 360, 0.35);
      drawText(g, TITLES[r.kind] || '보상', 220, 40, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      // 골드 팝
      if (goldPop) {
        drawPanel(g, 'ui_frame_warm', 440, 38, 192, 44);
        const pulse = goldPop.shown < goldPop.n && !ctx.cycle.reduceFx ? (t % 6 < 3 ? 1 : 0) : 0;
        drawNumber(g, `+${goldPop.shown}`, 452, 48 - pulse, { sheet: 'fx_num_luck', scale: 3 });
        drawText(g, '칩', 626, 50, { font: 'md', align: 'right', color: C.yellow_3, shadow: true });
        drawGold(g, run().gold, 626, 66, { font: 'sm', align: 'right', color: C.cream });
      }
      // 코인 영역
      if (coinPicker.active) coinPicker.render(g);
      else if (chosen) {
        const by = Math.round(Math.sin(chosen.t / 18) * 3);
        drawCoinCard(g, chosen.view, 172, 108 + by, { scale: 2, ...spinOpts(chosen.t, ctx.cycle.reduceFx), clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
        drawText(g, `${josaQ(chosen.view.name, '을/를')} 주머니에 넣었어요`, 220, 252, { font: 'md', align: 'center', color: C.white, shadow: true });
        drawText(g, `주머니 ${run().pouch.cards.length}장`, 220, 270, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      } else if (r.taken.coins && r.coins.length) {
        const sk = skipRewardLine(r);
        if (sk) { // FX29b: 건너뛰기 보상 — 전투 보상 칸(오른쪽 +골드)과 분리된 한 줄
          drawPanel(g, 'ui_frame_cool', 80, 160, 280, 46);
          drawText(g, '건너뛰기 보상', 220, 166, { font: 'sm', align: 'center', color: C.cyan_3, shadow: true });
          drawText(g, sk, 220, 182, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
        } else drawText(g, coinResultText(r), 220, 180, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      } else if (!r.coins.length) {
        drawText(g, '이번에는 코인이 없어요', 220, 180, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      }
      // 유물·소모품
      if (r.relics.length && r.relicAuto && (!r.taken.relic || r.relicSkipped)) {
        drawAutoRelic(g, rl().relic);
        if (autoOpen()) { // 받지 않기 버튼 줄 왼쪽: 받는 방법 안내(소모품·선택기와 같은 문구)
          const sb = rl().relicSkip;
          if (sb) drawText(g, autoSel ? '한 번 더 누르면 받아요' : '카드를 눌러 받아요', 440, sb.y + 8, { font: 'sm', color: autoSel ? C.lime_3 : C.mauve_2, shadow: true });
        }
      }
      if (relicPicker.active) relicPicker.render(g);
      if (relicPicker.active && rl().relicSkip) drawText(g, '카드를 눌러 받아요', 440, rl().relicSkip.y + 8, { font: 'sm', color: C.mauve_2, shadow: true });
      else if (r.relicSkipped && !r.relicAuto && rl().relic) { const rc = rl().relic; drawText(g, '유물을 받지 않았어요', rc.x + (rc.w >> 1), rc.y + 8, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true }); }
      if (itemPicker.active) itemPicker.render(g);
      if (itemPicker.active && rl().itemNote) drawText(g, ITEM_FULL_NOTE, rl().itemNote.x, rl().itemNote.y, { font: 'sm', color: C.mauve_2, shadow: true });
      if (r.taken.item && r.item && !itemPicker.active) { const ir = rl().item; if (ir) drawText(g, '소모품을 받았어요', ir.x + (ir.w >> 1), ir.y + 24, { font: 'sm', align: 'center', color: C.cyan_3, shadow: true }); }
      hud.render(g);
      ui.render(g);
      hud.renderTray(g);
      relicPicker.renderFlyTop(g); // FX55: 날아가는 유물 카드는 HUD 위로
      if (relicFly) drawFlyingAuto(g);
      if (!ui.hasModal()) coinPicker.renderTip(g); // 코인 툴팁은 오른쪽 패널·버튼 위(최상단) — 확인 창 위로는 올라오지 않는다
      pending.render(g);
      if (coach) coach.render(g);
      void PAL;
      void drawCoin;
    },
    onInput(ev) {
      if (!ui || leaving) return;
      if (ui.hasModal()) { ui.onInput(ev); return; } // 확인 창이 떠 있으면 뒤 카드·HUD 는 입력을 받지 않는다
      if (coach && coach.onInput(ev)) return;
      if (pending.active) { pending.onInput(ev); return; }
      if (hud.onPointer(ev)) return;
      if (onAutoCard(ev)) return;
      if (coinPicker.onInput(ev) || relicPicker.onInput(ev) || (takeGuard > 0 ? false : itemPicker.onInput(ev))) return;
      ui.onInput(ev);
    },
    /** QA: 보상 코인 카드 칸 [{id, x, y}](칸 중심, 논리 좌표). */
    debugCells() { return coinPicker.active ? coinPicker.cellRects().map((c, i) => ({ id: rw().coins[i] && (rw().coins[i].id || rw().coins[i]), x: c.x + (c.w >> 1), y: c.y + (c.h >> 1) })) : []; },
    exit() { ui = null; coach = null; },
  };
}
