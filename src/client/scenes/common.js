// 메인 화면 공용: 배경(bg_title 사이클링) · 떠다니는 포자 · 제목 띠 · 계정 표시.
import { drawBackground, drawAsset, drawPanel } from '../gfx/sprites.js';
import { drawText, measureText, clearTextLayer, PAL, C } from '../text.js';
import { mulberry32 } from '../gfx/dissolve.js';
import { metaPalette } from '../gfx/actpalette.js';

/** 허브·종족·설정·도감 등 메타 화면 공통 배경(UIQ2 팔레트 getter 정본, UIQ7: 문자열 'bg_hub' 하드코딩 제거). */
export const META_BG = metaPalette('hub').bg;

/** 허브·종족 선택·설정 등이 쓰는 배경. dim = 어둡게(0~1). 카메라는 살짝 흔들리는 패럴랙스(효과 줄이기 시 정지). */
export function createBackdrop(ctx, { bg = 'bg_title', dim = 0.35, seed = 7, motes = 26 } = {}) {
  const rnd = mulberry32(seed);
  const parts = Array.from({ length: motes }, () => ({ x: rnd() * 640, y: rnd() * 360, v: 0.15 + rnd() * 0.35, c: [13, 9, 20, 17, 27][Math.floor(rnd() * 5)], ph: Math.floor(rnd() * 200), s: rnd() < 0.2 ? 2 : 1 }));
  let t = 0;
  return {
    update() {
      t++;
      if (ctx.cycle.reduceFx) return;
      for (const p of parts) { p.y -= p.v; p.x += Math.sin((t + p.ph) / 40) * 0.25; if (p.y < -4) { p.y = 364; p.x = rnd() * 640; } }
    },
    render(g) {
      const cam = ctx.cycle.reduceFx ? { x: 0, y: 0 } : { x: Math.round(Math.sin(t / 150) * 8), y: 0 };
      drawBackground(g, bg, ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, camera: cam });
      if (dim) { g.globalAlpha = dim; g.fillStyle = PAL[0]; g.fillRect(0, 0, 640, 360); g.globalAlpha = 1; }
      for (const p of parts) {
        const tw = ((t + p.ph) >> 4) & 3;
        if (tw === 3 && !ctx.cycle.reduceFx) continue;
        g.fillStyle = PAL[p.c];
        g.globalAlpha = 0.75;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
      g.globalAlpha = 1;
    },
  };
}

/** 오버레이(push 씬) 뒤 화면을 어둡게 눌러 뒤 글자가 비치지 않게 한다. 패널은 불투명(alpha 1)로 그린다. */
export function dimScreen(g, a = 0.72) {
  g.globalAlpha = a; g.fillStyle = PAL[0]; g.fillRect(0, 0, 640, 360); g.globalAlpha = 1;
  clearTextLayer(); // UIQ5
}

/** 화면 제목 띠: 왼쪽 상단 제목(neodgm) + 밑줄 무지개 선. */
export function drawHeader(g, ctx, title, sub) {
  drawText(g, title, 16, 10, { font: 'lg', color: C.white, shadow: true });
  const w = measureText(title, 'lg');
  const cyc = [9, 24, 27, 17, 13, 20];
  const k = ctx.cycle.reduceFx ? 0 : Math.floor((ctx.cycle.clock.rainbow || 0) / 40);
  for (let i = 0; i < w + 8; i += 4) { g.fillStyle = PAL[cyc[((i >> 2) + k) % 6]]; g.fillRect(16 + i, 31, 4, 2); }
  if (sub) drawText(g, sub, 16 + w + 12, 15, { font: 'sm', color: C.mauve_2, shadow: true });
}

/** 상단 우측 계정 표시(닉네임/게스트). */
export function drawAccountTag(g, ctx, x = 628, y = 8) {
  const st = ctx.state;
  const label = st.user ? st.user.nick : '게스트';
  drawPanel(g, 'ui_frame_dark', x - 118, y - 6, 126, 34);
  drawText(g, label, x, y, { font: 'md', align: 'right', color: st.user ? C.cyan_3 : C.white, shadow: true });
  drawText(g, st.user ? '계정에 저장돼요' : '이 기기에만 저장', x, y + 13, { font: 'sm', align: 'right', color: C.mauve_2, shadow: true });
}

export { drawAsset };
