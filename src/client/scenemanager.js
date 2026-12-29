// 씬 스택 + 고정 스텝 누적기 + 전환 크로스페이드. DOM 에 의존하지 않는다(스냅샷은 주입).
import { clearTextLayer } from './text.js';
const DIM = 'rgba(11,10,26,0.42)'; // push 오버레이 아래 씬을 가리는 정도(0.6 은 전투 중 팝업에서 너무 어두웠다)

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

export function createSceneManager(ctx, { step = 1 / 60, maxSteps = 5, fadeMs = 120, onStep, snapshot, onEvent, lockMs = 0 } = {}) {
  const factories = new Map();
  let stack = []; // { id, scene, params }
  let acc = 0;
  let fade = null; // { img, t, dur }
  // 화면 전환·해설 닫힘 직후 입력 잠금(FX16-7): 닫으려 누른 같은 자리의 연타가 다음 화면의 버튼을 누르지 않게 한다. 포인터 누름·뗌만 막는다(이동·키는 통과).
  let lockLeft = 0;
  let swallowUp = false;
  const armLock = (ms = lockMs) => { lockLeft = Math.max(lockLeft, Math.round(ms / (step * 1000))); };

  function make(id) {
    const f = factories.get(id);
    if (!f) throw err('UNKNOWN_ID', `unknown scene: ${id}`);
    return f(ctx) || {};
  }

  function startFade() {
    if (!snapshot || fadeMs <= 0) return;
    const img = snapshot();
    if (img) fade = { img, t: 0, dur: fadeMs / 1000 };
  }

  const note = (kind, id, extra) => { if (onEvent) { try { onEvent(kind, { id, stack: stack.map((e) => e.id), ...extra }); } catch { /* 진단 훅 오류는 무시 */ } } };

  function call(entry, name, ...args) {
    if (name === 'enter' || name === 'exit') note(`scene:${name}`, entry.id);
    else if (name === 'onResume') note('scene:resume', entry.id, { res: args[0] ? Object.keys(args[0]).slice(0, 6).join(',') : null });
    const fn = entry.scene[name];
    return typeof fn === 'function' ? fn.apply(entry.scene, args) : undefined;
  }

  return {
    register(id, factory) {
      if (typeof factory !== 'function') throw err('BAD_ARG', 'factory must be a function');
      factories.set(id, factory);
    },
    has: (id) => factories.has(id),

    go(id, params) {
      const scene = make(id); // 실패하면 현재 스택 유지
      note('scene:go', id);
      armLock();
      startFade();
      const old = stack;
      stack = [];
      for (let i = old.length - 1; i >= 0; i--) call(old[i], 'exit');
      const e = { id, scene, params };
      stack.push(e);
      call(e, 'enter', ctx, params);
    },

    push(id, params) {
      note('scene:push', id);
      armLock();
      const e = { id, scene: make(id), params };
      stack.push(e);
      call(e, 'enter', ctx, params);
    },

    pop(result) {
      if (!stack.length) return;
      note('scene:pop', stack[stack.length - 1].id, { res: result ? 'y' : 'n' });
      armLock();
      call(stack.pop(), 'exit');
      const under = stack[stack.length - 1];
      if (under) call(under, 'onResume', result);
    },

    current: () => (stack.length ? stack[stack.length - 1] : null),
    stack: () => stack.map((e) => e.id),
    depth: () => stack.length,

    update(realDt) {
      acc += Math.min(Math.max(realDt, 0), step * maxSteps * 2);
      let n = 0;
      while (acc >= step - 1e-9 && n < maxSteps) {
        acc -= step;
        n++;
        if (lockLeft > 0) lockLeft--;
        const top = stack[stack.length - 1];
        if (top) call(top, 'update', step);
        if (fade) {
          fade.t += step;
          if (fade.t >= fade.dur) fade = null;
        }
        if (onStep) onStep(step);
      }
      if (n >= maxSteps) acc = 0; // 따라잡기 포기(탭 복귀 등)
      return n;
    },

    render(g) {
      for (let i = 0; i < stack.length; i++) {
        if (i > 0) {
          g.fillStyle = DIM;
          g.fillRect(0, 0, 640, 360);
          clearTextLayer(); // UIQ5: 아래 씬의 또렷 글자가 오버레이 위로 비치지 않게
        }
        call(stack[i], 'render', g);
      }
      if (fade) {
        g.globalAlpha = Math.max(0, 1 - fade.t / fade.dur);
        g.drawImage(fade.img, 0, 0);
        g.globalAlpha = 1;
      }
    },

    /** 입력 잠금을 건다(기본 lockMs). 해설 카드를 닫을 때 등. */
    lockInput: (ms) => armLock(ms),
    inputLocked: () => lockLeft > 0,

    dispatchInput(ev) {
      if (ev.pointerType) ctx.touch = ev.pointerType !== 'mouse';
      if (ev.type === 'pointerdown' && lockLeft > 0) { swallowUp = true; return; }
      if (ev.type === 'pointerup' && (lockLeft > 0 || swallowUp)) { swallowUp = false; return; }
      const top = stack[stack.length - 1];
      if (top) call(top, 'onInput', ev);
    },
  };
}
