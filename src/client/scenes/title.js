// 타이틀: 사이클링 배경(bg_title) + 팔레트 사이클링 로고(한 번만) + 메뉴 + 양옆에서 idle 하는 외계인.
import { createBackdrop } from './common.js';
import { createLogo } from './logo.js';
import { createUi } from '../gfx/widgets.js';
import { drawAsset } from '../gfx/sprites.js';
import { AlienActor } from '../gfx/aliens.js';
import { drawText, C } from '../text.js';
import { hasSavedRun, resumeRun } from '../resume.js';
import { ease } from '../tween.js';

export const GUEST_KEY = 'tf.guest';
export const ACCOUNT_HINT = 'tf.account'; // 계정이 있었던 기기 표시(없으면 /api/me 를 부르지 않는다)
export const VERSION = 'v0.1.0';

/** 로그인·게스트 선택 후 공통 진입: 허브로. */
export function enterGame(ctx) {
  ctx.scenes.go('hub');
}

export function isEntered(ctx) {
  let guest = false;
  try { guest = !!window.localStorage.getItem(GUEST_KEY); } catch { guest = false; }
  return !!ctx.state.user || guest;
}

export function createTitleScene(ctx) {
  const backdrop = createBackdrop(ctx, { dim: 0, motes: 34 });
  const logo = createLogo(ctx);
  let ui = null;
  let t = 0;
  let actors = [];
  let slide = { v: 0 };
  let btns = [];

  function start() {
    if (hasSavedRun(ctx) && isEntered(ctx)) { if (resumeRun(ctx)) return; }
    if (isEntered(ctx)) ctx.scenes.go('hub');
    else ctx.scenes.go('login', { next: 'hub', back: 'title' });
  }

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      const saved = hasSavedRun(ctx);
      const mk = (o) => { const b = ui.button(o); b.baseY = o.y; btns.push(b); return b; };
      btns = [];
      mk({ x: 240, y: 180, w: 160, h: 30, label: saved ? '이어하기' : '시작하기', font: 'lg', variant: 'primary', onClick: start });
      const row = [
        ['도감', () => ctx.scenes.push('codex')],
        ['설정', () => ctx.scenes.push('settings', { returnTo: 'title' })],
        ['크레딧', () => ctx.scenes.push('credits')],
        [ctx.state.user ? '계정' : '로그인', () => ctx.scenes.go('login', { back: 'title', next: 'hub', tab: 'login' })],
      ];
      row.forEach(([label, fn], i) => mk({ x: 151 + i * 86, y: 222, w: 80, h: 26, label, font: 'md', onClick: fn }));
      ui.focusOn(btns[0]);
      slide = { v: 0 };
      ctx.tweens.to(slide, { v: 1 }, 26, { ease: 'outCubic' });
      actors = [
        new AlienActor({ id: 'species_glim', x: 78, y: 340, scale: 2, seed: 3 }),
        new AlienActor({ id: 'species_zizi', x: 562, y: 340, scale: 2, flipH: true, seed: 5 }),
      ];
      ctx.audio.playBgm('bgm_title');
    },
    update() {
      t++;
      backdrop.update();
      logo.update();
      for (const a of actors) { a.setReduceFx(ctx.cycle.reduceFx); a.update(); }
      btns.forEach((b, i) => {
        const k = ease.outCubic(Math.max(0, Math.min(1, slide.v * 1.4 - i * 0.12)));
        b.y = b.baseY + Math.round((1 - k) * 26);
        b.hit = { x: b.x, y: b.y - ((Math.max(b.h, 40) - b.h) >> 1), w: b.w, h: Math.max(b.h, 40) };
        b.hidden = k <= 0.02;
      });
      ui.update();
    },
    render(g) {
      backdrop.render(g);
      for (const a of actors) a.draw(g);
      // 로고(한 번만): 화면 중앙 상단
      logo.render(g, 160, 26);
      drawAsset(g, 'logo_sub', 209, 128, { alpha: Math.min(1, t / 40) });
      ui.render(g);
      drawText(g, '실제 돈이 오가지 않는 가상 코인 게임이에요', 8, 346, { font: 'sm', color: C.mauve_2, shadow: true });
      drawText(g, VERSION, 632, 346, { font: 'sm', color: C.mauve_2, align: 'right', shadow: true });
      const who = ctx.state.user ? `${ctx.state.user.nick} 님` : '';
      if (who) drawText(g, who, 320, 262, { font: 'sm', color: C.cyan_3, align: 'center', shadow: true });
    },
    onInput(ev) { ui.onInput(ev); },
    forceLogoGlitch(n) { logo.forceGlitch(n); },
    exit() { ctx.tweens.clear(); },
  };
}
