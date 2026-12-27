// 부트 씬: 코인이 구르며 채워지는 로딩 바. main.js 가 ctx.boot = { progress, label, error } 를 갱신한다.
// 이 씬이 보일 때 로드된 건 최소 에셋(로딩 코인·바·작은 로고)뿐이라 큰 로고는 쓰지 않는다(타이틀 로고와 겹침 방지).
import { drawAsset, drawPanel, drawNumber } from '../gfx/sprites.js';
import { drawText, PAL, C } from '../text.js';
import { createUi } from '../gfx/widgets.js';
import { mulberry32 } from '../gfx/dissolve.js';

const BAR = { x: 170, y: 214, w: 300, h: 12 };
const PINGPONG = [0, 1, 2, 3, 4, 3, 2, 1];
// 로딩 중 세계관 한 줄(데이터가 아직 안 올라온 시점이라 여기에 둔다)
const LOADING_LINES = [
  '하우스는 확률을 팔고, 못 팔면 자기가 가진다.',
  '문어 딜러의 월급은 석 달째 하우스 서랍에 있다.',
  '식힘 캔디는 한 알만 먹기로 했다. 늘 그랬다.',
  '가장자리에 서는 코인은 하우스 계산기를 멈춘다.',
  '주머니 속 코인은 아직 아무 면도 아니다.',
];

export function createBootScene(ctx) {
  let t = 0;
  let shown = 0;
  let ui = null;
  const rnd = mulberry32(99);
  const loadingLine = LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)];
  const stars = Array.from({ length: 70 }, () => ({ x: Math.floor(rnd() * 640), y: Math.floor(rnd() * 360), c: [30, 13, 20, 9, 27][Math.floor(rnd() * 5)], ph: Math.floor(rnd() * 90) }));

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
    },
    update() {
      t++;
      shown += (Math.min(1, ctx.boot.progress) - shown) * 0.12;
      if (ctx.boot.error && ui.widgets().length === 0) {
        ui.button({ x: 260, y: 270, w: 120, h: 28, label: '다시 시도', variant: 'primary', onClick: () => window.location.reload() });
      }
      ui.update();
    },
    render(g) {
      g.fillStyle = PAL[0];
      g.fillRect(0, 0, 640, 360);
      // 별밭(느린 깜빡임 ≤ 1Hz, 효과 줄이기에선 정지)
      for (const s of stars) {
        if (!ctx.cycle.reduceFx && ((t + s.ph) % 90) < 6) continue;
        g.fillStyle = PAL[s.c === 30 ? 29 : s.c];
        g.fillRect(s.x, s.y, 1, 1);
      }
      drawAsset(g, 'logo_small', 240, 150);
      const err = ctx.boot.error;
      if (err) {
        drawText(g, '불러오지 못했어요', 320, 200, { font: 'md', align: 'center', color: C.orange_3, shadow: true });
        drawText(g, err, 320, 218, { font: 'sm', align: 'center', color: C.mauve_2, maxWidth: 480, shadow: true });
        ui.render(g);
        return;
      }
      drawPanel(g, 'ui_bar_mojo', BAR.x, BAR.y, BAR.w, BAR.h, { frame: 0, slice: 3 });
      const fw = Math.round((BAR.w - 2) * Math.min(1, shown));
      if (fw > 2) {
        g.save();
        g.beginPath();
        g.rect(BAR.x + 1, BAR.y + 1, fw, BAR.h - 2);
        g.clip();
        drawPanel(g, 'ui_bar_mojo', BAR.x + 1, BAR.y + 1, BAR.w - 2, BAR.h - 2, { frame: 1, slice: 2 });
        g.restore();
      }
      // 코인이 막대 끝을 구른다(10fps 핑퐁)
      const cx = BAR.x + 1 + fw;
      const f = PINGPONG[Math.floor(t / 6) % PINGPONG.length];
      const hop = Math.abs(Math.round(Math.sin(t / 7) * 2));
      drawAsset(g, 'ui_loading_coin', cx - 12, BAR.y - 20 - hop, { frame: f });
      drawNumber(g, `${Math.round(Math.min(1, shown) * 100)}%`, 320, BAR.y + 20, { align: 'center', sheet: 'fx_num_luck', scale: 1 });
      const dots = '.'.repeat((t >> 4) % 4);
      drawText(g, `${ctx.boot.label || '준비'} 불러오는 중${dots}`, 320, BAR.y + 34, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
      drawText(g, loadingLine, 320, BAR.y + 62, { font: 'sm', align: 'center', color: C.violet_4, shadow: true, maxWidth: 520 });
    },
    onInput(ev) { if (ui) ui.onInput(ev); },
  };
}
