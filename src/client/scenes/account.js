// 계정: 보조 함수(로그아웃·진행 초기화; 허브·설정 공용) + 계정 씬(push, 허브에서 호출).
import { createSave } from '../../shared/save.js';
import { ACCOUNT_HINT, GUEST_KEY } from './title.js';
import { createBackdrop, dimScreen, META_BG } from './common.js';
import { createUi } from '../gfx/widgets.js';
import { drawPanel, drawAsset } from '../gfx/sprites.js';
import { drawText, C } from '../text.js';
import { statsSummary, fmtTime } from '../meta/model.js';

export const RESET_PHRASE = '진행을 초기화할게요';

/** 로그아웃: 서버 세션 종료 + 이 기기의 로컬 진행도 비움(공용 기기 보호; 서버에는 그대로 있다). */
export async function logout(ctx) {
  const st = ctx.state;
  await ctx.api.logout();
  try { window.localStorage.removeItem(ACCOUNT_HINT); window.localStorage.removeItem(GUEST_KEY); } catch { /* 저장 불가 */ }
  st.user = null;
  st.guest = true;
  st.run = null;
  ctx.saveSync.setGuest(true);
  st.setSave(createSave({ now: Date.now() }));
  ctx.ui.toast('로그아웃했어요');
  ctx.scenes.go('title');
}

/** 진행 초기화: 로그인 상태면 서버 DELETE /api/save, 게스트면 로컬 새 세이브. 설정은 유지한다. */
export async function resetProgress(ctx) {
  const st = ctx.state;
  const keep = st.save.settings;
  if (st.user) {
    const res = await ctx.api.deleteSave(RESET_PHRASE);
    if (!res.ok) return { ok: false, message: res.message || '서버에서 초기화하지 못했어요.' };
    st.setSave({ ...res.data.save, settings: keep });
  } else {
    st.setSave({ ...createSave({ now: Date.now() }), settings: keep });
  }
  if (ctx.saveSync.flush) await ctx.saveSync.flush();
  st.run = null;
  return { ok: true };
}

const RECOVERY_HELP = '복구 코드는 가입할 때 한 번만 보여 줘요. 서버에는 해시만 있어 다시 볼 수 없어요. 새 코드가 필요하면 로그아웃해요. 「비밀번호를 잊었어요」에서 기존 코드로 비밀번호를 다시 정해요. 그때 새 복구 코드가 나와요.';

/** 계정 씬(push): 닉네임·저장 위치·요약 + 로그아웃 · 복구 코드 안내 · 진행 초기화(2단계) · 계정 삭제(로그인 화면 이동). */
export function createAccountScene(ctx) {
  const backdrop = createBackdrop(ctx, { bg: META_BG, dim: 0.55, seed: 81, motes: 10 });
  let ui = null;
  let t = 0;
  let sum = null;

  const close = () => { ctx.audio.playSfx('sfx_ui_cancel'); ctx.scenes.pop(); };

  return {
    enter() {
      t = 0;
      ui = createUi(ctx);
      sum = statsSummary(ctx.state.save);
      const user = ctx.state.user;
      const X = 190;
      const W = 260;
      let y = 150;
      if (user) {
        ui.button({
          x: X, y, w: W, h: 28, label: '로그아웃',
          onClick: () => ui.modal({ title: '로그아웃', body: '이 기기의 진행 데이터는 지워지고, 계정에는 그대로 남아요. 로그아웃할까요?', buttons: [{ label: '로그아웃', variant: 'danger', onClick: () => logout(ctx) }, { label: '취소' }] }),
        });
        y += 34;
        ui.button({ x: X, y, w: W, h: 28, label: '복구 코드 재발급 안내', onClick: () => ui.modal({ title: '복구 코드', body: RECOVERY_HELP, width: 360, buttons: [{ label: '확인' }] }) });
        y += 34;
      } else {
        ui.button({ x: X, y, w: W, h: 28, label: '로그인 / 가입', variant: 'primary', onClick: () => ctx.scenes.go('login', { back: 'hub', next: 'hub' }) });
        y += 34;
      }
      ui.button({
        x: X, y, w: W, h: 28, label: '진행 데이터 삭제', variant: 'danger',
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
      y += 34;
      if (user) ui.button({ x: X, y, w: W, h: 28, label: '계정 삭제…', font: 'sm', onClick: () => ctx.scenes.go('login', { back: 'hub', next: 'hub' }) });
      ui.button({ x: 250, y: 292, w: 140, h: 28, label: '닫기', hotkey: 'Escape', onClick: close });
    },
    update() { t++; backdrop.update(); ui.update(); },
    render(g) {
      if (ctx.scenes.depth() <= 1) backdrop.render(g); else dimScreen(g); // 아래 화면(허브 팁 등)이 비치지 않게 눌러 둔다(HW-17)
      const user = ctx.state.user;
      drawPanel(g, 'ui_frame_act_mauve', 150, 24, 340, 306);
      drawText(g, '계정', 320, 36, { font: 'lg', align: 'center', color: C.yellow_3, shadow: true });
      drawPanel(g, 'ui_frame_dark', 170, 62, 300, 78);
      drawAsset(g, 'ui_badge_round', 182, 74, { frame: 0 });
      drawText(g, user ? user.nick : '게스트', 214, 72, { font: 'lg', color: user ? C.cyan_3 : C.white, shadow: true });
      drawText(g, user ? '진행 상황이 계정에 자동 저장돼요' : '이 기기에만 저장돼요(지우면 사라져요)', 214, 94, { font: 'sm', color: C.mauve_2, shadow: true, maxWidth: 250 });
      drawText(g, `런 ${sum.runs} · 승리 ${sum.wins} · 플레이 ${fmtTime(sum.playSec)}`, 320, 118, { font: 'sm', align: 'center', color: C.white, shadow: true });
      ui.render(g);
    },
    onInput(ev) { ui.onInput(ev); },
    exit() {},
  };
}
