// 계정 보조: 로그아웃·진행 초기화(허브·설정 공용).
import { createSave } from '../../shared/save.js';
import { ACCOUNT_HINT, GUEST_KEY } from './title.js';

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
