// 일일 도전: 오늘(UTC) 날짜·시드·고정 종족·도즈·개인 최고·도전 버튼. 이미 도전했으면 결과 표시(랭킹 없음, 개인 기록만).
import { createBackdrop, drawAccountTag, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, drawTextScaled, PAL, C } from '../text.js';
import { createRun } from '../rules.js';
import { dailyRulesVersion } from '../../shared/rules.js';
import { dailySetup, canStartDaily, dailyStatus, dailyHistory } from '../../shared/daily.js';
import { goRunStart } from './runstart.js';
import { fmtNum, todayKey } from '../meta/model.js';
import { rainbowAt } from '../meta/draw.js';
import { ladderHidden } from '../meta/ladder.js';
import { drawKeywordText, keywordPanelTip, hasKeywords } from '../keywords/draw.js';

const REASON = {
  locked: '런을 한 번 끝내면 열려요(승패 무관).',
  attempted: '오늘 도전은 이미 했어요. 내일 새 도전이 열려요.',
  runActive: '진행 중인 런이 있어요. 끝내거나 이어서 하면 도전할 수 있어요.',
};

/** 다음 UTC 자정까지 남은 시간 "hh:mm:ss"(순수). */
export function untilReset(nowMs) {
  const d = new Date(nowMs);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const s = Math.max(0, Math.floor((next - nowMs) / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export function createDailyScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.42, seed: 71, motes: 20 });
  let ui = null;
  let t = 0;
  let setup = null;
  let species = null;
  let status = null;
  let can = null;
  let actor = null;
  let hist = [];
  let best = 0;
  let go = null;
  let date = '';

  function begin() {
    const save = ctx.state.save;
    const { run } = createRun(ctx.content, { seed: setup.seed, speciesId: setup.speciesId, dose: setup.dose, daily: date, rulesVersion: dailyRulesVersion(date), unlocks: { coins: save.unlocks.coins, relics: save.unlocks.relics } });
    ctx.state.commitRun(run);
    ctx.state.codex({ species: [setup.speciesId] });
    ctx.audio.playSfx('sfx_node_select');
    goRunStart(ctx, run);
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const save = ctx.state.save;
      date = todayKey(ctx.now());
      setup = dailySetup(ctx.content, date);
      species = ctx.content.getSpecies(setup.speciesId);
      status = dailyStatus(save, date);
      can = canStartDaily(save, date);
      hist = dailyHistory(save).slice(0, 4);
      best = dailyHistory(save).reduce((a, h) => Math.max(a, h.score), 0);
      actor = new AlienActor({ id: species.sprite, x: 128, y: 224, scale: 2, seed: 23 });
      ui.button({ x: 12, y: 6, w: 64, h: 22, label: '뒤로', font: 'sm', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); ctx.scenes.go('hub'); } });
      go = ui.button({ x: 396, y: 304, w: 220, h: 36, label: status.attempted ? '오늘은 완료' : '도전', font: 'lg', variant: 'primary', hotkey: 'Enter', disabled: !can.ok, onClick: begin });
      if (!can.ok) ui.tipRegion({ x: go.x, y: go.y, w: go.w, h: go.h }, REASON[can.reason], 'why');
      const dz = setup.dose ? ctx.content.getDose(setup.dose) : null;
      if (dz && hasKeywords([dz.text])) ui.tipRegion({ x: 265, y: 126, w: 350, h: 20 }, keywordPanelTip([dz.text]), 'dose');
      ctx.audio.playBgm('bgm_hub');
    },
    update() { t++; backdrop.update(); actor.setReduceFx(ctx.cycle.reduceFx); actor.update(); ui.update(); },
    render(g) {
      backdrop.render(g);
      drawText(g, '일일 도전', 84, 8, { font: 'lg', color: C.white, shadow: true });
      drawText(g, '모두에게 같은 시드 · 개인 기록만 남아요', 84, 28, { font: 'sm', color: C.mauve_2, shadow: true });
      drawAccountTag(g, ctx);
      // 왼쪽: 오늘의 종족
      drawPanel(g, 'ui_frame_act_mauve', 12, 44, 232, 250);
      drawText(g, '오늘의 종족', 128, 52, { font: 'md', align: 'center', color: C.yellow_3, shadow: true });
      g.fillStyle = PAL[2]; g.fillRect(40, 220, 176, 6);
      actor.draw(g);
      drawText(g, species.name, 128, 232, { font: 'lg', align: 'center', color: C.white, shadow: true });
      drawText(g, species.subtitle, 128, 252, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, maxWidth: 216 });
      drawText(g, `체력 ${species.maxHp}`, 128, 268, { font: 'sm', align: 'center', color: C.orange_3, shadow: true });
      // 오른쪽: 날짜·시드·도즈
      drawPanel(g, 'ui_frame_act_mauve', 252, 44, 376, 120);
      drawTextScaled(g, date, 440, 56, 2, { font: 'lg', align: 'center', color: PAL[rainbowAt(ctx, 0, 30)], shadow: true });
      drawText(g, `시드 #${setup.seed}`, 440, 96, { font: 'md', align: 'center', color: C.cyan_3, shadow: true });
      const dose = setup.dose ? ctx.content.getDose(setup.dose) : null;
      const hide = ladderHidden(ctx.state.save); // ST4: 진엔딩 전에는 단계 이름 대신 '오늘의 규칙'만
      drawText(g, (setup.dose ? (hide ? '오늘의 규칙' : `Trip Depth ${setup.dose} — ${dose.name}`) : '기본 규칙'), 440, 114, { font: 'md', align: 'center', color: setup.dose ? C.orange_3 : C.white, shadow: true });
      drawKeywordText(g, dose ? dose.text : (hide ? '' : '난이도 보정 없음'), 0, 130, { font: 'sm', align: 'center', cx: 440, color: C.mauve_2, shadow: true, maxWidth: 350 });
      drawText(g, `다음 도전까지 ${untilReset(ctx.now())} (UTC 기준)`, 440, 148, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      // 기록
      drawPanel(g, 'ui_frame_dark', 252, 172, 376, 122);
      drawText(g, '내 기록', 264, 179, { font: 'md', color: C.yellow_3, shadow: true });
      drawText(g, best ? `개인 최고 ${fmtNum(best)}점` : '아직 기록이 없어요', 616, 181, { font: 'sm', align: 'right', color: C.cyan_3, shadow: true });
      if (status.record) {
        const r = status.record;
        drawIcon(g, r.outcome === 'victory' ? 'icon_face_smile' : 'icon_face_cry', 264, 200);
        drawText(g, `오늘 ${r.outcome === 'victory' ? '승리' : '패배'} · ${r.floor}층 · ${fmtNum(r.score)}점`, 284, 200, { font: 'md', color: r.outcome === 'victory' ? C.lime_3 : C.orange_3, shadow: true });
      } else if (status.attempted) {
        drawText(g, '오늘 도전이 진행 중이에요. 이어하기로 계속해요.', 264, 200, { font: 'md', color: C.yellow_3, shadow: true });
      } else drawText(g, '오늘 도전을 기다리고 있어요.', 264, 200, { font: 'md', color: C.white, shadow: true });
      hist.forEach((h, i) => {
        const y = 224 + i * 16;
        drawText(g, h.date, 264, y, { font: 'sm', color: h.date === date ? C.yellow_3 : C.white, shadow: true });
        drawText(g, h.outcome === 'victory' ? '승리' : '패배', 344, y, { font: 'sm', color: h.outcome === 'victory' ? C.lime_3 : C.orange_3, shadow: true });
        drawText(g, `${h.floor}층`, 388, y, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, `${fmtNum(h.score)}점`, 616, y, { font: 'sm', align: 'right', color: C.cyan_3, shadow: true });
      });
      if (!hist.length) drawText(g, '도전하면 여기에 남아요(랭킹은 없어요).', 264, 228, { font: 'sm', color: C.mauve_2, shadow: true });
      if (!can.ok && !status.attempted) drawText(g, REASON[can.reason], 252, 310, { font: 'sm', color: C.orange_3, shadow: true, maxWidth: 136 });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { ctx.tweens.clear(); },
  };
}
