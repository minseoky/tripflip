// 저장된 런 이어하기(허브·타이틀 공용). restoreRun 이 검증하고, 깨졌으면 런을 비우고 알린다.
import { restoreRun } from '../shared/run.js';
import { sceneForRunScreen } from './nav.js';

/** 이어하기 가능 여부(세이브에 진행 중인 런). */
export const hasSavedRun = (ctx) => !!(ctx.state.savedRun() && !ctx.state.savedRun().outcome);

/** 저장된 런을 복원해 해당 화면으로 이동. 실패하면 false(저장된 런은 폐기). */
export function resumeRun(ctx) {
  const saved = ctx.state.savedRun();
  if (!saved) return false;
  try {
    const run = restoreRun(ctx.content, saved);
    ctx.state.run = run;
    ctx.scenes.go(sceneForRunScreen(run.screen));
    return true;
  } catch (e) {
    console.warn('[resume] 저장된 런을 복원하지 못함', e);
    ctx.state.endRun();
    ctx.ui.toast('저장된 런이 손상되어 지웠어요', { tone: 'warn' });
    return false;
  }
}
