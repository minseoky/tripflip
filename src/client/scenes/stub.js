// "준비 중" 임시 씬. K2(전투)·K3(런 화면)·K5(메타 화면)가 자기 씬 파일을 통째로 교체하면 된다.
import { drawBackground } from '../gfx/sprites.js';
import { drawText, C } from '../text.js';
import { createUi } from '../gfx/widgets.js';
import { sceneForRunScreen } from '../nav.js';

/** 팩토리 생성기: stubFactory('battle', '전투') → (ctx) => scene. */
export function stubFactory(id, label) {
  return function createStubScene(ctx) {
    let ui = null;
    let t = 0;
    return {
      enter() {
        t = 0;
        ui = createUi(ctx);
        ui.button({ x: 260, y: 270, w: 120, h: 28, label: '허브로', variant: 'primary', onClick: () => { ctx.scenes.go('hub'); } });
        if (ctx.state.run) {
          ui.button({ x: 260, y: 306, w: 120, h: 24, label: '런 포기', font: 'sm', onClick: () => { ctx.state.endRun(); ctx.scenes.go('hub'); } });
        }
      },
      update() { t++; ui.update(); },
      render(g) {
        drawBackground(g, 'bg_title', ctx.cycle.clock, { reduceFx: ctx.cycle.reduceFx, layers: ['far'] });
        g.fillStyle = C.void;
        g.globalAlpha = 0.55;
        g.fillRect(0, 0, 640, 360);
        g.globalAlpha = 1;
        const bob = Math.round(Math.sin(t / 12) * 2);
        drawText(g, '준비 중', 320, 120 + bob, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
        drawText(g, `${label} 화면 (${id})`, 320, 150, { font: 'md', align: 'center', color: C.white, shadow: true });
        const run = ctx.state.run;
        if (run) drawText(g, `런 상태: ${run.screen} · ${run.speciesId} · HP ${run.hp}/${run.maxHp} · 별빛 조각 ${run.gold}`, 320, 178, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true });
        ui.render(g);
      },
      onInput(ev) { ui.onInput(ev); },
      exit() { ui = null; },
    };
  };
}

export const createStubScene = (ctx) => stubFactory('stub', '임시')(ctx);
export { sceneForRunScreen };
