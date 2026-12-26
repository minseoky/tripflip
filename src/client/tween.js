// 이징 함수와 프레임 기반 트윈 매니저. 시간 단위 = update() 호출 횟수(고정 스텝 1/60).

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

const BACK = 1.70158;
export const ease = Object.freeze({
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
  outQuint: (t) => 1 - (1 - t) ** 5,
  inBack: (t) => (BACK + 1) * t * t * t - BACK * t * t,
  outBack: (t) => 1 + (BACK + 1) * (t - 1) ** 3 + BACK * (t - 1) ** 2,
  outElastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1),
  outBounce: (t) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
});

export function createTweens() {
  let list = [];

  function make(frames, delay, onStep, onDone) {
    let resolve;
    const finished = new Promise((r) => { resolve = r; });
    const t = { frames: Math.max(1, Math.round(frames)), delay: Math.max(0, Math.round(delay || 0)), n: 0, onStep, onDone, dead: false, resolve };
    t.handle = {
      get done() { return t.dead; },
      finished,
      cancel() { if (!t.dead) { t.dead = true; resolve(); } },
    };
    list.push(t);
    return t.handle;
  }

  function to(obj, props, frames, opts = {}) {
    const easeFn = typeof opts.ease === 'function' ? opts.ease : ease[opts.ease || 'outQuad'] || ease.outQuad;
    let from = null;
    return make(frames, opts.delay, (p) => {
      if (!from) {
        from = {};
        for (const k of Object.keys(props)) from[k] = obj[k];
      }
      const e = easeFn(p);
      for (const k of Object.keys(props)) obj[k] = p >= 1 ? props[k] : lerp(from[k], props[k], e);
      if (opts.onUpdate) opts.onUpdate(obj, p);
    }, opts.onDone);
  }

  function wait(frames, fn) {
    return make(frames, 0, null, fn);
  }

  function update() {
    if (!list.length) return;
    const cur = list;
    list = []; // update 중 새로 추가된 트윈은 다음 스텝부터
    const keep = [];
    for (const t of cur) {
      if (t.dead) continue;
      if (t.delay > 0) { t.delay--; keep.push(t); continue; }
      t.n++;
      const p = t.n >= t.frames ? 1 : t.n / t.frames;
      if (t.onStep) t.onStep(p);
      if (t.dead) continue;
      if (p >= 1) {
        t.dead = true;
        if (t.onDone) t.onDone();
        t.resolve();
      } else {
        keep.push(t);
      }
    }
    list = keep.concat(list);
  }

  function clear() {
    for (const t of list) t.handle.cancel();
    list = [];
  }

  return { to, wait, update, clear, count: () => list.filter((t) => !t.dead).length };
}
