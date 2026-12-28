// 툴팁 조작 안내(FX41): 상세 툴팁·더블탭 선택을 모르는 사람에게 토스트로 한 번만 알린다. 본 기록은 explain/schedule 의 비트마스크(settings.tutorialSeen).
import { hintSeen, hintSeenPatch } from './explain/schedule.js';

export const TIP_COACH = Object.freeze({
  ui_tip_detail: Object.freeze({ mouse: 'Shift 를 누른 채 가리키면 자세히 볼 수 있어요', touch: '코인을 길게 누르면 자세히 볼 수 있어요' }),
  ui_double_tap: Object.freeze({ mouse: '코인을 두 번 눌러 선택해요', touch: '코인을 두 번 눌러 선택해요' }),
});

/** 도움말 규칙 화면 아래 한 줄(FX41). */
export const TIP_HELP = 'Shift 를 누른 채 가리키거나 길게 누르면 코인을 자세히 봐요. 터치에서는 코인을 두 번 눌러 골라요.';

/** 한 번만 토스트. 이미 봤거나 설정·UI 가 없으면 아무것도 안 한다. 반환 보였나. */
export function tipCoachOnce(ctx, id) {
  const st = ctx && ctx.state;
  const line = TIP_COACH[id];
  if (!st || !line || !ctx.ui || !ctx.ui.toast) return false;
  const settings = st.settings || {};
  if (hintSeen(settings, id)) return false;
  try { st.patchSettings(hintSeenPatch(settings, id)); } catch { return false; }
  ctx.ui.toast(ctx.touch ? line.touch : line.mouse, { tone: 'info', frames: 150 });
  return true;
}
