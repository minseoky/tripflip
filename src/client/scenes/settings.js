// 설정(push 오버레이): BGM/SFX · 음소거 · 전체화면 · 빠른 연출·속도 · 효과 줄이기 · 색각 보조 · 확률 표시 · 화면 배율 · 튜토리얼 시작·도움말·상황 해설 켜기/끄기 · 데이터 삭제 · 로그아웃.
import { createBackdrop } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel } from '../gfx/sprites.js';
import { drawText, C } from '../text.js';
import { logout, resetProgress } from './account.js';
import { hintsOn } from '../tutorial/progress.js';

export { resetProgress };

const SCALES = [['auto', '자동'], [2, '2×'], [3, '3×'], [4, '4×']];
const SPEEDS = [[1, '1×'], [1.5, '1.5×'], [2, '2×']];
const P = { x: 70, y: 8, w: 500, h: 344 };

export function createSettingsScene(ctx) {
  const backdrop = createBackdrop(ctx, { dim: 0.5, seed: 31, motes: 12 });
  let ui = null;
  let params = {};
  let lastSfxAt = 0;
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
      const X = 98;
      const SX = 250;
      ui.slider({ x: SX, y: 46, w: 220, h: 20, value: s().bgm, label: 'bgm', onChange: (v) => set({ bgm: v }) });
      ui.slider({ x: SX, y: 74, w: 220, h: 20, value: s().sfx, label: 'sfx', onChange: (v) => {
        set({ sfx: v });
        if (t - lastSfxAt > 12) { lastSfxAt = t; ctx.audio.playSfx('sfx_coin_land'); }
      } });
      ui.toggle({ x: X, y: 104, label: '소리 끄기', value: ctx.audio.isMuted(), onChange: (v) => ctx.audio.mute(v) });
      ui.toggle({ x: 330, y: 104, label: '전체 화면', value: ctx.renderer.isFullscreen(), onChange: () => { ctx.renderer.toggleFullscreen(); } });
      ui.toggle({ x: X, y: 136, label: '빠른 연출', value: s().fastAnim, onChange: (v) => set({ fastAnim: v }) });
      ui.tabs({ x: 380, y: 138, items: SPEEDS.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SPEEDS.findIndex(([v]) => v === s().animSpeed)), onChange: (id) => set({ animSpeed: id }) });
      const rf = ui.toggle({ x: X, y: 168, label: '효과 줄이기', value: s().reduceFx, onChange: (v) => set({ reduceFx: v }) });
      ui.tipRegion({ x: rf.x, y: rf.y, w: 160, h: 24 }, '번쩍임·글리치·화면 흔들림·팔레트 순환을 끄거나 줄여요.', 'rf');
      const ca = ui.toggle({ x: X, y: 200, label: '색각 보조', value: s().colorAssist, onChange: (v) => set({ colorAssist: v }) });
      ui.tipRegion({ x: ca.x, y: ca.y, w: 160, h: 24 }, '앞면/뒷면을 색뿐 아니라 모양 아이콘으로도 강조해요.', 'ca');
      ui.toggle({ x: X, y: 232, label: '확률 표시', value: s().showProb, onChange: (v) => set({ showProb: v }) });
      ui.tabs({ x: 358, y: 264, items: SCALES.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SCALES.findIndex(([v]) => v === s().scale)), onChange: (id) => set({ scale: id }) });
      ui.toggle({ x: 410, y: 232, label: '상황 해설', value: hintsOn(s()), onChange: (v) => {
        // 켜면 처음 일어나는 일을 한 번씩 카드로 알려 주고(본 기록은 유지), 끄면 일절 뜨지 않는다
        set({ tutorialHints: v });
        if (!v && ctx.explain) ctx.explain.clearQueue();
        ctx.ui.toast(v ? '처음 일어나는 일을 카드로 알려 줘요' : '상황 해설을 껐어요', { tone: 'good', frames: 90 });
      } });
      ui.toggle({ x: X, y: 288, label: '오류 진단 로그 보내기', value: s().diagLog !== false, onChange: (v) => set({ diagLog: v }) });
      ui.button({ x: X, y: 258, w: 118, h: 28, label: '튜토리얼 시작', font: 'sm', onClick: () => ctx.scenes.go('battle', { tutorial: true }) });
      ui.button({ x: X + 126, y: 258, w: 90, h: 28, label: '도움말', font: 'sm', onClick: () => ctx.scenes.push('help') });
      ui.button({
        x: 98, y: 318, w: 104, h: 28, label: '데이터 삭제', variant: 'danger', font: 'sm',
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
      if (st().user) ui.button({ x: 212, y: 318, w: 104, h: 28, label: '로그아웃', font: 'sm', onClick: () => logout(ctx) });
      else ui.button({ x: 212, y: 318, w: 104, h: 28, label: '로그인', font: 'sm', onClick: () => ctx.scenes.go('login', { back: 'title', next: 'hub' }) });
      ui.button({ x: 450, y: 318, w: 100, h: 28, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: leave });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g);
      drawPanel(g, 'ui_frame_popup', P.x, P.y, P.w, P.h);
      drawText(g, '설정', 320, 20, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawText(g, '배경음악', 98, 50, { font: 'md', color: C.white, shadow: true });
      drawText(g, '효과음', 98, 78, { font: 'md', color: C.white, shadow: true });
      drawText(g, `${Math.round(s().bgm * 100)}%`, 542, 50, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      drawText(g, `${Math.round(s().sfx * 100)}%`, 542, 78, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      drawText(g, '연출 속도', 318, 142, { font: 'sm', color: C.mauve_2, shadow: true });
      const cap = (txt, y) => drawText(g, txt, 250, y + 9, { font: 'sm', color: C.mauve_2, shadow: true });
      cap('번쩍임·글리치·흔들림·색 순환을 줄여요', 168);
      cap('앞/뒷면을 모양 아이콘으로도 구분해요', 200);
      cap('코인 툴팁에 확률을 보여 줘요', 232);
      drawText(g, '문제 원인을 찾는 데만 쓰이고 개인정보는 보내지 않아요', 290, 297, { font: 'sm', color: C.mauve_2, shadow: true });
      drawText(g, '화면 배율', 296, 268, { font: 'sm', color: C.mauve_2, shadow: true });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { /* push 오버레이: 아래 씬의 트윈을 건드리지 않는다 */ },
  };
}
