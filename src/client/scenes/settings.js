// 설정(push 오버레이): BGM/SFX · 음소거 · 전체화면 · 빠른 연출·속도 · 효과 줄이기 · 색각 보조 · 확률 표시 · 화면 배율 · 튜토리얼 시작·도움말·상황 해설 켜기/끄기 · 데이터 삭제 · 로그아웃.
import { createBackdrop, dimScreen, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel } from '../gfx/sprites.js';
import { drawText, C, PAL } from '../text.js';
import { logout, resetProgress } from './account.js';
import { hintsOn } from '../tutorial/progress.js';
import { ANIM_SPEEDS, SETTING_SCALES, SETTING_TIP_SIZES, SETTING_FONT_MODES } from '../../shared/save.js';

export { resetProgress };

const SCALE_LABELS = { auto: '자동', 2: '2×', 3: '3×', 4: '4×' };
const TIP_SIZE_LABELS = { normal: '보통', large: '크게' };
const FONT_MODE_LABELS = { pixel: '픽셀', clean: '또렷' };
const SPEED_LABELS = { 1: '1×', 1.5: '1.5×', 2: '2×', 3: '즉시' };
// 선택지 값은 shared/save.js 허용값이 정본 — 라벨만 여기서 붙인다
export const SCALES = SETTING_SCALES.map((v) => [v, SCALE_LABELS[v]]);
export const TIP_SIZES = SETTING_TIP_SIZES.map((v) => [v, TIP_SIZE_LABELS[v]]);
export const FONT_MODES = SETTING_FONT_MODES.map((v) => [v, FONT_MODE_LABELS[v]]);
export const SPEEDS = ANIM_SPEEDS.map((v) => [v, SPEED_LABELS[v]]);
const P = { x: 70, y: 8, w: 500, h: 344 };

