// 부트 씬: 진행 막대·로고. main.js 가 ctx.boot = { progress, label, error } 를 갱신한다.
import { drawText, drawTextScaled, C } from '../text.js';

export function createBootScene(ctx) {
  let t = 0;
  let shown = 0;
  let retry = null;

  return {
    enter() { t = 0; },
    update() {
      t++;
      shown += (ctx.boot.progress - shown) * 0.15;
    },
    render(g) {
      g.fillStyle = C.ink;
      g.fillRect(0, 0, 640, 360);
      // 로고(에셋이 이미 로드되어 있으면) 아니면 글자
      if (ctx.assets.status('logo_main') === 'loaded') ctx.renderer.drawSprite(g, 'logo_main', 160, 70);
      else {
        drawTextScaled(g, 'DEEP STATE', 320, 82, 3, { font: 'lg', color: C.paper, align: 'center', shadow: C.red });
        drawTextScaled(g, "OF R'LYEH", 320, 124, 3, { font: 'lg', color: C.gold, align: 'center', shadow: C.red });
      }
      const err = ctx.boot.error;
      if (err) {
        drawText(g, '불러오지 못했어요', 320, 214, { font: 'md', align: 'center', color: C.red, shadow: true });
        drawText(g, err, 320, 232, { font: 'sm', align: 'center', color: C.fog, maxWidth: 480 });
        drawText(g, '[Enter] 또는 화면을 눌러 다시 시도', 320, 280, { font: 'sm', align: 'center', color: C.gold });
        return;
      }
      const w = 200;
      const x = 220;
      const y = 236;
      g.fillStyle = C.fog;
      g.fillRect(x - 2, y - 2, w + 4, 12);
      g.fillStyle = C.slate;
      g.fillRect(x, y, w, 8);
      g.fillStyle = C.gold;
      g.fillRect(x, y, Math.round(w * Math.min(1, shown)), 8);
      // 실뭉치가 막대 끝을 따라 굴러간다
      const bx = x + Math.round(w * Math.min(1, shown));
      g.fillStyle = C.red;
      g.fillRect(bx - 3, y - 6 + ((t >> 3) & 1), 6, 6);
      g.fillStyle = C.wine;
      g.fillRect(bx - 3, y - 1 + ((t >> 3) & 1), 6, 1);
      const dots = '.'.repeat((t >> 4) % 4);
      drawText(g, `${ctx.boot.label || '준비'} 불러오는 중${dots}`, 320, y + 18, { font: 'sm', align: 'center', color: C.fog });
    },
    onInput(ev) {
      if (!ctx.boot.error) return;
      if (ev.type === 'pointerup' || (ev.type === 'keydown' && ev.key === 'Enter')) {
        if (!retry) retry = setTimeout(() => window.location.reload(), 0);
      }
    },
  };
}
