// 로비: 무대 위의 외계인(가장 많이 플레이한 종족) + 새 런·이어하기·일일 도전·도감·통계·설정·로그아웃.
import { hubTip } from '../story.js';
import { DEFAULT_SPECIES } from '../../shared/constants.js';
import { createBackdrop, drawAccountTag } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawAsset, drawPanel } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, PAL, C } from '../text.js';
import { hasSavedRun, resumeRun } from '../resume.js';
import { drawKeywordText, keywordPanelTip, hasKeywords } from '../keywords/draw.js';
import { runSummaryLine } from '../nav.js';
import { placeLabel, modeOfDose } from '../meta/model.js';
import { ladderHidden } from '../meta/ladder.js';
import { needsTutorial, tutorialSuppressed } from '../tutorial/progress.js';
import { startHubTour } from '../tutorial/hub_tour.js';
import { hasV2, pickRulesVersion, rulesVersionOf } from '../rules.js';
import { metaPalette } from '../gfx/actpalette.js';

/** 허브 팁의 재료(순수): v2 규칙이면 v2 규칙 팁 + (v1 용어가 없는) 세계관 조각, 아니면 v1 flavor 그대로. */
export function hubTipSource(flavor, v2tips, useV2) {
  if (!useV2 || !v2tips || !Array.isArray(v2tips.tips)) return flavor;
  const lore = ((flavor && flavor.loreTips) || []).filter((t) => !/가장자리|트립|칩|모조|콜|행운/.test(t));
  return { tips: v2tips.tips, loreTips: lore };
}

/** 기록 합계(순수): records → { runs, wins, best }. mode(DP1)를 주면 그 모드 기록만(스토리 = 도즈 0, 도전 = 1~10). */
export function recordTotals(records, mode = null) {
  let runs = 0; let wins = 0; let best = 0;
  for (const sp of Object.values(records || {})) {
    for (const [d, r] of Object.entries(sp)) { if (mode && modeOfDose(d) !== mode) continue; runs += r.runs; wins += r.wins; best = Math.max(best, r.bestScore); }
  }
  return { runs, wins, best };
}

/** ST4: 내 기록 패널 행. 열린 Trip Depth 는 진엔딩 뒤에만. */
export function hubStatRows(totals, save) {
  const rate = totals.runs ? Math.round((totals.wins * 100) / totals.runs) : 0;
  return [['런', `${totals.runs}`], ['승리', `${totals.wins} (${rate}%)`], ['최고 점수', `${totals.best}`], ...(ladderHidden(save) ? [] : [['열린 Trip Depth', `${save.unlocks.doseMax}`]])];
}

/** ST4: 이어하기 패널의 모드 줄. 진엔딩 전에는 모드 이름 자체를 내지 않는다. */
export function hubModeLabel(summary, save) {
  if (ladderHidden(save)) return '';
  return modeOfDose(summary.dose) === 'challenge' ? `AFTER TRIP · Trip Depth ${summary.dose}` : '스토리';
}

/** 로비 무대에 세울 종족: 잠기지 않은 종족 중 런 수가 가장 많은 것(동률·기록 없음은 DEFAULT_SPECIES 글림, 그 다음 데이터 순서). */
export function pickFavoriteSpecies(save, speciesList) {
  const open = speciesList.filter((s) => save.unlocks.species.includes(s.id));
  open.sort((a, b) => (b.id === DEFAULT_SPECIES) - (a.id === DEFAULT_SPECIES));
  let best = open[0] || speciesList[0];
  let bestRuns = -1;
  for (const s of open) {
    const rec = save.records[s.id] || {};
    const runs = Object.values(rec).reduce((a, r) => a + r.runs, 0);
    if (runs > bestRuns) { best = s; bestRuns = runs; }
  }
  return best;
}

function ellipseFill(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.5) * (ry + 0.5)))));
    g.fillRect(cx - half, cy + j, half * 2 + 1, 1);
  }
}

