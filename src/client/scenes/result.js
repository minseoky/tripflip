// 결과: 승리(만화경 버스트·코인 비·bgm_victory) / 패배(테이프 정지·bgm_defeat) + 점수 분해 카운트업 + 신기록 + 해금 카드 + 세이브 정산.
import { createBackdrop, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawAsset, drawIcon, drawBackground } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, drawTextScaled, PAL, C } from '../text.js';
import { mulberry32 } from '../gfx/dissolve.js';
import { summarizeRun, createRun } from '../rules.js';
import { sceneForRunScreen } from '../nav.js';
import { newSeed } from './speciesselect.js';
import { settleRun } from '../meta/settle.js';
import { scoreRows, resultStatCells, resultDetail, countUp, fmtNum, isV2Summary, placeLabel } from '../meta/model.js';
import { drawAchBadge, rainbowAt } from '../meta/draw.js';
import { buildUnlockCards, cardIcon } from '../meta/unlockcards.js';
import { ladderHidden, depthLabel } from '../meta/ladder.js';
import { drawCausePanel } from './result_cause.js';
import { drawDetailPanel, pouchCells } from './result_detail.js';
import { dlog } from '../diag.js';
import { endingBeats, deathCard, bossesOf, cutsMuted, CUT_END, wrapWords } from '../story.js';

const abandonedRun = (s) => !!(s && s.abandoned);

const ROW_START = 56;
const ROW_STEP = 12;
const ROW_FRAMES = 18;
const ROWS_DONE = ROW_START + 9 * ROW_STEP + 30;
const TOTAL_FRAMES = 40;
const CARD = { x: 104, y: 283, w: 128, h: 34, gap: 4, per: 4 };
/** 버튼 줄과 「눌러서 건너뛰기」 안내 글자의 영역(논리 좌표). 둘이 겹치면 글자가 한 덩어리로 보인다(UIQ0 result_defeat_main) — 테스트가 교차를 막는다. */
export const RESULT_BUTTONS = Object.freeze({
  lobby: { x: 12, y: 328, w: 112, h: 28 },
  again: { x: 132, y: 328, w: 140, h: 28 },
  cause: { x: 280, y: 328, w: 112, h: 28 },
  detail: { x: 400, y: 328, w: 108, h: 28 },
  codex: { x: 516, y: 328, w: 112, h: 28 },
});
export const RESULT_SKIP_HINT = Object.freeze({ x: 528, y: 10, w: 100, h: 10 });
const DEATH_CARD_TICKS = 190; // 사망 카드(종족·보스 한마디)를 점수표 앞에 보여 주는 시간(탭하면 건너뜀)

