// FX39 안전 화면: 화면 그리기가 연달아 실패하거나 결과 화면이 열리다 던졌을 때의 마지막 방어선.
// 결과 요약(있으면) + 「로비로」 버튼만 — 위젯·배경·에셋에 의존하지 않고 사각형과 글자만 쓴다.
import { drawText, PAL, C } from '../text.js';
import { placeLabel } from '../meta/model.js';

const BTN = { x: 232, y: 226, w: 176, h: 36 };

export function createSafeScene(ctx) {
  let summary = null;
  let hover = false;

  function toHub() {
    try { ctx.state.endRun(); } catch { /* 런 정리 실패는 무시 */ }
    try { ctx.state.run = null; } catch { /* 상태 없음 */ }
    ctx.scenes.go('hub');
  }

  return {
    enter(_c, params) {
      summary = (params && params.summary) || ctx.lastSummary || null;
    },
    update() {},
    render(g) {
      g.fillStyle = PAL[0];
      g.fillRect(0, 0, 640, 360);
      g.fillStyle = PAL[3];
      g.fillRect(60, 40, 520, 240);
      g.fillStyle = PAL[0];
      g.fillRect(62, 42, 516, 236);
      const win = !!(summary && summary.victory);
      drawText(g, win ? '승리!' : '잠깐 멈췄어요', 320, 62, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawText(g, '결과 화면을 그리다 문제가 생겨 간단한 화면으로 바꿨어요.', 320, 100, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      if (summary && summary.score) {
        drawText(g, `총점 ${summary.score.total} · ${placeLabel(summary)}`, 320, 140, { font: 'md', align: 'center', color: C.white, shadow: true });
        drawText(g, '기록은 저장됐어요.', 320, 166, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      }
      g.fillStyle = hover ? PAL[31] : PAL[3];
      g.fillRect(BTN.x, BTN.y, BTN.w, BTN.h);
      drawText(g, '로비로', BTN.x + BTN.w / 2, BTN.y + 11, { font: 'md', align: 'center', color: C.white, shadow: true });
    },
    onInput(ev) {
      const inside = ev.x >= BTN.x && ev.x < BTN.x + BTN.w && ev.y >= BTN.y && ev.y < BTN.y + BTN.h;
      if (ev.type === 'pointermove') hover = inside;
      if ((ev.type === 'pointerup' && inside) || (ev.type === 'keydown' && (ev.key === 'Enter' || ev.key === 'Escape' || ev.key === ' '))) toHub();
    },
    exit() {},
  };
}
