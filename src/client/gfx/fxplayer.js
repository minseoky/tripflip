// 이펙트 플레이어: 시트 이펙트(fx_*) 재생 큐 · 숫자/텍스트 팝업 · 파티클 · 화면 흔들림·글리치·비네트.
// ctx.fx 로 노출된다. update() = 고정 스텝(1틱), render(g) = 씬 렌더 뒤에 호출(글리치는 이미 그려진 화면을 변형).
// ART_BIBLE §11.1 한도(흔들림 ≤ 4px·12틱·1초 1회, 글리치 ≤ 8틱·간격 ≥ 1초·전투당 3회)는 여기서 강제한다.
import { drawAsset, drawNumber, assetInfo } from './sprites.js';
import { drawText, drawTextScaled, C, PAL } from '../text.js';
import { ease } from '../tween.js';
import { mulberry32 } from './dissolve.js';

/** 시트별 틱/프레임(ART §9.3). 목록에 없으면 2. */
export const FX_TICKS = Object.freeze({
  fx_spark: 2, fx_impact: 2, fx_ring: 3, fx_shockwave: 2, fx_burst_kaleido: 3, fx_coin_trail: 1, fx_toss_spark: 2, fx_toss_dust: 3,
  fx_toss_lucky: 3, fx_toss_edge: 3, fx_guard: 3, fx_heal: 3, fx_glitch_shards: 3, fx_aura_trip1: 4, fx_aura_trip2: 4, fx_aura_trip3: 4,
  fx_badtrip: 3, fx_portal: 3, fx_wipe_swirl: 2,
});
const LOOPING = new Set(['fx_aura_trip1', 'fx_aura_trip2', 'fx_aura_trip3', 'fx_coin_trail']);
export const POPUP_SHEET = Object.freeze({ dmg: 'fx_num_dmg', heal: 'fx_num_heal', block: 'fx_num_block', luck: 'fx_num_luck' });

const SHAKE_MAX_PX = 4;
const SHAKE_MAX_TICKS = 12;
const GLITCH_MAX_TICKS = 8;
const GLITCH_GAP = 60;

const PARTICLE = {
  dot: { life: [18, 30], speed: [0.6, 1.8], grav: 0.04, colors: [31, 13, 14] },
  star: { life: [24, 40], speed: [0.4, 1.4], grav: 0.01, colors: [27, 28, 31] },
  heart: { life: [30, 46], speed: [0.3, 0.9], grav: -0.02, colors: [9, 8, 10] },
  spark: { life: [8, 16], speed: [1.5, 3.5], grav: 0, colors: [27, 31, 28] },
  dust: { life: [16, 28], speed: [0.4, 1.2], grav: -0.01, colors: [30, 29, 3] },
};
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const STAR = ['..X..', '..X..', 'XXXXX', '..X..', '..X..'];

function stamp(g, rows, x, y, color) {
  g.fillStyle = color;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === 'X') g.fillRect(x + i, y + j, 1, 1);
}

