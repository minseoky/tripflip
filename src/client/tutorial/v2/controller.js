// v2 튜토리얼 전투 컨트롤러: 스포트라이트 엔진 + v2 세션 훅(행동 가드·결과 고정). 전투 씬이 params.tutorial 일 때만 만든다.
import { createSpotlight } from '../spotlight.js';
import { buildStepsV2 } from './steps.js';
import { FORCE } from './scenario.js';
import { forceTossV2 } from './force.js';
import { COPY_V2 } from './copy.js';

export function createBattleTutorialV2(ctx, S, { onSkip = () => {}, onDone = () => {} } = {}) {
  const steps = buildStepsV2(S);
  const sp = createSpotlight(ctx, { steps, panelW: 340, keywordPanel: false, onFinish: (reason) => { if (reason === 'skip') onSkip(); else onDone(); } });
  let lastToast = -999;

  S.hooks = {
    /** 지금 단계가 허용한 행동만 통과(안내 중·연출 중에는 모두 거부). 튜토리얼이 끝나면 전부 허용. */
    allowAct(action) {
      if (!sp.active) return true;
      const s = sp.current();
      return !!(s && sp.phase === 'show' && s.accept && s.accept(action));
    },
    denied(action) {
      if (S.tick - lastToast < 90) return;
      lastToast = S.tick;
      const s = sp.current();
      const wrongCoin = s && action && action.type === 'toss' && s.kind === 'action';
      ctx.ui.toast(wrongCoin ? COPY_V2.deniedCoin : COPY_V2.denied, { tone: 'info', frames: 60 });
    },
    /** 토스 직전: 단계가 정한 면·터짐 결과로 RNG 상태를 맞춘다. */
    beforeAct(action) {
      if (!sp.active || action.type !== 'toss') return;
      const s = sp.current();
      if (!s || !s.force) return;
      const f = typeof s.force === 'function' ? s.force(action) : FORCE[s.force];
      if (f) forceTossV2(S.content, S.real, action.inst, f);
    },
  };

  return {
    get active() { return sp.active; },
    update: () => sp.update(),
    render: (g) => sp.render(g),
    onInput: (ev) => sp.onInput(ev),
    skip: () => sp.skip(),
    spotlight: sp,
    debug() {
      const r = S.real;
      return { ...sp.debug(), state: { table: r.table.length, turn: r.turn, heat: r.player.heat, hp: r.player.hp, enemyHp: r.enemies[0] ? r.enemies[0].hp : null, busts: r.stats.busts } };
    },
  };
}
