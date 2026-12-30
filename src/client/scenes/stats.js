// 통계(push): 런 수·승률·종족별 승률 막대·앞면률 게이지·잭팟·최고 공명·터짐·최고 열기·일일 도전 기록(저장 키는 예전 규칙과 같은 edges·busts·maxTrip — 새 규칙 런은 잭팟→edges·열기→maxTrip 으로 합산). 차트는 전부 코드로 그린 픽셀 그래픽.
import { createBackdrop, drawHeader, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawIcon } from '../gfx/sprites.js';
import { drawText, PAL, C } from '../text.js';
import { speciesRates, statsSummary, fmtTime, fmtNum } from '../meta/model.js';
import { recordTotals } from './hub.js';
import { modeChoices } from './speciesselect.js';
import { dailyHistory } from '../../shared/daily.js';
import { bustRunLine, liveBustStats } from '../battle/bust_text.js';

const SP_COLOR = [24, 13, 17, 20, 9, 27]; // 종족 순서대로 막대 색(trip32 인덱스)
const GROW = 36;

/** 막대(채움은 3단 음영: 밝은 윗줄·본색·어두운 아랫줄). */
function pixelBar(g, x, y, w, h, frac, color) {
  g.fillStyle = PAL[1];
  g.fillRect(x, y, w, h);
  g.fillStyle = PAL[3];
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x, y, 1, h);
  g.fillRect(x + w - 1, y, 1, h);
  const fw = Math.round((w - 2) * frac);
  if (fw <= 0) return;
  g.fillStyle = PAL[color];
  g.fillRect(x + 1, y + 1, fw, h - 2);
  g.fillStyle = PAL[Math.min(31, color + 1)];
  g.globalAlpha = 0.45;
  g.fillRect(x + 1, y + 1, fw, 2);
  g.globalAlpha = 1;
  g.fillStyle = PAL[0];
  g.globalAlpha = 0.3;
  g.fillRect(x + 1, y + h - 3, fw, 2);
  g.globalAlpha = 1;
}

