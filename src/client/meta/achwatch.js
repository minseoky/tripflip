// 플레이 중 업적 토스트: state.commitRun 을 감싸 런 저장 때마다 '이미 만족한 새 업적'을 알린다(저장은 런 종료 때 applyRunEnd 가).
import { liveAchievements } from './settle.js';

/** ctx 당 한 번만 설치. 반환 = 해제 함수. 이미 알린 업적은 다시 알리지 않는다(런이 바뀌면 초기화). */
export function installAchievementWatcher(ctx) {
  const st = ctx.state;
  if (st.__achWatch) return st.__achWatch;
  const orig = st.commitRun.bind(st);
  let announced = new Set();
  let seed = null;
  st.commitRun = (run) => {
    const saved = orig(run);
    try {
      if (!run) { announced = new Set(); seed = null; return saved; }
      if (run.seed !== seed) { announced = new Set(); seed = run.seed; }
      if (run.outcome) return saved; // 결과 화면이 일괄 처리
      for (const id of liveAchievements(ctx.content, st.save, run)) {
        if (announced.has(id)) continue;
        announced.add(id);
        const a = ctx.content.getAchievement(id);
        ctx.ui.toast(`업적 달성 · ${a.name}`, { tone: 'good', frames: 150 });
        ctx.audio.playSfx('sfx_achievement');
      }
    } catch (e) { console.warn('[achwatch]', e); }
    return saved;
  };
  const off = () => { st.commitRun = orig; delete st.__achWatch; };
  st.__achWatch = off;
  return off;
}
