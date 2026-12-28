// FX39: 화면 멈춤 감시. DOM·씬에 의존하지 않는 순수 모듈 — 틱을 세다가 한도를 넘기면 한 번만 onSuspect 를 부른다.
export const FREEZE_TICKS = 600; // 60틱/초 기준 10초

/** 진행 틱 감시기: tick() 을 매 업데이트 부르고, 진행이 있으면 reset(). 한도(limit)를 넘기면 onSuspect() 를 한 번 부른다. */
export function createWatchdog({ limit = FREEZE_TICKS, onSuspect } = {}) {
  let n = 0;
  let fired = false;
  return {
    tick() {
      if (fired) return false;
      if (++n < limit) return false;
      fired = true;
      if (onSuspect) onSuspect(n);
      return true;
    },
    reset() { n = 0; fired = false; },
    get ticks() { return n; },
    get fired() { return fired; },
  };
}

/**
 * 프레임 예외 가드: run(label, fn) 이 fn 의 예외를 삼키고(프레임당 1회만 diag 기록) 연속 실패가 limit 번이면
 * onFallback(err) 를 한 번 부른다. 성공하면 연속 횟수가 0 으로 돌아간다. 메인 루프가 한 번의 예외로 죽지 않게 한다.
 */
export function createFrameGuard({ log = () => {}, limit = 3, onFallback = () => {} } = {}) {
  let fails = 0;
  let loggedThisFrame = false;
  let fell = false;
  return {
    beginFrame() { loggedThisFrame = false; },
    /** 한 프레임의 update·render 묶음이 모두 성공했을 때 부른다. */
    endFrame(ok) { if (ok) fails = 0; },
    run(label, fn) {
      try {
        fn();
        return true;
      } catch (e) {
        if (!loggedThisFrame) {
          loggedThisFrame = true;
          fails++;
          try { log('frame_error', { where: label, msg: String((e && e.message) || e).slice(0, 120), n: fails }); } catch { /* 진단은 게임을 막지 않는다 */ }
          if (fails >= limit && !fell) { fell = true; try { onFallback(e); } catch { /* 폴백 실패는 삼킨다 */ } }
        }
        return false;
      }
    },
    get fails() { return fails; },
    get fell() { return fell; },
    reset() { fails = 0; fell = false; loggedThisFrame = false; },
  };
}
