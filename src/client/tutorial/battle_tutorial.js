// 튜토리얼 전투 컨트롤러: 스포트라이트 엔진 + 전투 세션 훅(행동 가드·결과 고정). 전투 씬이 params.tutorial 일 때만 만든다.
import { createSpotlight } from './spotlight.js';
import { buildBattleSteps } from './battle_steps.js';
import { FORCE } from './scenario.js';
import { forceToss } from './force.js';

export function createBattleTutorial(ctx, S, { onSkip = () => {} } = {}) {
  const steps = buildBattleSteps(S, {});
  const sp = createSpotlight(ctx, { steps, onFinish: (reason) => { if (reason === 'skip') onSkip(); } });
  let lastToast = -999;

  S.hooks = {
    /** 지금 단계가 허용한 행동만 통과(안내 중·연출 중에는 모두 거부). 튜토리얼이 끝나면 전부 허용. */
    allowAct(action) {
      if (!sp.active) return true;
      const s = sp.current();
      return !!(s && sp.phase === 'show' && s.accept && s.accept(action));
    },
    denied() {
      if (S.tick - lastToast < 90) return;
      lastToast = S.tick;
      ctx.ui.toast('지금은 안내된 행동만 할 수 있어요', { tone: 'info', frames: 60 });
    },
    /** 토스 직전: 단계가 정한 면·배드 트립 결과로 RNG 상태를 맞춘다. */
    beforeAct(action) {
      if (!sp.active || action.type !== 'toss') return;
      const s = sp.current();
      if (!s || !s.force) return;
      const f = typeof s.force === 'function' ? s.force(action) : FORCE[s.force];
      if (f) forceToss(S.content, S.real, action.inst, f);
    },
  };

  return {
    get active() { return sp.active; },
    update: () => sp.update(),
    render: (g) => sp.render(g),
    onInput: (ev) => sp.onInput(ev),
    skip: () => sp.skip(),
    spotlight: sp,
    debug() { return { ...sp.debug(), state: { table: S.real.table.length, turn: S.real.turn, trip: S.real.player.trip, luck: S.real.player.luck, hp: S.real.player.hp, enemyHp: S.real.enemies[0] ? S.real.enemies[0].hp : null } }; },
  };
}
