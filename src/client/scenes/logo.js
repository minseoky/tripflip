// 타이틀 로고: logo_main 에 인덱스 링 LUT 를 적용해 줄무늬·네온 외곽이 도는 팔레트 사이클링 + 2초마다 6틱 글리치(ART §8).
import { drawAsset, ringLut, assetInfo } from '../gfx/sprites.js';
import { PAL } from '../text.js';
import { mulberry32 } from '../gfx/dissolve.js';

// assets/logo/logo_main.json `cycle`
const RINGS = [[9, 24, 27, 17, 13, 20], [10, 21, 14, 18], [8, 19, 12, 16]];
export const LOGO_GLITCH_EVERY = 120;
export const LOGO_GLITCH_TICKS = 6;

/** 글리치 상태(순수): t 틱에서 글리치 중이면 { phase } 아니면 null. 초당 1회 이하 보장(120틱 주기 6틱). */
export function logoGlitchAt(t) {
  const k = t % LOGO_GLITCH_EVERY;
  return t >= LOGO_GLITCH_EVERY && k < LOGO_GLITCH_TICKS ? { phase: k, round: Math.floor(t / LOGO_GLITCH_EVERY) } : null;
}

export function createLogo(ctx) {
  let t = 0;
  let forced = 0; // 디버그·QA: 지정한 틱 동안 글리치를 강제로 보여 준다
  return {
    update() { t++; if (forced > 0) forced--; },
    forceGlitch(ticks = 6) { forced = ticks; },
    /** (x, y) = 로고 좌상단. 반환 { x, y, w, h }. */
    render(g, x, y, { id = 'logo_main' } = {}) {
      const reduce = ctx.cycle.reduceFx;
      const lut = ringLut(RINGS, t, { fps: 6, reduceFx: reduce });
      const o = { lut, lutKey: `logo:${lut.join(',')}` };
      const info = assetInfo(id);
      const gl = reduce ? null : forced > 0 ? { phase: forced, round: 7 } : logoGlitchAt(t);
      if (gl) {
        drawAsset(g, id, x - 1, y, { tint: PAL[9], alpha: 0.9 });
        drawAsset(g, id, x + 1, y, { tint: PAL[13], alpha: 0.9 });
      }
      drawAsset(g, id, x, y, o);
      if (gl) {
        const rnd = mulberry32(gl.round * 131 + gl.phase);
        const img = lutImage(id, o);
        for (let i = 0; i < 3; i++) {
          const h = 4 + Math.floor(rnd() * 5);
          const sy = Math.floor(rnd() * (info.h - h));
          const dx = (rnd() < 0.5 ? -1 : 1) * (3 + Math.floor(rnd() * 4));
          g.drawImage(img, 0, sy, info.w, h, x + dx, y + sy, info.w, h);
        }
      }
      return { x, y, w: info.w, h: info.h };
    },
  };
}

import { lutCanvas } from '../gfx/sprites.js';
function lutImage(id, o) { return lutCanvas(id, o.lut, o.lutKey); }
