// 플레이 중 업적 토스트: state.commitRun 을 감싸 런 저장 때마다 '이미 만족한 새 업적'을 알린다(저장은 런 종료 때 applyRunEnd 가).
import { liveAchievements } from './settle.js';
import { ladderHidden } from './ladder.js';

/** ctx 당 한 번만 설치. 반환 = 해제 함수. 이미 알린 업적은 다시 알리지 않는다(런이 바뀌면 초기화). */
export function installAchievementWatcher(ctx) {
  const st = ctx.state;
  if (st.__achWatch) return st.__achWatch;
  const orig = st.commitRun.bind(st);
  let announced = new Set();
  let seed = null;
  let pending = []; // UIQ3: 전투 중에 만족한 업적은 전투 밖(보상·지도 화면)에서 알린다 — 전투 화면에는 토스트를 띄우지 않는다
  let pumping = false;
  const inBattle = () => { const cur = ctx.scenes && ctx.scenes.current && ctx.scenes.current(); return !!cur && cur.id === 'battle'; };
  const show = (id) => {
    if (ladderHidden(st.save)) return; // ST4: 진엔딩 전에는 업적 토스트도 내지 않는다(달성 기록은 그대로)
    const a = ctx.content.getAchievement(id);
    ctx.ui.toast(`업적 달성 · ${a.name}`, { tone: 'good', frames: 110 });
    ctx.audio.playSfx('sfx_achievement');
  };
  /** 토스트 직렬화: 한 번에 1장, 다음 장은 100프레임 뒤(타이머가 없으면 한꺼번에). */
  const pump = () => {
    pumping = false;
    if (inBattle()) return;
    const id = pending.shift();
    if (!id) return;
    show(id);
    if (!pending.length) return;
    if (ctx.tweens && ctx.tweens.wait) { pumping = true; ctx.tweens.wait(100, pump); } else pump();
  };
  st.commitRun = (run) => {
    const saved = orig(run);
    try {
      if (!run) { announced = new Set(); seed = null; pending = []; return saved; }
      if (run.seed !== seed) { announced = new Set(); seed = run.seed; pending = []; }
      if (run.outcome) { pending = []; return saved; } // 결과 화면이 일괄 처리
      for (const id of liveAchievements(ctx.content, st.save, run)) {
        if (announced.has(id)) continue;
        announced.add(id);
        pending.push(id);
      }
      if (!pumping) pump();
    } catch (e) { console.warn('[achwatch]', e); }
    return saved;
  };
  const off = () => { st.commitRun = orig; delete st.__achWatch; };
  st.__achWatch = off;
  return off;
}