export function createSettingsScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.5, seed: 31, motes: 12 });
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

  /** 효과 줄이기 미리보기(DY-35): 꺼져 있으면 색 띠가 흐르고 글리치 조각이 가끔 어긋나며, 켜면 같은 그림이 멈춘다. 번쩍임 없음(≤1.5Hz 이동만). */
  function drawRfPreview(g) {
    const bx = 452;
    const by = 164;
    const on = s().reduceFx;
    drawPanel(g, 'ui_frame_dark', bx, by, 88, 26, { slice: 5 });
    const cyc = [9, 24, 27, 17, 13, 20];
    const k = on ? 0 : Math.floor(t / 8);
    for (let i = 0; i < 10; i++) { g.fillStyle = PAL[cyc[(i + k) % 6]]; g.fillRect(bx + 4 + i * 6, by + 5, 6, 4); }
    const jit = !on && t % 60 < 3 ? 3 : 0;
    g.fillStyle = PAL[13]; g.fillRect(bx + 4 + jit, by + 12, 18, 4);
    g.fillStyle = PAL[9]; g.fillRect(bx + 4 - jit, by + 16, 18, 3);
    drawText(g, on ? '정지' : '미리보기', bx + 84, by + 12, { font: 'sm', align: 'right', color: on ? C.lime_3 : C.mauve_2, shadow: true });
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
      // 연출 속도 하나로 통합: 1× = 끔, 1.5×·2×·즉시 = 빠른 연출(fastAnim; 즉시는 약한 사건의 모션을 생략) — 전투 HUD 의 속도 버튼과 같은 설정
      const curSpeed = s().fastAnim ? (s().animSpeed || 1) : 1;
      ui.tabs({ x: 170, y: 134, items: SPEEDS.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SPEEDS.findIndex(([v]) => v === curSpeed)), onChange: (id) => set({ animSpeed: id, fastAnim: id > 1 }) });
      const rf = ui.toggle({ x: X, y: 168, label: '효과 줄이기', value: s().reduceFx, onChange: (v) => set({ reduceFx: v }) });
      ui.tipRegion({ x: rf.x, y: rf.y, w: 160, h: 24 }, '켜면 이렇게 줄어요.\n· 흔들림·화면 깨짐·색수차 없음.\n· 피격 번쩍임은 테두리 링으로.\n· 배경 색 순환·별 깜빡임 정지.\n연출 속도와는 별개예요.', 'rf');
      const ca = ui.toggle({ x: X, y: 200, label: '색각 보조', value: s().colorAssist, onChange: (v) => set({ colorAssist: v }) });
      ui.tipRegion({ x: ca.x, y: ca.y, w: 160, h: 24 }, '앞면/뒷면을 색뿐 아니라 모양 아이콘으로도 강조해요.', 'ca');
      ui.toggle({ x: X, y: 232, label: '확률 표시', value: s().showProb, onChange: (v) => set({ showProb: v }) });
      ui.tabs({ x: 358, y: 264, items: SCALES.map(([v, l]) => ({ id: v, label: l })), active: Math.max(0, SCALES.findIndex(([v]) => v === s().scale)), onChange: (id) => set({ scale: id }) });
      // UIQ5: 본문 글꼴 — 툴팁 본문·긴 설명·수치만 또렷(비픽셀)하게. 제목·버튼·배너는 항상 픽셀.
      ui.tabs({ x: 454, y: 289, font: 'sm', items: FONT_MODES.map(([v, l]) => ({ id: v, label: l })), active: s().fontMode === 'clean' ? 1 : 0, onChange: (id) => set({ fontMode: id }) });
      ui.tipRegion({ x: 424, y: 288, w: 26, h: 24 }, '툴팁 본문·긴 설명·수치를 매끈한 글꼴로 보여 줘요.\n제목과 버튼은 픽셀로 남아요.', 'fm');
      ui.tabs({ x: 454, y: 201, font: 'sm', items: TIP_SIZES.map(([v, l]) => ({ id: v, label: l })), active: s().tipSize === 'large' ? 1 : 0, onChange: (id) => set({ tipSize: id }) });
      ui.toggle({ x: 410, y: 232, label: '상황 해설', value: hintsOn(s()), onChange: (v) => {
        // 켜면 처음 일어나는 일을 한 번씩 카드로 알려 주고(본 기록은 유지), 끄면 일절 뜨지 않는다
        set({ tutorialHints: v });
        if (!v && ctx.explain) ctx.explain.clearQueue();
        ctx.ui.toast(v ? '처음 일어나는 일을 카드로 알려 줘요' : '상황 해설을 껐어요', { tone: 'good', frames: 90 });
      } });
      const dg = ui.toggle({ x: X, y: 288, label: '오류 진단 로그 보내기', value: s().diagLog !== false, onChange: (v) => set({ diagLog: v }) });
      ui.tipRegion({ x: dg.x, y: dg.y, w: 190, h: 24 }, '문제 원인을 찾는 데만 쓰이고\n개인정보는 보내지 않아요.', 'dg');
      // 실험: 새 규칙(Rules v2: 열기·터짐·정산). 새 런부터 적용되고, 진행 중인 런은 시작한 규칙으로 끝까지 간다.
      const nr = ui.toggle({ x: 330, y: 288, label: '새 규칙', value: s().rulesVersion !== 1, onChange: (v) => {
        set({ rulesVersion: v ? 2 : 1 });
        ctx.ui.toast(v ? '새 규칙은 새 런부터 적용돼요' : '예전 규칙으로 돌아왔어요', { tone: 'good', frames: 90 });
      } });
      ui.tipRegion({ x: nr.x, y: nr.y, w: 64, h: 24 }, '열기·터짐·정산 규칙으로 새 런을 시작해요.\n끄면 예전 규칙으로 돌아가요. 진행 중인 런은 그대로예요.', 'nr');
      ui.button({ x: X, y: 258, w: 118, h: 28, label: '튜토리얼 시작', font: 'sm', onClick: () => ctx.scenes.go('battle', { tutorial: true }) });
      ui.button({ x: X + 126, y: 258, w: 90, h: 28, label: '도움말', font: 'sm', onClick: () => ctx.scenes.push('help') });
      ui.button({
        x: 300, y: 318, w: 104, h: 28, label: '데이터 삭제', variant: 'danger', font: 'sm',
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
      if (st().user) ui.button({ x: 98, y: 318, w: 104, h: 28, label: '로그아웃', font: 'sm', onClick: () => logout(ctx) });
      else ui.button({ x: 98, y: 318, w: 104, h: 28, label: '로그인', font: 'sm', onClick: () => ctx.scenes.go('login', { back: 'title', next: 'hub' }) });
      ui.button({ x: 450, y: 318, w: 100, h: 28, label: '닫기', variant: 'primary', hotkey: 'Escape', onClick: leave });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g); else dimScreen(g);
      drawPanel(g, 'ui_frame_act_mauve', P.x, P.y, P.w, P.h);
      drawText(g, '설정', 320, 20, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawText(g, '배경음악', 98, 50, { font: 'md', color: C.white, shadow: true });
      drawText(g, '효과음', 98, 78, { font: 'md', color: C.white, shadow: true });
      drawText(g, `${Math.round(s().bgm * 100)}%`, 542, 50, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      drawText(g, `${Math.round(s().sfx * 100)}%`, 542, 78, { font: 'md', align: 'right', color: C.cyan_3, shadow: true });
      drawText(g, '연출 속도', 98, 141, { font: 'md', color: C.white, shadow: true });
      drawText(g, '전투 중 오른쪽 위 버튼·V 키로도 바꿔요', 336, 142, { font: 'sm', color: C.mauve_2, shadow: true });
      const cap = (txt, y) => drawText(g, txt, 250, y + 9, { font: 'sm', color: C.mauve_2, shadow: true });
      cap('번쩍임·화면 깨짐·흔들림·색 순환을 줄여요', 168);
      drawRfPreview(g);
      cap('앞/뒷면을 모양으로도 구분해요', 200);
      drawText(g, '툴팁 글자', 398, 209, { font: 'sm', color: C.mauve_2, shadow: true });
      cap('코인 툴팁에 확률을 보여 줘요', 232);
      drawText(g, '글자', 428, 297, { font: 'sm', color: C.mauve_2, shadow: true });
      drawText(g, '화면 배율', 296, 268, { font: 'sm', color: C.mauve_2, shadow: true });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() { /* push 오버레이: 아래 씬의 트윈을 건드리지 않는다 */ },
  };
}