export function createFxPlayer({ renderer = null, getReduceFx = () => false, getClock = () => null, rand = Math.random } = {}) {
  let sheets = [];
  let parts = [];
  let pops = [];
  let shakeUntil = 0;
  let glitch = null; // { left, seed }
  let vignette = null; // { color, left, total }
  let tick = 0;
  let lastGlitch = -9999;
  let lastShake = -9999;
  let glitchCount = 0;
  const shakeLog = []; // UIQ3: 흔들림 시작 기록 { tick, px, ticks } — 1초(60틱)에 1회 이하·≤ 4px 를 점검한다
  let scratch = null;
  const layers = new Map(); // FX65: 코인별 타격 연출 같은 외부 레이어 { update, render, clear?, count? } — 파티클 위·숫자 팝업 아래에 그린다
  const r = (a, b) => a + (b - a) * rand();

  const reduce = () => !!getReduceFx();

  // ── 시트 ──
  /**
   * 시트 이펙트 재생. (x,y) = 중심. opts: scale, recolor, flipH, alpha, ticksPer, loop, until(틱 수 후 정지), delay, follow()→{x,y}, onDone.
   * reduceFx 면 비반복 이펙트는 정지 1프레임(중간)을 12틱 보여 준다(ring/burst 규칙).
   */
  function play(id, x, y, o = {}) {
    const info = assetInfo(id);
    const frames = Math.max(1, info.frames);
    const ticksPer = o.ticksPer || FX_TICKS[id] || 2;
    const e = { id, x, y, t: -(o.delay || 0), frames, ticksPer, loop: o.loop !== undefined ? o.loop : LOOPING.has(id), until: o.until || 0, scale: o.scale || 1, recolor: o.recolor, flipH: o.flipH, alpha: o.alpha, follow: o.follow, onDone: o.onDone, dead: false, still: !!o.static };
    sheets.push(e);
    return { stop() { e.dead = true; }, get done() { return e.dead; } };
  }

  // ── 팝업 ──
  /** 숫자 팝업: value 가 숫자/기호 문자열이면 fx_num_* 시트, 아니면 drawText. kind ∈ dmg|heal|block|luck. */
  function popup(value, x, y, o = {}) {
    pops.push({ value: String(value), x, y, kind: o.kind || 'dmg', t: 0, ticks: o.ticks || 31, rise: o.rise ?? 14, scale: o.scale || 1, color: o.color, font: o.font || 'md', delay: o.delay || 0, text: o.text });
  }
  /** 문자 팝업(예: 'EDGE!', '안전!'). */
  function text(str, x, y, o = {}) {
    pops.push({ value: str, x, y, kind: 'text', t: 0, ticks: o.ticks || 40, rise: o.rise ?? 10, scale: o.scale || 1, color: o.color || C.white, font: o.font || 'lg', delay: o.delay || 0, text: true, shadow: o.shadow ?? C.void });
  }
  const popText = (str, x, y, o = {}) => text(str, x, y, { ticks: o.frames || 24, rise: o.rise, color: o.color, font: o.font });

  // ── 파티클 ──
  function burst(kind, x, y, { count = 8, color, speed = 1 } = {}) {
    const k = PARTICLE[kind] || PARTICLE.dot;
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const sp = r(k.speed[0], k.speed[1]) * speed;
      const life = Math.round(r(k.life[0], k.life[1]));
      parts.push({ kind, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (kind === 'heart' ? 0.4 : 0), grav: k.grav, life, max: life, color: color || PAL[k.colors[Math.floor(rand() * k.colors.length)]] });
    }
    if (parts.length > 500) parts = parts.slice(-500);
  }

  // ── 화면 효과 ──
  /** 화면 흔들림(진폭 ≤ 4px, ≤ 12틱, 1초에 1회 — reduceFx 면 무시). */
  function shake(px = 3, ticks = 8) {
    if (reduce() || !renderer) return false;
    if (tick - lastShake < 60) return false;
    lastShake = tick;
    const pxc = Math.min(SHAKE_MAX_PX, px);
    const tc = Math.min(SHAKE_MAX_TICKS, ticks);
    shakeLog.push({ tick, px: pxc, ticks: tc });
    if (shakeLog.length > 64) shakeLog.shift();
    renderer.shake(pxc, tc);
    return true;
  }
  /** 글리치(가로 블록 3~5개 x 이동). ≤ 8틱, 간격 ≥ 1초, 전투당 3회(resetCounters 로 초기화). reduceFx 면 무시. */
  function glitchFx(ticks = 6) {
    if (reduce() || tick - lastGlitch < GLITCH_GAP || glitchCount >= 3) return false;
    lastGlitch = tick;
    glitchCount++;
    glitch = { left: Math.min(GLITCH_MAX_TICKS, ticks), seed: tick * 7919 };
    return true;
  }
  /** 가장자리 비네트(40px). color = PAL 색 문자열 또는 'rainbow'. reduceFx 면 고정 비네트(변화 없음)이므로 무시. */
  function vignetteFx(color = PAL[7], ticks = 12) {
    if (reduce()) return false;
    vignette = { color, left: ticks, total: ticks };
    return true;
  }

  function update() {
    tick++;
    for (const e of sheets) {
      if (e.follow) { const p = e.follow(); if (p) { e.x = p.x; e.y = p.y; } }
      e.t++;
      if (e.t < 0) continue;
      const fi = Math.floor(e.t / e.ticksPer);
      if (e.until && e.t >= e.until) e.dead = true;
      else if (!e.loop && fi >= e.frames) e.dead = true;
      if (e.dead && e.onDone) { const cb = e.onDone; e.onDone = null; cb(); }
    }
    sheets = sheets.filter((e) => !e.dead);
    for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= 0.97; p.life--; }
    parts = parts.filter((p) => p.life > 0);
    for (const l of layers.values()) l.update();
    for (const q of pops) q.t++;
    pops = pops.filter((q) => q.t < q.ticks + q.delay);
    if (glitch && --glitch.left <= 0) glitch = null;
    if (vignette && --vignette.left <= 0) vignette = null;
  }

  function renderSheets(g) {
    for (const e of sheets) {
      if (e.t < 0) continue;
      let fi = Math.floor(e.t / e.ticksPer);
      if (e.loop) fi %= e.frames;
      if (reduce() && !e.loop && (e.id === 'fx_burst_kaleido' || e.id === 'fx_ring' || e.id === 'fx_shockwave')) fi = Math.min(e.frames - 1, Math.floor(e.frames / 2));
      drawAsset(g, e.id, e.x, e.y, { frame: Math.min(fi, e.frames - 1), scale: e.scale, anchor: 'center', recolor: e.recolor, flipH: e.flipH, alpha: e.alpha });
    }
  }

  function renderParts(g) {
    for (const p of parts) {
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const k = p.life / p.max;
      if (p.kind === 'heart') stamp(g, HEART, x - 3, y - 3, p.color);
      else if (p.kind === 'star') { if (k > 0.3 || p.life % 2) stamp(g, STAR, x - 2, y - 2, p.color); } else if (p.kind === 'spark') { g.fillStyle = p.color; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1); } else if (p.kind === 'dust') { g.fillStyle = p.color; const s = k > 0.5 ? 3 : 2; g.fillRect(x, y, s, s); } else { g.fillStyle = p.color; g.fillRect(x, y, k > 0.4 ? 2 : 1, k > 0.4 ? 2 : 1); }
    }
  }

  function renderPops(g) {
    for (const q of pops) {
      const t = q.t - q.delay;
      if (t < 0) continue;
      const p = t / q.ticks;
      const dy = Math.round(q.rise * ease.outCubic(Math.min(1, p / 0.6)));
      const a = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
      if (q.kind === 'text' || q.text) {
        drawText(g, q.value, q.x, q.y - dy, { font: q.font, color: q.color, align: 'center', shadow: q.shadow ?? C.void, alpha: a, outline: C.ink_purple });
      } else if (q.kind === 'dmg' && q.scale >= 2 && /^\d+$/.test(q.value)) {
        // 숫자 위계(DY-24): 보통 타격 = 주황 큰 글자, 큰 타격 = 노랑 2배 확대 — 시트 숫자는 작고 어두워 몸통 위에서 묻힌다
        const big = q.scale >= 3;
        const o = { font: 'lg', color: big ? C.yellow_4 : C.orange_3, shadow: C.void, outline: PAL[0], align: 'center' };
        const prev = g.globalAlpha;
        g.globalAlpha = prev * a;
        if (big) drawTextScaled(g, q.value, q.x, q.y - dy - 12, 2, o); else drawText(g, q.value, q.x, q.y - dy - 4, o);
        g.globalAlpha = prev;
      } else if (/^[0-9+\-×x%]+$/.test(q.value)) {
        drawNumber(g, q.value, q.x, q.y - dy, { sheet: POPUP_SHEET[q.kind] || 'fx_num_dmg', align: 'center', scale: Math.max(1, Math.round(q.scale)), alpha: a, outline: PAL[0] });
      } else drawText(g, q.value, q.x, q.y - dy, { font: q.font, color: q.color || C.white, align: 'center', shadow: C.void, alpha: a });
    }
  }

  function renderVignette(g) {
    if (!vignette) return;
    const k = vignette.left / vignette.total;
    const bands = 4;
    for (let i = 0; i < bands; i++) {
      const w = 10 * (bands - i);
      const col = vignette.color === 'rainbow' ? PAL[[9, 24, 27, 17, 13, 20][(Math.floor(tick / 4) + i) % 6]] : vignette.color;
      g.globalAlpha = 0.16 * k;
      g.fillStyle = col;
      g.fillRect(0, 0, 640, w);
      g.fillRect(0, 360 - w, 640, w);
      g.fillRect(0, 0, w, 360);
      g.fillRect(640 - w, 0, w, 360);
    }
    g.globalAlpha = 1;
  }

  function renderGlitch(g) {
    if (!glitch) return;
    const cv = g.canvas;
    if (!scratch) scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(640, 360) : Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
    const sg = scratch.getContext('2d');
    sg.drawImage(cv, 0, 0);
    const rnd = mulberry32(glitch.seed + glitch.left);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const h = 4 + Math.floor(rnd() * 5);
      const y = Math.floor(rnd() * (360 - h));
      const dx = (rnd() < 0.5 ? -1 : 1) * (2 + Math.floor(rnd() * 5));
      g.drawImage(scratch, 0, y, 640, h, dx, y, 640, h);
    }
  }

  function render(g) {
    renderSheets(g);
    renderParts(g);
    for (const l of layers.values()) l.render(g);
    renderPops(g);
    renderVignette(g);
    renderGlitch(g);
  }

  return {
    play, popup, text, popText, burst, shake, glitch: glitchFx, vignette: vignetteFx, update, render,
    resetCounters() { glitchCount = 0; },
    /** FX65: 이름으로 레이어를 붙인다(같은 이름은 교체 — 전투가 다시 시작돼도 하나만 남는다). */
    setLayer(name, layer) { if (layer) layers.set(name, layer); else layers.delete(name); },
    clear() { sheets = []; parts = []; pops = []; glitch = null; vignette = null; for (const l of layers.values()) if (l.clear) l.clear(); },
    count: () => sheets.length + parts.length + pops.length + [...layers.values()].reduce((s, l) => s + (l.count ? l.count() : 0), 0),
    state: () => ({ glitch: !!glitch, vignette: !!vignette, sheets: sheets.length, pops: pops.length, glitchCount, shakes: shakeLog.length, lastShake: shakeLog.length ? shakeLog[shakeLog.length - 1] : null }),
    shakeLog: () => shakeLog.slice(),
  };
}
