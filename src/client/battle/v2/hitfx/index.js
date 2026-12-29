// FX65: 타격 연출 재생기 — 배정된 원형 타임라인을 인스턴스로 돌리고(update/render), 대상 반응·사운드 예약을 맡는다.
//  createHitFx({ stage, getReduceFx, getSpeed, getTier, onSfx, makeCanvas, getSecondary, drawActor }) → { play, update, render, clear, count, state }
//  play(spec) → { length, shake, hitStop, vignette, pulse, sfx } | null   (null = 즉시 속도 등으로 아무것도 안 그림)
//  동시 인스턴스 ≤ 4(5번째는 가장 오래된 것을 즉시 끝낸다), 타격 보이스는 6틱(≈100 ms) 창에 ≤ 3, 같은 원형이 2초 안에 다시 나면 피치 ±1 st 교대.
import { buildHitTimeline } from './timeline.js';
import { drawHitFrame } from './render.js';
import { drawAsset } from '../../../gfx/sprites.js';
import { C } from '../../../text.js';

export const MAX_INSTANCES = 4;
export const VOICE_WINDOW = 6; // 틱(= 100 ms)
export const MAX_VOICES = 3;
export const SAME_FX_TICKS = 120; // 2초
const FLOOR = 236;

/** 사운드 게이트(순수): 창 안 보이스 수 제한 + 같은 원형 연속 피치 교대. */
export function createSfxGate({ window = VOICE_WINDOW, max = MAX_VOICES, repeat = SAME_FX_TICKS } = {}) {
  const recent = [];
  const last = new Map(); // fx → { tick, alt }
  return {
    /** → 재생해도 되면 조정된 semitones, 버려야 하면 null. */
    admit(tick, fx, semitones) {
      while (recent.length && tick - recent[0] >= window) recent.shift();
      if (recent.length >= max) return null;
      recent.push(tick);
      const l = last.get(fx);
      let st = semitones;
      if (l && tick - l.tick < repeat) { st += l.alt; last.set(fx, { tick, alt: -l.alt }); } else last.set(fx, { tick, alt: 1 });
      return st;
    },
  };
}

export function createHitFx({ stage, getReduceFx = () => false, getSpeed = () => 1, getTier = () => 3, onSfx = () => {}, makeCanvas = null, getSecondary = () => null, drawActor = defaultDrawActor } = {}) {
  let tick = 0;
  let inst = []; // { tl, t, sfxQ:[{…, at}], fx }
  const gate = createSfxGate();
  let played = 0;

  const geom = (id, dir) => {
    const c = stage.center(id); const h = stage.head(id); const u = stage.unit ? stage.unit(id) : null;
    return { id, cx: c.x, cy: c.y, hy: h.y, fy: FLOOR, boss: !!(u && u.def && u.def.size === 'boss'), dir };
  };

  const emit = (s, fx) => {
    const st = gate.admit(tick, s.name === 'sfx_hit_heavy' ? 'sfx_hit_heavy' : fx, s.semitones);
    if (st === null) return false;
    onSfx(s.name, { semitones: st, vol: s.vol });
    return true;
  };

  function play(spec) {
    const speed = getSpeed();
    if (speed >= 3) return null;
    const targets = (spec.targets || []).map((t) => ({ ...geom(t.id, t.dir ?? 1), level: t.level }));
    if (!targets.length) return null;
    const tl = buildHitTimeline({ fx: spec.fx, tone: spec.tone, level: spec.level, targets, speed, reduceFx: !!getReduceFx(), pitch: spec.pitch || 0, jackpot: !!spec.jackpot, tier: spec.tier ?? getTier(), hit: spec.hit, seed: spec.seed ?? played * 13 + 1 });
    if (!tl) return null;
    played++;
    while (inst.length >= MAX_INSTANCES) inst.shift(); // 가장 오래된 것을 즉시 끝낸다
    const it = { tl, t: 0, sfxQ: [], fx: spec.fx };
    inst.push(it);
    // 대상 반응(L0): 코인별 플래시·밀림·흔들림. 반응이 없으면(전부 막힘) 기본 피격
    for (const gr of tl.groups) {
      const u = stage.unit ? stage.unit(gr.id) : null;
      if (!u) continue;
      const o = gr.reaction ? { dir: gr.d, ...gr.reaction } : { dir: 1 };
      if (spec.reactions !== false) { u.actor.hit(o); if (u.sats) u.sats.forEach((s) => s.hit(o)); }
    }
    for (const s of tl.sfx) { if (s.at <= 0) emit(s, spec.fx); else it.sfxQ.push(s); }
    return { length: tl.length, shake: tl.shake, hitStop: tl.hitStop, vignette: tl.vignette, pulse: tl.pulse, sfx: tl.sfx, tl };
  }

  function update() {
    tick++;
    for (const it of inst) {
      it.t++;
      if (it.sfxQ.length) { const due = it.sfxQ.filter((s) => s.at <= it.t); if (due.length) { it.sfxQ = it.sfxQ.filter((s) => s.at > it.t); for (const s of due) emit(s, it.fx); } }
    }
    inst = inst.filter((it) => it.t < it.tl.length);
  }

  const env = {
    get secondary() { return getSecondary() || undefined; },
    makeCanvas,
    actorOf(id) {
      const u = stage.unit ? stage.unit(id) : null;
      return u ? { art: u.actor.id, x: u.actor.x, y: u.actor.y, scale: u.actor.scale, flipH: !!u.actor.flipH } : null;
    },
    drawActor,
  };

  function render(g) {
    for (const it of inst) drawHitFrame(g, it.tl, it.t, env);
  }

  return {
    play, update, render,
    clear() { inst = []; },
    count: () => inst.length,
    state: () => ({ instances: inst.length, played, tick, fx: inst.map((i) => i.fx) }),
  };
}

function defaultDrawActor(g, art, x, y, o) {
  drawAsset(g, art, x, y, { scale: o.scale, flipH: o.flipH, tint: o.tint || undefined, alpha: o.alpha });
}

/** 브라우저용 작은 캔버스(정수 크기). Node(테스트)에선 null. */
export function browserCanvasFactory() {
  if (typeof OffscreenCanvas !== 'undefined') return (w, h) => new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') return (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  return null;
}

export { C };
