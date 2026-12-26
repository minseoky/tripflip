// 로비: 무대 위의 외계인(가장 많이 플레이한 종족) + 새 런·이어하기·일일 도전·도감·통계·설정·로그아웃.
import { createBackdrop, drawAccountTag } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawAsset, drawPanel } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, PAL, C } from '../text.js';
import { hasSavedRun, resumeRun } from '../resume.js';
import { runSummaryLine } from '../nav.js';
import { logout } from './account.js';

/** 기록 합계(순수): records → { runs, wins, best }. */
export function recordTotals(records) {
  let runs = 0; let wins = 0; let best = 0;
  for (const sp of Object.values(records || {})) {
    for (const r of Object.values(sp)) { runs += r.runs; wins += r.wins; best = Math.max(best, r.bestScore); }
  }
  return { runs, wins, best };
}

/** 로비 무대에 세울 종족: 잠기지 않은 종족 중 런 수가 가장 많은 것(없으면 첫 종족). */
export function pickFavoriteSpecies(save, speciesList) {
  const open = speciesList.filter((s) => save.unlocks.species.includes(s.id));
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
  const backdrop = createBackdrop(ctx, { dim: 0.28, seed: 11 });
  let ui = null;
  let t = 0;
  let actor = null;
  let species = null;
  let totals = { runs: 0, wins: 0, best: 0 };
  let tip = '';
  let summary = null;
  let coinView = null;
  let panelY = 148;

  const save = () => ctx.state.save;

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const c = ctx.content;
      species = pickFavoriteSpecies(save(), c.listSpecies());
      actor = new AlienActor({ id: species.sprite, x: 320, y: 292, scale: 2, seed: 9 });
      totals = recordTotals(save().records);
      summary = hasSavedRun(ctx) ? runSummaryLine(ctx.state.savedRun()) : null;
      coinView = c.coinView({ id: 'BAS_jab' });
      const tips = (ctx.raw.flavor && ctx.raw.flavor.tips) || [];
      tip = tips.length ? tips[(Date.now() / 60000 | 0) % tips.length] : '';

      const L = 20;
      let y = 44;
      if (summary) {
        y = 108;
        ui.button({ x: L, y: 108, w: 168, h: 28, label: '이어하기', variant: 'primary', hotkey: 'Enter', onClick: () => { resumeRun(ctx); } });
        y = 146;
      } else y = 58;
      ui.button({ x: L, y, w: 168, h: 36, label: '새 런', font: 'lg', variant: summary ? 'normal' : 'primary', hotkey: summary ? undefined : 'Enter', onClick: () => ctx.scenes.go('speciesSelect') });
      y += 46;
      const dailyOpen = save().unlocks.daily;
      panelY = y + 28 + 14;
      const d = ui.button({ x: L, y, w: 168, h: 28, label: '일일 도전', disabled: !dailyOpen, onClick: () => ctx.scenes.go('daily') });
      if (!dailyOpen) ui.tipRegion({ x: d.x, y: d.y, w: d.w, h: d.h }, '런을 한 번 끝내면 열려요(승패 무관).', 'daily');

      const R = 452;
      let ry = 58;
      ui.button({ x: R, y: ry, w: 168, h: 30, label: '도감', onClick: () => ctx.scenes.push('codex') });
      ry += 40;
      ui.button({ x: R, y: ry, w: 168, h: 30, label: '통계', onClick: () => ctx.scenes.push('stats') });
      ry += 40;
      ui.button({ x: R, y: ry, w: 168, h: 30, label: '설정', onClick: () => ctx.scenes.push('settings', { returnTo: 'hub' }) });
      ry += 40;
      if (ctx.state.user) {
        ui.button({
          x: R, y: ry, w: 168, h: 30, label: '로그아웃', variant: 'danger',
          onClick: () => ui.modal({ title: '로그아웃', body: '이 기기의 진행 데이터는 지워지고, 계정에는 그대로 남아요. 로그아웃할까요?', buttons: [{ label: '로그아웃', variant: 'danger', onClick: () => logout(ctx) }, { label: '취소' }] }),
        });
      } else {
        ui.button({ x: R, y: ry, w: 168, h: 30, label: '로그인 / 가입', onClick: () => ctx.scenes.go('login', { back: 'hub', next: 'hub' }) });
      }
      ctx.audio.playBgm('bgm_hub');
    },
    update() {
      t++;
      backdrop.update();
      actor.setReduceFx(ctx.cycle.reduceFx);
      actor.update();
      ui.update();
    },
    render(g) {
      backdrop.render(g);
      drawAsset(g, 'logo_small', 12, 8);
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
      drawCoin(g, coinView, { x: 392, y: 138 + hh, frame: f, scale: 1, clock: ctx.cycle.clock });
      // 기록 패널(왼쪽 아래)
      const ph = Math.min(112, 326 - panelY);
      if (ph > 50) {
        drawPanel(g, 'ui_frame_dark', 20, panelY, 168, ph);
        drawText(g, '내 기록', 32, panelY + 9, { font: 'md', color: C.yellow_3, shadow: true });
        const rate = totals.runs ? Math.round((totals.wins * 100) / totals.runs) : 0;
        const rows = [['런', `${totals.runs}`], ['승리', `${totals.wins} (${rate}%)`], ['최고 점수', `${totals.best}`], ['열린 도즈', `${save().unlocks.doseMax}`]];
        rows.slice(0, Math.floor((ph - 26) / 14)).forEach(([k, v], i) => {
          drawText(g, k, 32, panelY + 28 + i * 14, { font: 'sm', color: C.mauve_2, shadow: true });
          drawText(g, v, 176, panelY + 28 + i * 14, { font: 'sm', color: C.white, align: 'right', shadow: true });
        });
      }
      // 이어하기 카드
      if (summary) {
        const sp = ctx.content.getSpecies(summary.speciesId);
        drawPanel(g, 'ui_frame_neon', 20, 44, 168, 58);
        drawText(g, `${sp.name} · ${summary.act}막 ${summary.floors}층`, 30, 52, { font: 'md', color: C.white, shadow: true });
        drawText(g, `체력 ${summary.hp}/${summary.maxHp}`, 30, 68, { font: 'sm', color: C.orange_3, shadow: true });
        drawText(g, `별빛 ${summary.gold}`, 100, 68, { font: 'sm', color: C.yellow_3, shadow: true });
        drawText(g, summary.dose ? `도즈 ${summary.dose}` : '도즈 0', 30, 82, { font: 'sm', color: C.mauve_2, shadow: true });
      }
      ui.render(g);
      // 하단 요약 + 팁
      g.globalAlpha = 0.7;
      g.fillStyle = PAL[0];
      g.fillRect(0, 334, 640, 26);
      g.globalAlpha = 1;
      if (tip) drawText(g, tip, 320, 340, { font: 'sm', color: C.violet_4, shadow: true, maxWidth: 600, align: 'center' });
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { ctx.tweens.clear(); },
  };
}