export function createHubScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: metaPalette('hub').bg, dim: 0.22, seed: 11 }); // UIQ4: 중립 슬레이트 + 라임·시안 버섯 라운지(보라 95% → 허브 목표 ≤ 35%)
  let ui = null;
  let t = 0;
  let actor = null;
  let species = null;
  let totals = { runs: 0, wins: 0, best: 0 };
  let tip = '';
  let summary = null;
  let legacyRun = false;
  let coinView = null;
  let panelY = 148;
  let tour = null;

  const save = () => ctx.state.save;
  const useV2 = () => hasV2() && pickRulesVersion(ctx) === 2;
  const startTutorial = () => ctx.scenes.go('battle', { tutorial: true });
  /** 첫 접속(세이브에 tutorialDone 없음): 튜토리얼부터 할지 묻는다. 건너뛰기도 완료로 기록해 다시 묻지 않는다. */
  function firstVisitModal() {
    ui.modal({
      title: '튜토리얼부터 시작할까요?', width: 340,
      body: useV2() ? '핵심 다섯 가지를 직접 해 봐요. 1분쯤 걸리고, 기록에는 영향이 없어요.' : '연습 전투로 게임이 어떻게 진행되는지 하나씩 짚어 드려요. 약 3분이 걸리고, 진행 기록에는 영향이 없어요.',
      buttons: [
        { label: '네', variant: 'primary', onClick: startTutorial },
        { label: '건너뛰기', onClick: () => { try { ctx.state.patchSettings(useV2() ? { tutorialDone: true, tutorialV2Seen: true } : { tutorialDone: true }); } catch { /* 저장 실패해도 진행 */ } } },
      ],
    });
  }

  return {
    enter(_c, params) {
      t = 0;
      tour = null;
      ui = createUi(ctx);
      const c = ctx.content;
      species = pickFavoriteSpecies(save(), c.listSpecies());
      actor = new AlienActor({ id: species.sprite, x: 320, y: 292, scale: 2, seed: 9 });
      totals = recordTotals(save().records, 'story'); // DP1: 허브 기록 패널은 스토리 모드 기록(도전 기록은 통계 화면)
      summary = hasSavedRun(ctx) ? runSummaryLine(ctx.state.savedRun()) : null;
      legacyRun = !!summary && hasV2() && rulesVersionOf(ctx.state.savedRun()) === 1; // 진행 중인 v1 런: 이어하기는 그대로 v1, 새 런부터 v2
      coinView = c.coinView({ id: 'BAS_jab' });
      tip = hubTip(hubTipSource(ctx.raw.flavor, ctx.raw2 && ctx.raw2.tips, useV2()), (Date.now() / 60000) | 0); // 규칙 팁 2 : 세계관 조각 1
      if (tip && hasKeywords([tip])) ui.tipRegion({ x: 0, y: 334, w: 640, h: 26 }, keywordPanelTip([tip]), 'tip');

      const L = 20;
      let y = 44;
      if (summary) {
        y = 108;
        ui.button({ x: L, y: 108, w: 168, h: 28, label: '이어하기', variant: 'primary', hotkey: 'Enter', onClick: () => { resumeRun(ctx); } });
        y = 146;
      } else y = 56;
      const newRun = ui.button({ x: L, y, w: 168, h: 44, label: '새 런', font: 'lg', variant: summary ? 'normal' : 'primary', hotkey: summary ? undefined : 'Enter', onClick: () => ctx.scenes.go('speciesSelect') });
      y += 52;
      const dailyOpen = save().unlocks.daily;
      panelY = y + 28 + 12;
      const d = ui.button({ x: L, y, w: 168, h: 28, label: '일일 도전', disabled: !dailyOpen, onClick: () => ctx.scenes.go('daily') });
      if (!dailyOpen) ui.tipRegion({ x: d.x, y: d.y, w: d.w, h: d.h }, '런을 한 번 끝내면 열려요(승패 무관).', 'daily');

      // 오른쪽: 2열 × 3행 작은 버튼 격자(새 런·일일 도전만 크게 — 왼쪽 열)
      const GX = [412, 520];
      const cell = (i) => ({ x: GX[i % 2], y: 58 + Math.floor(i / 2) * 38, w: 104, h: 30 });
      ui.button({ ...cell(0), label: '도감', onClick: () => ctx.scenes.push('codex') });
      ui.button({ ...cell(1), label: '통계', onClick: () => ctx.scenes.push('stats') });
      ui.button({ ...cell(2), label: '설정', onClick: () => ctx.scenes.push('settings', { returnTo: 'hub' }) });
      const helpBtn = ui.button({ ...cell(3), label: '도움말', onClick: () => ctx.scenes.push('help') });
      const tutBtn = ui.button({ ...cell(4), label: '튜토리얼', onClick: startTutorial });
      ui.button({ ...cell(5), label: ctx.state.user ? '계정' : '계정 · 로그인', onClick: () => ctx.scenes.push('account') });
      ctx.audio.playBgm('bgm_hub');
      const p = params || {};
      const box = (w) => ({ x: w.x - 3, y: w.y - 3, w: w.w + 6, h: w.h + 6 });
      if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.hubTour = () => (tour && tour.active ? tour.debug() : null);
      if (p.tutorial === 'finished') tour = startHubTour(ctx, { newRun: box(newRun), tutorial: box(tutBtn), help: box(helpBtn) }, { v2: useV2() });
      else if (p.tutorial === 'skipped') ctx.ui.toast('튜토리얼은 허브의 「튜토리얼」 버튼으로 언제든 다시 볼 수 있어요', { tone: 'info', frames: 150 });
      else if (needsTutorial(ctx.state.settings) && !tutorialSuppressed(ctx)) firstVisitModal();
    },
    update() {
      t++;
      backdrop.update();
      if (tour && tour.active) tour.update();
      actor.setReduceFx(ctx.cycle.reduceFx);
      actor.update();
      ui.update();
    },
    render(g) {
      backdrop.render(g);
      drawAsset(g, 'logo_small', 240, 10, { scale: 2 }); // 로고 ×2 중앙 상단
      drawAccountTag(g, ctx);
      // 무대
      const k = ctx.cycle.reduceFx ? 0 : Math.floor((ctx.cycle.clock.rainbow || 0) / 40);
      const rim = [9, 24, 27, 17, 13, 20][k % 6];
      ellipseFill(g, 320, 296, 84, 14, PAL[0]);
      ellipseFill(g, 320, 295, 80, 12, PAL[6]);
      ellipseFill(g, 320, 294, 72, 10, PAL[3]);
      ellipseFill(g, 320, 293, 60, 7, PAL[2]);
      g.fillStyle = PAL[rim];
      g.fillRect(244, 292, 2, 1);
      g.fillRect(394, 292, 2, 1);
      g.fillRect(250, 286, 3, 1);
      g.fillRect(387, 286, 3, 1);
      actor.draw(g);
      // 종족 이름표
      drawText(g, species.name, 320, 306, { font: 'lg', align: 'center', color: C.white, shadow: true });
      drawText(g, species.subtitle, 320, 326, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 회전하는 코인(데코): 12프레임 회전 + 둥실
      const f = Math.floor(t / 5) % 12;
      const hh = Math.round(Math.sin(t / 30) * 4);
      drawCoin(g, coinView, { rarityMark: false, x: 306, y: 132 + hh, frame: f, scale: 1, clock: ctx.cycle.clock });
      // 기록 패널(왼쪽 아래)
      const ph = Math.min(112, 326 - panelY);
      if (ph > 50) {
        drawPanel(g, 'ui_frame_act_mauve', 20, panelY, 168, ph);
        drawText(g, '내 기록', 32, panelY + 9, { font: 'md', color: C.yellow_3, shadow: true });
        const rows = totals.runs === 0 ? null : hubStatRows(totals, save());
        if (!rows) {
          // 빈 상태: 코인 1개 + 한 줄(첫 런 유도)
          drawCoin(g, coinView, { rarityMark: false, x: 88, y: panelY + 34, frame: Math.floor(t / 5) % 12, scale: 1, clock: ctx.cycle.clock });
          drawText(g, '첫 런을 시작해요', 104, panelY + 72, { font: 'sm', align: 'center', color: C.mauve_2 });
        } else rows.slice(0, Math.floor((ph - 26) / 14)).forEach(([k, v], i) => {
          drawText(g, k, 32, panelY + 28 + i * 14, { font: 'sm', color: C.mauve_2, shadow: true });
          drawText(g, v, 176, panelY + 28 + i * 14, { font: 'sm', color: C.white, align: 'right', shadow: true });
        });
      }
      // 이어하기 카드
      if (summary) {
        const sp = ctx.content.getSpecies(summary.speciesId);
        drawPanel(g, 'ui_frame_act_mauve', 20, 44, 168, 58);
        drawText(g, `${sp.name} · ${placeLabel(summary)}`, 30, 52, { font: 'md', color: C.white, shadow: true });
        drawText(g, `체력 ${summary.hp}/${summary.maxHp}`, 30, 68, { font: 'sm', color: C.orange_3, shadow: true });
        drawText(g, `칩 ${summary.gold}`, 100, 68, { font: 'sm', color: C.yellow_3, shadow: true });
        if (legacyRun) drawText(g, '예전 규칙으로 진행 중인 런이에요', 30, 82, { font: 'sm', color: C.yellow_3, shadow: true });
        else if (hubModeLabel(summary, save())) drawText(g, hubModeLabel(summary, save()), 30, 82, { font: 'sm', color: C.mauve_2, shadow: true });
      }
      ui.render(g);
      // 하단 요약 + 팁
      if (tip) {
        g.fillStyle = PAL[29]; g.fillRect(13, 336, 614, 22); // 상자 안 1줄(테두리 1px mauve_1 + midnight 바탕)
        g.fillStyle = PAL[1]; g.fillRect(14, 337, 612, 20);
      }
      if (tip) drawKeywordText(g, tip, 0, 342, { font: 'md', color: C.mauve_2, shadow: true, maxWidth: 604, align: 'center', cx: 320, maxLines: 1 }); // 한 줄 팁이 작고 흐려 읽기 어려웠다(JA-19)
      if (tour && tour.active) tour.render(g);
    },
    onInput(ev) { if (tour && tour.active && tour.onInput(ev)) return; ui.onInput(ev); },
    exit() { ctx.tweens.clear(); },
  };
}
