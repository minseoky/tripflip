// 설정(push 오버레이): BGM/SFX · 음소거 · 전체화면 · 빠른 연출·속도 · 효과 줄이기 · 색각 보조 · 확률 표시 · 화면 배율 · 데이터 삭제 · 로그아웃.
import { createBackdrop } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel } from '../gfx/sprites.js';
import { drawText, C } from '../text.js';
import { logout, resetProgress } from './account.js';

export { resetProgress };

const SCALES = [['auto', '자동'], [2, '2×'], [3, '3×'], [4, '4×']];
const SPEEDS = [[1, '1×'], [1.5, '1.5×'], [2, '2×']];
const P = { x: 90, y: 14, w: 460, h: 332 };

export function createSettingsScene(ctx) {
  const backdrop = createBackdrop(ctx, { dim: 0.5, seed: 31, motes: 12 });
  let ui = null;
  let params = {};
  let lastSfxAt = 0;
  let speedTabs = null;
  let t = 0;

  const st = () => ctx.state;
  const s = () => ctx.state.save.settings;

  function leave() {
    ctx.audio.playSfx('sfx_ui_cancel');
    if (ctx.scenes.depth() > 1) ctx.scenes.pop();
    else ctx.scenes.go(params.returnTo || 'title');
  }

  return {
    enter(_c, p) {
      params = p || {};
      t = 0;
      ui = createUi(ctx);
      const set = (patch) => st().patchSettings(patch);
      const X = 120;
      const SX = 262;
      ui.slider({ x: SX, y: 56, w: 200, h: 20, value: s().bgm, label: 'bgm', onChange: (v) => set({ bgm: v }) });
      ui.slider({ x: SX, y: 86, w: 200, h: 20, value: s().sfx, label: 'sfx', onChange: (v) => {
        set({ sfx: v });
        if (t - lastSfxAt > 12) { lastSfxAt = t; ctx.audio.playSfx('sfx_coin_land'); }
      } });
      ui.toggle({ x: X, y: 116, label: '소리 끄기', value: ctx.audio.isMuted(), onChange: (v) => ctx.audio.mute(v) });
      ui.toggle({ x: 300, y: 116, label: '전체 화면', value: ctx.renderer.isFullscreen(), onChange: () => { ctx.renderer.toggleFullscreen(); } });
      ui.toggle({ x: X, y: 148, label: '빠른 연출', value: s().fastAnim, onChange: (v) => set({ fastAnim: v }) });
      speedTabs = ui.tabs({ x: 300, y: 152, items: SPEEDS.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SPEEDS.findIndex(([v]) => v === s().animSpeed)), onChange: (id) => set({ animSpeed: id }) });
      const rf = ui.toggle({ x: X, y: 180, label: '효과 줄이기', value: s().reduceFx, onChange: (v) => set({ reduceFx: v }) });
      ui.tipRegion({ x: rf.x, y: rf.y, w: 180, h: 24 }, '번쩍임·글리치·화면 흔들림·팔레트 순환을 끄거나 줄여요.', 'rf');
      const ca = ui.toggle({ x: X, y: 212, label: '색각 보조', value: s().colorAssist, onChange: (v) => set({ colorAssist: v }) });
      ui.tipRegion({ x: ca.x, y: ca.y, w: 180, h: 24 }, '앞면/뒷면을 색뿐 아니라 모양 아이콘으로도 강조해요.', 'ca');
      ui.toggle({ x: X, y: 244, label: '확률 표시', value: s().showProb, onChange: (v) => set({ showProb: v }) });
      ui.tabs({ x: 300, y: 283, items: SCALES.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SCALES.findIndex(([v]) => v === s().scale)), onChange: (id) => set({ scale: id }) });
      ui.button({
        x: 112, y: 306, w: 104, h: 28, label: '데이터 삭제', variant: 'danger', font: 'sm',
        onClick: () => ui.modal({
          title: '진행 초기화', body: '도감·기록·해금·저장된 런이 모두 지워져요. 설정은 남아요. 계속할까요?',
          buttons: [{
            label: '지우기', variant: 'danger',
            onClick: () => ui.modal({
              title: '정말요?', body: '되돌릴 수 없어요.',
              buttons: [{ label: '정말 지우기', variant: 'danger', onClick: () => { resetProgress(ctx).then((r) => { if (r.ok) { ctx.ui.toast('진행 상황을 초기화했어요'); ctx.scenes.go('hub'); } else ctx.ui.toast(r.message, { tone: 'warn' }); }); } }, { label: '취소' }],
            }),
          }, { label: '취소' }],
        }),
      });
      if (st().user) ui.button({ x: 224, y: 306, w: 104, h: 28, label: '로그아웃', font: 'sm', onClick: () => logout(ctx) });
      else ui.button({ x: 224, y: 306, w: 104, h: 28, label: '로그인', font: 'sm', onClick: () => ctx.scenes.go('login', { back: 'title', next: 'hub' }) });
      ui.button({ x: 438, y: 306, w: 100, h: 28, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: leave });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g);
      drawPanel(g, 'ui_frame_popup', P.x, P.y, P.w, P.h);
      drawText(g, '설정', 320, 26, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawText(g, '배경음악', 120, 60, { font: 'md', color: C.white, shadow: true });
      drawText(g, '효과음', 120, 90, { font: 'md', color: C.white, shadow: true });
      drawText(g, `${Math.round(s().bgm * 100)}%`, 530, 60, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      drawText(g, `${Math.round(s().sfx * 100)}%`, 530, 90, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      const cap = (txt, y) => drawText(g, txt, 300, y, { font: 'sm', color: C.mauve_2, shadow: true });
      cap('연출 속도', 138);
      cap('번쩍임·글리치·흔들림·색 순환을 줄여요', 188);
      cap('앞/뒷면을 모양 아이콘으로도 구분해요', 220);
      cap('코인 툴팁에 확률을 보여 줘요', 252);
      cap('화면 배율', 270);
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { ctx.tweens.clear(); },
  };
}
