// 런 시작 장면 이동: 첫 런이면 인트로 컷을 한 번 보여 준 뒤 첫 화면으로 간다(이미 봤거나 컷 데이터가 없으면 바로 이동).
import { sceneForRunScreen } from '../nav.js';
import { introScenes, seenCut, cutsMuted, CUT_INTRO } from '../story.js';

export function goRunStart(ctx, run) {
  const dest = () => ctx.scenes.go(sceneForRunScreen(run.screen));
  const scenes = introScenes(ctx.raw && ctx.raw.flavor);
  let seen = true;
  try { seen = seenCut(ctx.state.save.settings, CUT_INTRO); } catch { seen = true; }
  if (!scenes.length || seen || cutsMuted(ctx)) { dest(); return; }
  ctx.scenes.go('cutscene', { kind: 'intro', scenes, seenKey: CUT_INTRO, onDone: dest });
}