export function createResultScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.3, seed: 41, motes: 22 });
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
  let death = null; // 사망 카드 { who, lines } (패배일 때)
  let cardT = 0; // 사망 카드 표시 틱(점수 타임라인 t 는 그동안 멈춘다)
  let revealed = false; // 해금 카드 순차 등장은 점수 타임라인(t)이 끝난 뒤 한 번
  let pendingShow = false; // 엔딩 컷이 끝나면 승리 연출을 시작한다
  let defeatInfo = null; // JA-07: 패배 원인·마지막 3턴 { cause:{headline,detail}, tip, turns:[] }
  let causeView = false; // '패인 보기' 토글
  let detailView = false; // RS1 '자세히' 토글(점수 패널 자리를 덮는다; 패인 보기와 동시에 못 켠다)
  let detail = null; // resultDetail(summary)
  let detailViews = {}; // 주머니 격자용 coinView
  let content = ctx.content; // FX39: 런을 비운 뒤 ctx.content 는 v1 로 바뀐다 → 시작 시점의 콘텐츠를 고정해 쓴다

  const victory = () => summary.victory;

  /** 보이는 해금 카드(현재 페이지·이미 등장한 것)에 이름+설명 툴팁(설명 안 키워드는 패널). */
  let tipSig = '';
  function syncCardTips() {
    const sig = `${page}|${shown}|${cards.length}|${detailView}`;
    if (sig === tipSig) return;
    tipSig = sig;
    ui.clearTips();
    if (detailView && detail) {
      for (const c of pouchCells(detail)) ui.tipRegion(c, [c.coin.name, `주머니에 ${c.coin.n}장 · 토스 ${detail.useById[c.coin.id] || 0}번`], `pouch_${c.coin.id}`);
    }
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
    // UIQ4: 토스트 제거 — 같은 해금이 아래 「새로 열렸어요」 띠에 카드로 뜨고, 토스트 3장이 점수표 제목을 가렸다(UIQ0 result_victory_main)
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
      const { run } = createRun(ctx.content, { seed: newSeed(), speciesId: summary.speciesId, dose: summary.mode === 'challenge' ? Math.max(1, Math.min(summary.dose, save.unlocks.doseMax)) : 0, mode: summary.mode === 'challenge' ? 'challenge' : 'story', unlocks: { coins: save.unlocks.coins, relics: save.unlocks.relics } }, ctx);
      ctx.state.commitRun(run);
      ctx.scenes.go(sceneForRunScreen(run.screen));
    });
  }

  /** 승리/패배 연출(음악·버스트) 시작. 승리는 엔딩 컷이 끝난 뒤 불린다. */
  function startShow() {
    if (victory()) {
      ctx.audio.playBgm('bgm_victory', { loop: false });
      ctx.tweens.wait(60 * 14, () => ctx.audio.playBgm('bgm_result'));
      ctx.fx.play('fx_burst_kaleido', 320, 44, { scale: 3 }); // UIQ3: 결과 버스트는 1개(+충격파 링)
      ctx.fx.play('fx_shockwave', 320, 44, { scale: 2, delay: 3 });
      ctx.audio.playSfx('sfx_resonance');
    } else {
      ctx.audio.playBgm('bgm_defeat', { loop: false });
      ctx.tweens.wait(60 * 10, () => ctx.audio.playBgm('bgm_result'));
      ctx.audio.playSfx('sfx_bust');
      actor.emote('sweat');
    }
  }

  function skip() {
    if (skipped) return;
    skipped = true;
    t = Math.max(t, ROWS_DONE + TOTAL_FRAMES + 10);
    shown = cards.length;
  }

  /** 사망 카드: 쓰러뜨린 쪽의 한마디 + 종족의 "다음 생에" 한 줄. 내용 높이에 맞춰 가운데에 놓고 페이드만 한다(흔들림·점멸 없음). */
  function drawDeathCard(g) {
    const a = Math.min(1, cardT / 14) * Math.min(1, (DEATH_CARD_TICKS - cardT) / 14);
    const l1 = wrapWords(death.lines[0] || '', 440, 'md');
    const l2 = death.lines[1] ? wrapWords(death.lines[1], 440, 'md') : [];
    const h = 30 + (death.who ? 16 : 0) + l1.length * 15 + (l2.length ? 22 + l2.length * 15 : 0) + 16;
    const top = 64 + (((196 - h) >> 1));
    g.globalAlpha = 0.78 * a;
    g.fillStyle = PAL[0];
    g.fillRect(0, 56, 640, 190);
    g.globalAlpha = a;
    drawPanel(g, 'ui_frame_dark', 70, top, 500, h);
    let y = top + 12;
    if (death.who) { drawText(g, death.who, 320, y, { font: 'sm', align: 'center', color: C.yellow_3, shadow: true }); y += 16; }
    drawText(g, l1.join('\n'), 320, y + Math.round((1 - a) * 3), { font: 'md', align: 'center', color: C.white, shadow: true, lineHeight: 15 });
    y += l1.length * 15 + 8;
    if (l2.length) {
      g.fillStyle = PAL[3];
      g.fillRect(290, y, 60, 1);
      y += 8;
      drawText(g, l2.join('\n'), 320, y, { font: 'md', align: 'center', color: C.mauve_2, shadow: true, lineHeight: 15 });
      y += l2.length * 15;
    }
    drawText(g, '탭하면 점수표', 320, top + h - 14, { font: 'sm', align: 'center', color: C.mauve_2 });
    g.globalAlpha = 1;
  }

  return {
    // FX39: 열다가 던지면(알 수 없는 ID 등) 안전 화면으로 — 소리만 나고 굳는 일이 없게
    enter(c, params) {
      try { this.enterImpl(c, params); } catch (e) {
        dlog(ctx, 'result_enter_error', { msg: String((e && e.message) || e).slice(0, 120) }, true);
        ctx.scenes.go('safe', { summary: summary || ctx.lastSummary || null });
      }
    },
    enterImpl(_c, params) {
      const p = params || {};
      const run = p.run || ctx.state.run;
      content = run && run.rulesVersion === 2 && ctx.contentV2 ? ctx.contentV2 : ctx.content;
      summary = p.summary || (run && run.outcome ? summarizeRun(content, run) : null);
      if (!summary) { ctx.scenes.go('hub'); return; }
      ctx.lastSummary = summary;
      if (isV2Summary(summary) && ctx.contentV2) content = ctx.contentV2;
      tipSig = '';
      t = 0; left = false; skipped = false; shown = 0; totalDone = false; page = 0; snap = { ...ctx.cycle.clock };
      ui = createUi(ctx);
      ctx.cycle.stage = 0;
      // 정산: 세이브에 즉시 병합(새로고침해도 이중 정산되지 않도록 런을 비운다)
      res = settleRun(content, ctx.state.save, summary, { run, now: Date.now() });
      ctx.state.setSave(res.save);
      ctx.state.run = null;
      rows = scoreRows(summary);
      cells = resultStatCells(summary);
      cards = buildUnlockCards(content, res, { hideLadder: ladderHidden(res.save) });
      species = content.getSpecies(summary.speciesId);
      actor = new AlienActor({ id: species.sprite, x: 112, y: 198, scale: 2, seed: 17 });
      rnd = mulberry32(summary.score.total + 7);
      rain = [];
      const pool = content.listCoins({ rarity: 'common' }).slice(0, 12);
      rainViews = pool.map((c) => content.coinView({ id: c.id }));
      death = null;
      cardT = 0;
      pendingShow = false;
      revealed = false;
      const memo = ctx.storyMemo || null;
      ctx.storyMemo = null;
      defeatInfo = !victory() && !abandonedRun(summary) ? ctx.state.defeatLog || null : null;
      ctx.state.defeatLog = null;
      causeView = false;
      detailView = false;
      detail = resultDetail(summary, (k, id) => { try { return k === 'relic' ? content.getRelic(id).name : content.getCoin(id).name; } catch { return id; } });
      detailViews = {};
      for (const c of detail.pouch) { try { detailViews[c.id] = content.coinView({ id: c.id }); } catch { /* 모르는 코인은 칸만 비운다 */ } }
      if (!victory() && !abandonedRun(summary)) death = deathCard(ctx.raw && ctx.raw.flavor, bossesOf(ctx, isV2Summary(summary)), { speciesId: summary.speciesId, act: summary.act, seed: summary.score.total + summary.floors }, memo);
      const beats = victory() && !p.summary && !cutsMuted(ctx) ? endingBeats(ctx.raw && ctx.raw.flavor, { speciesId: summary.speciesId, dose: summary.dose, showTitle: !ladderHidden(ctx.state.save) }) : [];
      if (beats.length) {
        pendingShow = true;
        ctx.scenes.push('cutscene', {
          kind: 'ending', seenKey: CUT_END, species: { name: species.name, portrait: species.portrait },
          scenes: beats.map((b) => ({ kind: b.kind, title: b.title, lines: [b.text] })),
          onDone: () => ctx.scenes.pop(),
        });
      } else startShow();
      ui.button({ ...RESULT_BUTTONS.lobby, label: '로비로', hotkey: 'Escape', onClick: () => leave(() => ctx.scenes.go('hub')) });
      btnAgain = ui.button({ ...RESULT_BUTTONS.again, label: '한 번 더', variant: 'primary', hotkey: 'Enter', onClick: again });
      ui.button({ ...RESULT_BUTTONS.codex, label: '도감 보기', onClick: () => ctx.scenes.push('codex') });
      if (defeatInfo) ui.button({ ...RESULT_BUTTONS.cause, label: '패인 보기', onClick: () => { causeView = !causeView; detailView = false; ctx.audio.playSfx('sfx_ui_click'); } });
      if (isV2Summary(summary)) ui.button({ ...RESULT_BUTTONS.detail, label: '자세히', onClick: () => { detailView = !detailView; causeView = false; ctx.audio.playSfx('sfx_ui_click'); } });
    },
    update() {
      if (!summary) return;
      if (pendingShow) return; // 엔딩 컷이 위에서 도는 동안
      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) cardT++; else t++;
      if (!revealed && t >= ROWS_DONE + TOTAL_FRAMES + 8) { revealed = true; reveal(); }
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
        drawBackground(g, META_BG, snap, { reduceFx: false, camera: { x: 0, y: 0 } });
        g.globalAlpha = Math.min(0.62, 0.3 + t / 120);
        g.fillStyle = PAL[0];
        g.fillRect(0, 0, 640, 360);
        g.globalAlpha = 1;
      }
      const bannerText = victory() ? '승리!' : abandonedRun(summary) ? '포기' : '패배';
      // 배너
      const pop = [0, 2, 4, 3];
      const sc = t < 9 ? pop[Math.min(3, Math.floor(t / 3))] || 1 : 3;
      if (sc > 0) {
        const hue = victory() ? PAL[rainbowAt(ctx, 0, 14)] : t < 40 ? PAL[24] : PAL[30]; // 패배: 주황 → 회보라
        const jx = !victory() && !rf && t < 36 && t % 4 < 2 ? 2 : 0;
        drawTextScaled(g, bannerText, 320 + jx, 2 + (3 - sc) * 4, sc, { font: 'lg', align: 'center', color: hue, shadow: true });
      }
      const sub = `${species.name}${depthLabel(summary, ctx.state.save)}${summary.daily ? ` · 일일 도전 ${summary.daily}` : ''} · ${placeLabel(summary, { withTotal: true })}${victory() ? '' : abandonedRun(summary) ? '에서 멈춤' : '에서 쓰러짐'}${defeatInfo ? ` · ${defeatInfo.cause.headline}` : ''}`;
      drawText(g, sub, 320, 49, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 왼쪽: 외계인
      drawPanel(g, victory() ? 'ui_frame_act_mauve' : 'ui_frame_dark', 12, 62, 200, 172);
      if (!victory()) g.globalAlpha = 0.8;
      actor.draw(g);
      g.globalAlpha = 1;
      drawText(g, species.name, 112, 204, { font: 'lg', align: 'center', color: C.white, shadow: true });
      drawText(g, species.subtitle, 112, 222, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 190 });
      // 유물 줄
      (summary.relics || []).slice(0, 6).forEach((r, i) => {
        const art = content.getRelic(r).art;
        drawIcon(g, art, 20 + i * 26, 68);
      });
      // 점수 패널
      drawPanel(g, 'ui_frame_act_mauve', 220, 62, 408, 172);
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
      const tcol = !victory() ? C.mauve_2 : tt >= TOTAL_FRAMES ? PAL[rainbowAt(ctx, 0, 20)] : C.white; // UIQ4: 패배·포기는 총점을 키우지 않는다
      drawTextScaled(g, big, tx, 100, !victory() || big.length > 5 ? 2 : 3, { font: 'lg', align: 'center', color: tcol, shadow: true });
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
        if (summary.dose && !ladderHidden(ctx.state.save)) drawText(g, `Trip Depth ${summary.dose} 배수 ×${(summary.score.mult / 10).toFixed(1)}`, tx, 192, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        drawText(g, abandonedRun(summary) ? '포기한 런은 기록 제외' : '기록은 저장됐어요', tx, 208, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      }
      if (causeView && defeatInfo) drawCausePanel(g, defeatInfo);
      else if (detailView && detail) drawDetailPanel(g, detail, detailViews);
      // 스탯 띠
      drawPanel(g, 'ui_frame_dark', 12, 240, 616, 32);
      cells.forEach((c, i) => {
        const x = 12 + 6 + i * Math.floor(604 / cells.length);
        const a = Math.min(1, Math.max(0, (t - 20 - i * 4) / 10));
        g.globalAlpha = a;
        drawText(g, c.label, x + (Math.floor(604 / cells.length) >> 1), 244, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        drawText(g, c.value, x + (Math.floor(604 / cells.length) >> 1), 255, { font: 'md', align: 'center', color: C.white, shadow: true });
        g.globalAlpha = 1;
      });
      // 해금 띠
      drawPanel(g, 'ui_frame_act_mauve', 12, 276, 616, 46);
      drawText(g, cards.length ? '새로 열렸어요' : '이번 런 해금', 22, 291, { font: 'sm', color: C.yellow_3, shadow: true });
      if (!cards.length) {
        drawText(g, '새로 열린 것은 없어요.', 104, 292, { font: 'sm', color: C.mauve_2, shadow: true });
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
        if (t > 60 && (rf || ((t >> 5) & 1) === 0)) { g.fillStyle = PAL[23]; g.fillRect(14, 12, 7, 7); drawText(g, '테이프 멈춤', 26, 10, { font: 'sm', color: C.mauve_2, shadow: true }); }
      }
      // 코인 비(앞)
      for (const c of rain) {
        if (c.y > 222) continue; // 스탯 띠·해금 카드 글자를 가리지 않게 위쪽에서만 보인다
        if (c.x > 206 && c.y > 52) continue; // 점수표·총점 칸 위로는 지나가지 않는다(DY-29)
        drawCoin(g, rainViews[c.v], { rarityMark: false, x: Math.round(c.x), y: Math.round(c.y), frame: (Math.floor(c.life / 3) + c.ph) % 12, scale: 1, clock: ctx.cycle.clock });
      }
      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) drawDeathCard(g);
      ui.render(g);
      if (t < ROWS_DONE + TOTAL_FRAMES && !(death && t >= 6 && cardT < DEATH_CARD_TICKS)) drawText(g, '눌러서 건너뛰기', 628, 10, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true }); // UIQ3: 「자세히」 버튼(400~508, 328~356)과 겹치지 않게 우상단으로
    },
    onInput(ev) {
      if (!summary) return;
      if (pendingShow) return;
      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) {
        if (ev.type === 'pointerdown' || (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape'))) cardT = DEATH_CARD_TICKS;
        return;
      }
      if (ev.type === 'pointerdown' || (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter') && t < ROWS_DONE + TOTAL_FRAMES)) {
        if (t < ROWS_DONE + TOTAL_FRAMES) { skip(); if (ev.type === 'keydown') return; }
      }
      if (ev.type === 'pointerup' && cards.length > CARD.per && ev.y >= 276 && ev.y < 322) page = (page + 1) % Math.ceil(cards.length / CARD.per);
      ui.onInput(ev);
    },
    exit() { if (ctx.scenes.depth() <= 1) ctx.tweens.clear(); },
    onResume() { if (pendingShow) { pendingShow = false; startShow(); } },
    get debug() { return { t, summary, res, cards: cards.length, btnAgain, causeView, detailView, detail, defeatInfo, toggleCause: () => { causeView = !causeView; detailView = false; }, toggleDetail: () => { detailView = !detailView; causeView = false; } }; },
  };
}
