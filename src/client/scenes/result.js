// 결과: 승리(만화경 버스트·코인 비·bgm_victory) / 패배(테이프 정지·bgm_defeat) + 점수 분해 카운트업 + 신기록 + 해금 카드 + 세이브 정산.
import { createBackdrop } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawAsset, drawIcon, drawBackground } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, drawTextScaled, PAL, C } from '../text.js';
import { mulberry32 } from '../gfx/dissolve.js';
import { summarizeRun, createRun } from '../../shared/run.js';
import { sceneForRunScreen } from '../nav.js';
import { newSeed } from './speciesselect.js';
import { settleRun } from '../meta/settle.js';
import { scoreRows, resultStatCells, countUp, fmtNum } from '../meta/model.js';
import { drawAchBadge, rainbowAt } from '../meta/draw.js';
import { buildUnlockCards, cardIcon } from '../meta/unlockcards.js';

const ROW_START = 56;
const ROW_STEP = 12;
const ROW_FRAMES = 18;
const ROWS_DONE = ROW_START + 9 * ROW_STEP + 30;
const TOTAL_FRAMES = 40;
const CARD = { x: 104, y: 283, w: 128, h: 34, gap: 4, per: 4 };

export function createResultScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: 'bg_title', dim: 0.3, seed: 41, motes: 22 });
  let ui = null;
  let t = 0;
  let summary = null;
  let res = null;
  let rows = [];
  let cells = [];
  let actor = null;
  let species = null;
  let rain = [];
  let rnd = mulberry32(5);
  let snap = null;
  let cards = [];
  let page = 0;
  let shown = 0;
  let totalDone = false;
  let skipped = false;
  let rainViews = [];
  let left = false;
  let btnAgain = null;

  const victory = () => summary.victory;

  /** 보이는 해금 카드(현재 페이지·이미 등장한 것)에 이름+설명 툴팁(설명 안 키워드는 패널). */
  let tipSig = '';
  function syncCardTips() {
    const sig = `${page}|${shown}|${cards.length}`;
    if (sig === tipSig) return;
    tipSig = sig;
    ui.clearTips();
    const first = page * CARD.per;
    cards.slice(first, first + CARD.per).forEach((c, k) => {
      if (first + k >= shown || !c.text) return;
      ui.tipRegion({ x: CARD.x + k * (CARD.w + CARD.gap), y: CARD.y, w: CARD.w, h: CARD.h }, [c.title, c.text], `unlock${first + k}`);
    });
  }

  function say(i) {
    const c = cards[i];
    if (!c) return;
    ctx.audio.playSfx(c.type === 'ach' ? 'sfx_achievement' : 'sfx_unlock');
    if (c.toast) ctx.ui.toast(c.toast, { tone: 'good', frames: 140 });
  }

  function reveal() {
    // 카드 순차 등장: 최대 6개 토스트(큐 한도 3 → 간격 두고)
    cards.forEach((c, i) => {
      ctx.tweens.wait(i * 26, () => { shown = Math.max(shown, i + 1); if (i < 6) say(i); });
    });
  }

  function leave(dest) {
    if (left) return;
    left = true;
    ctx.audio.playSfx('sfx_ui_click');
    ctx.state.endRun();
    ctx.state.run = null;
    dest();
  }

  function again() {
    leave(() => {
      const save = ctx.state.save;
      if (summary.daily || !save.unlocks.species.includes(summary.speciesId)) { ctx.scenes.go('speciesSelect'); return; }
      const { run } = createRun(ctx.content, { seed: newSeed(), speciesId: summary.speciesId, dose: Math.min(summary.dose, save.unlocks.doseMax), unlocks: { coins: save.unlocks.coins, relics: save.unlocks.relics } });
      ctx.state.commitRun(run);
      ctx.scenes.go(sceneForRunScreen(run.screen));
    });
  }

  function skip() {
    if (skipped) return;
    skipped = true;
    t = Math.max(t, ROWS_DONE + TOTAL_FRAMES + 10);
    shown = cards.length;
  }

  return {
    enter(_c, params) {
      const p = params || {};
      const run = p.run || ctx.state.run;
      summary = p.summary || (run && run.outcome ? summarizeRun(ctx.content, run) : null);
      if (!summary) { ctx.scenes.go('hub'); return; }
      tipSig = '';
      t = 0; left = false; skipped = false; shown = 0; totalDone = false; page = 0; snap = { ...ctx.cycle.clock };
      ui = createUi(ctx);
      ctx.cycle.stage = 0;
      // 정산: 세이브에 즉시 병합(새로고침해도 이중 정산되지 않도록 런을 비운다)
      res = settleRun(ctx.content, ctx.state.save, summary, { run, now: Date.now() });
      ctx.state.setSave(res.save);
      ctx.state.run = null;
      rows = scoreRows(summary);
      cells = resultStatCells(summary);
      cards = buildUnlockCards(ctx.content, res);
      species = ctx.content.getSpecies(summary.speciesId);
      actor = new AlienActor({ id: species.sprite, x: 112, y: 198, scale: 2, seed: 17 });
      rnd = mulberry32(summary.score.total + 7);
      rain = [];
      const pool = ctx.content.listCoins({ rarity: 'common' }).slice(0, 12);
      rainViews = pool.map((c) => ctx.content.coinView({ id: c.id }));
      if (victory()) {
        ctx.audio.playBgm('bgm_victory', { loop: false });
        ctx.tweens.wait(60 * 14, () => ctx.audio.playBgm('bgm_result'));
        ctx.fx.play('fx_burst_kaleido', 320, 44, { scale: 3 });
        ctx.fx.play('fx_shockwave', 320, 44, { scale: 2, delay: 3 });
        ctx.fx.play('fx_burst_kaleido', 120, 70, { scale: 2, delay: 10, recolor: 'cyan' });
        ctx.fx.play('fx_burst_kaleido', 520, 70, { scale: 2, delay: 16, recolor: 'lime' });
        ctx.audio.playSfx('sfx_resonance');
      } else {
        ctx.audio.playBgm('bgm_defeat', { loop: false });
        ctx.tweens.wait(60 * 10, () => ctx.audio.playBgm('bgm_result'));
        ctx.audio.playSfx('sfx_bust');
        actor.emote('sweat');
      }
      ui.button({ x: 12, y: 328, w: 112, h: 28, label: '로비로', hotkey: 'Escape', onClick: () => leave(() => ctx.scenes.go('hub')) });
      btnAgain = ui.button({ x: 132, y: 328, w: 140, h: 28, label: '한 판 더', variant: 'primary', hotkey: 'Enter', onClick: again });
      ui.button({ x: 516, y: 328, w: 112, h: 28, label: '도감 보기', onClick: () => ctx.scenes.push('codex') });
      ctx.tweens.wait(ROWS_DONE + TOTAL_FRAMES + 8, reveal);
    },
    update() {
      if (!summary) return;
      t++;
      const rf = ctx.cycle.reduceFx;
      // 배경: 승리 = 계속 흐름 / 패배 = 테이프 정지(갱신 간격이 점점 늘어 멈춘다)
      if (victory() || rf) backdrop.update();
      else if (t < 70 && t % (1 + Math.floor(t / 7)) === 0) { backdrop.update(); snap = { ...ctx.cycle.clock }; }
      actor.setReduceFx(rf);
      actor.update();
      if (victory() && t === 30) actor.emote('star');
      if (victory() && t === 120) actor.emote('heart');
      // 코인 비
      if (victory() && t < 210 && t % 3 === 0 && rain.length < 48) {
        const v = Math.floor(rnd() * rainViews.length);
        rain.push({ x: 8 + Math.floor(rnd() * 600), y: -34, vy: 2 + rnd() * 2.2, ph: Math.floor(rnd() * 12), v, life: 0 });
      }
      for (const c of rain) { c.y += c.vy; c.life++; }
      rain = rain.filter((c) => c.y < 372);
      // 소리: 점수 행 틱
      if (t >= ROW_START && t < ROW_START + 9 * ROW_STEP && (t - ROW_START) % ROW_STEP === 0) ctx.audio.playSfx('sfx_coin_tick');
      if (t === ROWS_DONE && !totalDone) { totalDone = true; ctx.audio.playSfx('sfx_cashout'); if (res.records.score && victory()) ctx.fx.text('신기록!', 548, 128, { color: C.yellow_3, ticks: 50 }); }
      if (t === 8) ctx.audio.playSfx(victory() ? 'sfx_mult_up' : 'sfx_trip_down');
      // 카드 페이지 자동 넘김
      if (cards.length > CARD.per && shown >= cards.length && t % 200 === 0) page = (page + 1) % Math.ceil(cards.length / CARD.per);
      syncCardTips();
      ui.update();
    },
    render(g) {
      if (!summary) return;
      const rf = ctx.cycle.reduceFx;
      if (victory() || rf || !snap) backdrop.render(g);
      else {
        drawBackground(g, 'bg_title', snap, { reduceFx: false, camera: { x: 0, y: 0 } });
        g.globalAlpha = Math.min(0.62, 0.3 + t / 120);
        g.fillStyle = PAL[0];
        g.fillRect(0, 0, 640, 360);
        g.globalAlpha = 1;
      }
      const bannerText = victory() ? '승리!' : '패배';
      // 배너
      const pop = [0, 2, 4, 3];
      const sc = t < 9 ? pop[Math.min(3, Math.floor(t / 3))] || 1 : 3;
      if (sc > 0) {
        const hue = victory() ? PAL[rainbowAt(ctx, 0, 14)] : t < 40 ? PAL[24] : PAL[30]; // 패배: 주황 → 회보라
        const jx = !victory() && !rf && t < 36 && t % 4 < 2 ? 2 : 0;
        drawTextScaled(g, bannerText, 320 + jx, 2 + (3 - sc) * 4, sc, { font: 'lg', align: 'center', color: hue, shadow: true });
      }
      const sub = `${species.name} · 도즈 ${summary.dose}${summary.daily ? ` · 일일 도전 ${summary.daily}` : ''} · ${summary.act}막 ${summary.floors}층${victory() ? '' : '에서 쓰러짐'}`;
      drawText(g, sub, 320, 49, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 왼쪽: 외계인
      drawPanel(g, victory() ? 'ui_frame_neon' : 'ui_frame_dark', 12, 62, 200, 172);
      if (!victory()) g.globalAlpha = 0.8;
      actor.draw(g);
      g.globalAlpha = 1;
      drawText(g, species.name, 112, 204, { font: 'lg', align: 'center', color: C.white, shadow: true });
      drawText(g, species.subtitle, 112, 222, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 190 });
      // 유물 줄
      (summary.relics || []).slice(0, 6).forEach((r, i) => {
        const art = ctx.content.getRelic(r).art;
        drawIcon(g, art, 20 + i * 26, 68);
      });
      // 점수 패널
      drawPanel(g, 'ui_frame_panel', 220, 62, 408, 172);
      drawText(g, '점수', 232, 68, { font: 'md', color: C.yellow_3, shadow: true });
      rows.forEach((r, i) => {
        const y = 86 + i * ROW_STEP;
        const rt = t - (ROW_START + i * ROW_STEP);
        if (rt < 0) return;
        const v = countUp(r.value, rt, ROW_FRAMES);
        const dim = r.value === 0;
        drawText(g, r.label, 232, y, { font: 'sm', color: dim ? C.mauve_1 : C.white, shadow: true });
        drawText(g, r.note, 322, y, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, `+${v}`, 452, y, { font: 'sm', align: 'right', color: dim ? C.mauve_1 : rt < ROW_FRAMES ? C.yellow_3 : C.cyan_3, shadow: true });
        if (rt < 3 && !rf) { g.fillStyle = PAL[31]; g.globalAlpha = 0.25; g.fillRect(228, y - 1, 228, 11); g.globalAlpha = 1; }
      });
      g.fillStyle = PAL[3];
      g.fillRect(228, 86 + 9 * ROW_STEP + 1, 228, 1);
      if (t >= ROWS_DONE - 10) {
        drawText(g, '기본', 232, 86 + 9 * ROW_STEP + 5, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, `${fmtNum(summary.score.base)} × ${(summary.score.mult / 10).toFixed(1)}`, 452, 86 + 9 * ROW_STEP + 5, { font: 'sm', align: 'right', color: C.white, shadow: true });
      }
      // 총점
      const tx = 540;
      drawPanel(g, 'ui_frame_dark', 466, 70, 154, 156);
      drawText(g, '총점', tx, 78, { font: 'md', align: 'center', color: C.mauve_2, shadow: true });
      const tt = t - ROWS_DONE;
      const total = countUp(summary.score.total, tt, TOTAL_FRAMES);
      const big = String(fmtNum(total));
      const tcol = tt >= TOTAL_FRAMES ? PAL[rainbowAt(ctx, 0, 20)] : C.white;
      drawTextScaled(g, big, tx, 100, big.length > 5 ? 2 : 3, { font: 'lg', align: 'center', color: tcol, shadow: true });
      if (tt >= TOTAL_FRAMES) {
        const best = res.records;
        const badge = best.score ? '신기록!' : best.first ? '첫 기록' : '';
        if (badge) {
          const bob = rf ? 0 : Math.round(Math.sin(t / 8) * 2);
          drawAsset(g, 'ui_badge_new', tx - 44, 156 + bob);
          drawText(g, badge, tx + 10, 154 + bob, { font: 'md', color: C.yellow_3, shadow: true, align: 'center' });
        }
        const extras = [];
        if (best.time) extras.push('최단 시간');
        if (best.floor && !best.score) extras.push('최고 층');
        if (extras.length) drawText(g, extras.join(' · '), tx, 176, { font: 'sm', align: 'center', color: C.lime_3, shadow: true });
        drawText(g, `도즈 ${summary.dose} 배수 ×${(summary.score.mult / 10).toFixed(1)}`, tx, 192, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        drawText(g, '기록은 저장됐어요', tx, 208, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      }
      // 스탯 띠
      drawPanel(g, 'ui_frame_dark', 12, 240, 616, 32);
      cells.forEach((c, i) => {
        const x = 12 + 6 + i * 102;
        const a = Math.min(1, Math.max(0, (t - 20 - i * 4) / 10));
        g.globalAlpha = a;
        drawText(g, c.label, x + 48, 244, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        drawText(g, c.value, x + 48, 255, { font: 'md', align: 'center', color: C.white, shadow: true });
        g.globalAlpha = 1;
      });
      // 해금 띠
      drawPanel(g, 'ui_frame_neon', 12, 276, 616, 46);
      drawText(g, cards.length ? '새로 열렸어요' : '이번 판 해금', 22, 291, { font: 'sm', color: C.yellow_3, shadow: true });
      if (!cards.length) {
        drawText(g, '새로 열린 것은 없어요. 다음 판엔 뭐가 열릴까요?', 104, 292, { font: 'sm', color: C.mauve_2, shadow: true });
      } else {
        const first = page * CARD.per;
        cards.slice(first, first + CARD.per).forEach((c, k) => {
          const idx = first + k;
          const a = Math.min(1, Math.max(0, (shown - idx) > 0 ? 1 : 0));
          if (!a) return;
          const since = Math.min(10, Math.max(0, t - (ROWS_DONE + TOTAL_FRAMES + 8 + idx * 26)));
          const x = CARD.x + k * (CARD.w + CARD.gap);
          const y = CARD.y + (since < 10 ? 10 - since : 0);
          drawPanel(g, 'ui_frame_dark', x, y, CARD.w, CARD.h);
          cardIcon(g, ctx, c, x + 3, y + 1, t);
          drawText(g, c.title, x + 38, y + 5, { font: 'sm', color: c.type === 'ach' ? C.yellow_3 : C.white, shadow: true, maxWidth: CARD.w - 42 });
          drawText(g, c.label, x + 38, y + 19, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: CARD.w - 42 });
          if (c.fresh && since >= 10) drawAsset(g, 'ui_badge_new', x + CARD.w - 21, y - 4);
        });
        if (cards.length > CARD.per) drawText(g, `${page + 1}/${Math.ceil(cards.length / CARD.per)}`, 24, 304, { font: 'sm', color: C.mauve_2, shadow: true });
      }
      if (!victory()) { // 멈춘 테이프: 주사선 + 깜빡이는 정지 표시
        g.fillStyle = PAL[0]; g.globalAlpha = 0.16;
        for (let y = 0; y < 360; y += 3) g.fillRect(0, y, 640, 1);
        g.globalAlpha = 1;
        if (t > 60 && (rf || ((t >> 5) & 1) === 0)) { g.fillStyle = PAL[23]; g.fillRect(14, 12, 7, 7); drawText(g, '정지', 26, 10, { font: 'sm', color: C.mauve_2, shadow: true }); }
      }
      // 코인 비(앞)
      for (const c of rain) {
        if (c.y > 222) continue; // 스탯 띠·해금 카드 글자를 가리지 않게 위쪽에서만 보인다
        drawCoin(g, rainViews[c.v], { x: Math.round(c.x), y: Math.round(c.y), frame: (Math.floor(c.life / 3) + c.ph) % 12, scale: 1, clock: ctx.cycle.clock });
      }
      ui.render(g);
      if (t < ROWS_DONE + TOTAL_FRAMES) drawText(g, '눌러서 건너뛰기', 394, 338, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
    },
    onInput(ev) {
      if (!summary) return;
      if (ev.type === 'pointerdown' || (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter') && t < ROWS_DONE + TOTAL_FRAMES)) {
        if (t < ROWS_DONE + TOTAL_FRAMES) { skip(); if (ev.type === 'keydown') return; }
      }
      if (ev.type === 'pointerup' && cards.length > CARD.per && ev.y >= 276 && ev.y < 322) page = (page + 1) % Math.ceil(cards.length / CARD.per);
      ui.onInput(ev);
    },
    exit() { if (ctx.scenes.depth() <= 1) ctx.tweens.clear(); },
    onResume() {},
    get debug() { return { t, summary, res, cards: cards.length, btnAgain }; },
  };
}