export function createStatsScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.55, seed: 61, motes: 10 });
  let ui = null;
  let t = 0;
  let sum = null;
  let rates = [];
  let mode = 'story'; // DP1: 종족별 기록·런/승리 타일은 모드별(스토리 = 도즈 0, 도전 = Trip Depth 1~10)
  let modeBtns = [];
  let totals = { runs: 0, wins: 0, best: 0 };
  let daily = [];

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const save = ctx.state.save;
      sum = statsSummary(save);
      mode = 'story';
      modeBtns = [];
      daily = dailyHistory(save).slice(0, 5);
      const refresh = () => {
        rates = speciesRates(save, ctx.content.listSpecies(), mode);
        totals = recordTotals(save.records, mode);
        ui.clearTips();
        rates.forEach((r, i) => ui.tipRegion({ x: 20, y: 124 + i * 36, w: 290, h: 30 }, [r.name, `${r.runs}판 ${r.wins}승 (${r.rate}%)`, `최고 점수 ${fmtNum(r.bestScore)}`, ...(mode === 'challenge' ? [r.bestDepth ? `최고 Trip Depth ${r.bestDepth}` : '아직 Trip Depth 승리 없음'] : [])], `sp${i}`));
        modeBtns.forEach((b, i) => { b.variant = modeChoices(save)[i].id === mode ? 'primary' : 'normal'; });
      };
      if (modeChoices(save).length > 1) { // 진엔딩 뒤에만 구분선(모드 탭)이 생긴다
        modeBtns = modeChoices(save).map((m, i) => ui.button({ x: 340 + i * 66, y: 8, w: i ? 100 : 60, h: 24, label: m.label, font: 'sm', onClick: () => { mode = m.id; refresh(); } }));
      }
      refresh();
      ui.button({ x: 556, y: 8, w: 72, h: 24, label: '닫기', hotkey: 'Escape', onClick: () => { ctx.audio.playSfx('sfx_ui_cancel'); ctx.scenes.pop(); } });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      backdrop.render(g);
      drawHeader(g, ctx, '통계', sum.runs ? `${sum.runs}판 기록` : '아직 기록이 없어요');
      const k = Math.min(1, t / GROW);
      const ease = 1 - (1 - k) ** 3;
      // 상단 타일 4
      const tiles = [
        [modeChoices(ctx.state.save).length > 1 ? (mode === 'story' ? '런 수 · 스토리' : '런 수 · 도전') : '런 수', String(totals.runs), C.white],
        ['승리', `${totals.wins} (${totals.runs ? Math.round((totals.wins * 100) / totals.runs) : 0}%)`, C.lime_3],
        ['총 토스', fmtNum(sum.tosses), C.cyan_3],
        ['플레이 시간', fmtTime(sum.playSec), C.yellow_3],
      ];
      tiles.forEach(([label, value, color], i) => {
        const x = 12 + i * 154;
        drawPanel(g, 'ui_frame_act_mauve', x, 40, 148, 48);
        drawText(g, label, x + 74, 46, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        drawText(g, value, x + 74, 62, { font: 'lg', align: 'center', color, shadow: true });
      });
      // 종족별 승률
      drawPanel(g, 'ui_frame_dark', 12, 96, 308, 254);
      drawText(g, mode === 'challenge' ? '종족별 승률 · AFTER TRIP' : '종족별 승률', 24, 104, { font: 'md', color: C.yellow_3, shadow: true });
      rates.forEach((r, i) => {
        const y = 124 + i * 36;
        drawText(g, r.name, 24, y + 2, { font: 'md', color: r.runs ? C.white : C.mauve_1, shadow: true });
        pixelBar(g, 88, y, 158, 16, (r.rate / 100) * ease, SP_COLOR[i % SP_COLOR.length]);
        drawText(g, r.runs ? `${Math.round(r.rate * ease)}%` : '-', 254, y + 2, { font: 'md', color: r.runs ? C.white : C.mauve_1, shadow: true });
        drawText(g, `${r.wins}/${r.runs}`, 306, y + 3, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
        drawText(g, r.bestScore ? `최고 ${fmtNum(r.bestScore)}점${mode === 'challenge' && r.bestDepth ? ` · 최고 Depth ${r.bestDepth}` : ''}` : '기록 없음', 88, y + 19, { font: 'sm', color: C.mauve_2, shadow: true });
      });
      // 앞면률 게이지
      drawPanel(g, 'ui_frame_dark', 328, 96, 300, 76);
      drawText(g, '앞면률', 340, 103, { font: 'md', color: C.yellow_3, shadow: true });
      drawText(g, sum.tosses ? `토스 ${fmtNum(sum.tosses)}회 · 가운데 선 = 50%` : '아직 던진 코인이 없어요', 616, 106, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
      const gx = 340;
      const gw = 276;
      pixelBar(g, gx, 122, gw, 14, 0, 24);
      if (sum.tosses > 0) {
        const hw = Math.round((gw - 2) * (sum.headRate / 100) * ease);
        const ew = Math.max(sum.edges ? 2 : 0, Math.round((gw - 2) * (sum.edgeRate / 100) * ease));
        const tw = Math.round((gw - 2) * (sum.tailRate / 100) * ease);
        g.fillStyle = PAL[24]; g.fillRect(gx + 1, 123, hw, 12);
        g.fillStyle = PAL[27]; g.fillRect(gx + 1 + hw, 123, ew, 12);
        g.fillStyle = PAL[13]; g.fillRect(gx + 1 + hw + ew, 123, Math.min(tw, gw - 2 - hw - ew), 12);
        g.fillStyle = PAL[31]; g.globalAlpha = 0.25; g.fillRect(gx + 1, 123, gw - 2, 2); g.globalAlpha = 1;
        g.fillStyle = PAL[31]; g.fillRect(gx + 1 + Math.round((gw - 2) * 0.5), 119, 1, 21); // 50% 기준선
      }
      [['h', '앞면', sum.headRate, 24], ['t', '뒷면', sum.tailRate, 13], ['e', '잭팟', sum.edgeRate, 27]].forEach(([f, label, v, c], i) => {
        const x = 340 + i * 92;
        drawIcon(g, `icon_face_${f}`, x, 146);
        drawText(g, `${label} ${v}%`, x + 16, 148, { font: 'sm', color: PAL[c], shadow: true });
      });
      // 수치 목록
      drawPanel(g, 'ui_frame_dark', 328, 178, 300, 96);
      const lines = [
        ['잭팟', `${sum.edges}회 (${sum.edgeRate}%)`], ['최고 연속', String(sum.maxStreak)],
        ['터짐(누적)', `${sum.busts}회`], ['최고 열기', sum.maxTrip > 0 ? `🔥${Math.min(10, sum.maxTrip)}` : '0'],
        // 예전 규칙(v1)으로 콜을 한 적이 있을 때만 콜 적중률을 보여 준다(새 규칙엔 콜이 없다)
        sum.calls ? ['콜 적중률(예전 규칙)', `${sum.callRate}% (${sum.calls}회)`] : ['던질 때 터짐', sum.tosses ? `${Math.round((sum.busts * 1000) / sum.tosses) / 10}%` : '-'], ['처치한 적', fmtNum(sum.kills)],
      ];
      lines.forEach(([label, v], i) => {
        const col = i % 2;
        const x = 340 + col * 148;
        const y = 182 + Math.floor(i / 2) * 26;
        drawText(g, label, x, y, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, v, x, y + 11, { font: 'md', color: i === 0 ? C.yellow_3 : C.white, shadow: true });
      });
      // [FX9] 진행 중 런: 배드 트립 실제/기대 — 운과 버그를 구분하기 쉽게
      const runLine0 = ctx.state.run && ctx.state.run.screen !== 'over' ? bustRunLine(liveBustStats(ctx.state.run)) : null;
      const runLine = runLine0 && ctx.state.run.rulesVersion === 2 ? runLine0.replace(/배드 트립/g, '터짐') : runLine0; // 새 규칙 런은 「터짐」
      if (runLine) drawText(g, runLine, 340, 260, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 280 });
      // 일일 도전 기록
      drawPanel(g, 'ui_frame_dark', 328, 280, 300, 70);
      drawText(g, '일일 도전', 340, 286, { font: 'md', color: C.yellow_3, shadow: true });
      drawText(g, sum.dailyRuns ? `${sum.dailyRuns}회 · 승리 ${sum.dailyWins} · 최고 ${fmtNum(sum.dailyBest)}점` : '아직 도전한 적이 없어요', 628 - 10, 288, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
      daily.slice(0, 3).forEach((d, i) => {
        const y = 304 + i * 14;
        drawText(g, d.date, 340, y, { font: 'sm', color: C.white, shadow: true });
        drawText(g, d.outcome === 'victory' ? '승리' : '패배', 420, y, { font: 'sm', color: d.outcome === 'victory' ? C.lime_3 : C.orange_3, shadow: true });
        drawText(g, `${d.floor}층`, 462, y, { font: 'sm', color: C.mauve_2, shadow: true });
        drawText(g, `${fmtNum(d.score)}점`, 618, y, { font: 'sm', align: 'right', color: C.cyan_3, shadow: true });
      });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() {},
  };
}
