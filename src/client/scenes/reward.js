// 전투 보상(SCR_reward): 골드 팝(카운트업) · 코인 3택1(카드·앞/뒷/에지 효과·호버·툴팁·주머니로 빨려 들어가는 선택 연출) · 소모품 · 유물(정예 자동, 보스 3택1+대가) · 계속.
import { drawBackground, drawPanel, drawIcon, drawNumber } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { createUi } from '../gfx/widgets.js';
import { drawText, C, PAL } from '../text.js';
import { createRunHud } from '../runscreens/hud.js';
import { runAct, routeRun, guardScreen } from '../runscreens/flow.js';
import { createPicker } from '../runscreens/picker.js';
import { createPendingFlow } from '../runscreens/pending.js';
import { drawCoinCard, dimRect, drawGold } from '../runscreens/cards.js';
import { splitRelicText } from '../runscreens/model.js';
import { startCoach } from '../tutorial/run_coach.js';

const TITLES = { normal: '승리!', elite: '정예 격파!', boss: '보스 격파!', event: '이벤트 보상' };

export function createRewardScene(ctx) {
  let ui = null;
  let hud = null;
  let pending = null;
  let coinPicker = null;
  let relicPicker = null;
  let itemPicker = null;
  let skipBtn = null;
  let goBtn = null;
  let t = 0;
  let goldPop = null;
  let chosen = null;
  let flavor = '';
  let leaving = false;
  let coach = null;

  const run = () => ctx.state.run;
  const rw = () => run().reward;
  const pick = (arr, n) => arr[n % arr.length];

  function layoutRight() {
    const r = rw();
    let y = 92;
    const rows = [];
    if (r.relics.length && !r.relicAuto) { rows.push('relic'); y += r.relics.length * 70; }
    else if (r.relics.length && r.relicAuto) y += 70;
    return { itemY: y, rows };
  }

  function refresh() {
    const r = rw();
    if (!r) { routeRun(ctx); return; }
    hud.refresh();
    hud.syncLabels();
    // 코인
    if (!r.taken.coins && r.coins.length) {
      coinPicker.open({
        title: '코인을 하나 고르세요', sub: flavor, entries: r.coins.map((id) => ({ kind: 'coin', id })), target: () => hud.pouchTarget(),
        onPick: (i) => { const res = runAct(ctx, { type: 'takeCoin', index: i }); if (res) { chosen = { view: ctx.content.coinView({ id: r.coins[i], up: { H: 0, T: 0 }, merged: false }), t: 0 }; hud.bumpPouch(); } coinPicker.close(); refresh(); },
      });
    } else coinPicker.close();
    // 유물(보스 선택형)
    if (r.relics.length && !r.relicAuto && !r.taken.relic) {
      relicPicker.open({
        title: '', entries: r.relics.map((id) => ({ kind: 'relic', id })), target: (e, i) => hud.relicTarget(run().relics.length + i),
        onPick: (i) => { const res = runAct(ctx, { type: 'takeRelic', index: i }); relicPicker.close(); if (res) hud.snap(); if (!pending.check()) refresh(); },
      });
    } else relicPicker.close();
    // 소모품
    const { itemY } = layoutRight();
    if (r.item && !r.taken.item) {
      const dst = createPickerRect(itemY);
      itemPicker.setRect(dst);
      itemPicker.open({
        title: '', entries: [{ kind: 'item', id: r.item, tag: '소모품' }], target: () => hud.itemTarget(),
        onPick: () => { const res = runAct(ctx, { type: 'takeItem' }); itemPicker.close(); if (res && !pending.check()) refresh(); },
      });
    } else itemPicker.close();
    skipBtn.hidden = r.taken.coins || !r.coins.length;
    skipBtn.label = `건너뛰기 +${ctx.content.constants.SKIP_GOLD + run().modifiers.skipGoldBonus}`;
    const allDone = r.taken.coins && r.taken.item && r.taken.relic;
    goBtn.variant = allDone ? 'primary' : 'normal';
  }

  const createPickerRect = (y) => ({ x: 440, y, w: 192, h: 70 });

  function proceed() {
    const r = rw();
    const leftovers = [];
    if (!r.taken.coins && r.coins.length) leftovers.push('코인');
    if (!r.taken.relic && r.relics.length && !r.relicAuto) leftovers.push('유물');
    if (!r.taken.item && r.item) leftovers.push('소모품');
    const go = () => {
      const res = runAct(ctx, { type: 'proceed' });
      if (!res) return;
      leaving = true;
      routeRun(ctx, res.run);
    };
    if (leftovers.length) {
      ui.modal({ title: '정말 계속할까요?', body: `${leftovers.join('·')}을(를) 아직 받지 않았어요. 계속하면 사라져요.`, buttons: [{ label: '계속', onClick: go }, { label: '돌아가기' }] });
    } else go();
  }

  function drawAutoRelic(g, y) {
    const r = rw();
    const rel = ctx.content.getRelic(r.relics[0]);
    drawPanel(g, 'ui_frame_warm', 440, y, 192, 64);
    const bob = ctx.cycle.reduceFx ? 0 : Math.round(Math.sin(t / 10) * 2);
    drawIcon(g, rel.art, 450, y + 8 + bob, { scale: 2 });
    drawText(g, rel.name, 506, y + 7, { font: 'md', color: C.yellow_3, shadow: true });
    drawText(g, '유물 획득!', 626, y + 8, { font: 'sm', color: C.lime_3, align: 'right', shadow: true });
    const { gain } = splitRelicText(rel.text);
    drawText(g, (gain.length ? gain.join(', ') : rel.text), 506, y + 23, { font: 'sm', color: C.white, shadow: true, maxWidth: 120 });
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
      const lines = (ctx.raw.flavor && ctx.raw.flavor.reward) || {};
      flavor = lines.coin ? pick(lines.coin, run().stats.floors + run().act) : '';
      coinPicker = createPicker(ctx, ui, { x: 12, y: 112, w: 416, h: 220 }, { layout: 'cols' });
      relicPicker = createPicker(ctx, ui, { x: 440, y: 92, w: 192, h: 210 }, { layout: 'rows', rowH: 64 });
      itemPicker = createPicker(ctx, ui, createPickerRect(92), { layout: 'rows', rowH: 64 });
      pending = createPendingFlow(ctx, { ui, refresh, onSettled: () => refresh() });
      skipBtn = ui.button({ x: 440, y: 324, w: 100, h: 28, label: '건너뛰기', font: 'sm', onClick: () => {
        const res = runAct(ctx, { type: 'skipCoins' });
        if (res) { ctx.audio.playSfx('sfx_gold'); hud.snap(); refresh(); }
      } });
      goBtn = ui.button({ x: 546, y: 324, w: 86, h: 28, label: '계속', variant: 'normal', hotkey: 'c', onClick: proceed });
      goldPop = r.gold > 0 ? { n: r.gold, shown: 0, hold: 0 } : null;
      refresh();
      coach = startCoach(ctx, 'reward', {
        coins: () => (coinPicker.active ? { x: 12, y: 112, w: 416, h: 220 } : null),
        skip: () => (skipBtn.hidden ? null : { x: 440, y: 324, w: 100, h: 28 }),
        gold: () => (goldPop ? { x: 440, y: 38, w: 192, h: 44 } : null),
        go: { x: 546, y: 324, w: 86, h: 28 },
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
        drawText(g, '별빛 조각', 626, 50, { font: 'md', align: 'right', color: C.yellow_3, shadow: true });
        drawGold(g, run().gold, 626, 66, { font: 'sm', align: 'right', color: C.cream });
      }
      // 코인 영역
      if (coinPicker.active) coinPicker.render(g);
      else if (chosen) {
        const by = Math.round(Math.sin(chosen.t / 18) * 3);
        drawCoinCard(g, chosen.view, 172, 108 + by, { scale: 2, frame: ctx.cycle.reduceFx ? 0 : Math.floor(chosen.t / 4) % 12, clock: ctx.cycle.clock, cycles: ctx.cycle.cycles });
        drawText(g, `「${chosen.view.name}」을(를) 주머니에 넣었어요`, 220, 252, { font: 'md', align: 'center', color: C.white, shadow: true });
        drawText(g, `주머니 ${run().pouch.cards.length}장`, 220, 270, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      } else if (r.taken.coins && r.coins.length) {
        drawText(g, '코인을 건너뛰고 별빛 조각을 받았어요', 220, 180, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      } else if (!r.coins.length) {
        drawText(g, '이번에는 코인이 없어요', 220, 180, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      }
      // 유물·소모품
      if (r.relics.length && r.relicAuto) drawAutoRelic(g, 92);
      if (relicPicker.active) relicPicker.render(g);
      if (itemPicker.active) itemPicker.render(g);
      if (r.taken.item && r.item && !itemPicker.active) drawText(g, '소모품을 받았어요', 536, 330 - 2, { font: 'sm', align: 'center', color: C.cyan_3, shadow: true });
      hud.render(g);
      ui.render(g);
      pending.render(g);
      if (coach) coach.render(g);
      void PAL;
      void drawCoin;
    },
    onInput(ev) {
      if (!ui || leaving) return;
      if (coach && coach.onInput(ev)) return;
      if (pending.active) { pending.onInput(ev); return; }
      if (hud.onPointer(ev)) return;
      if (coinPicker.onInput(ev) || relicPicker.onInput(ev) || itemPicker.onInput(ev)) return;
      ui.onInput(ev);
    },
    exit() { ui = null; coach = null; },
  };
}
