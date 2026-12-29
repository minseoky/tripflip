// FX65: 타격 연출 원형 16종의 타임라인 모델(순수). 정본 docs/HIT_FX.md §4. 렌더(캔버스)는 render.js.
//  빌더 ARCH[fx](o) → { els, reaction, sfx:[{name, st, vol, at}], shake?, sweep?(g) }
//   o = { tone, k(크기 배율), lv(0..3), d(밀림 방향 ±1), fy(바닥 y, 몸 중심 기준), ht(머리 y, 몸 중심 기준), P(n)(파티클 수 상한 적용), seed, boss }
//   좌표는 몸 중심 (0,0) 기준 상대, y 아래가 +. 요소 { L, a, b, type, … } — L 0 반응·1 코어·2 궤적/확산·3 파편/연기, 'S' 공유 스윕(절대 좌표).
//   요소 type: line ring disc rect shape poly parts bolt flick ghost dart outline die (모양은 render.js).

export const FX_IDS = Object.freeze(['slash', 'pierce', 'blunt', 'burst', 'fire', 'shock', 'spore', 'spike', 'sonic', 'echo', 'mirror', 'star', 'jackpot', 'hex', 'shadow', 'chaos']);
export const LV_K = Object.freeze([0.75, 1, 1.25, 1.5]);
export const LV_EXT = Object.freeze([-4, 0, 4, 8]);
export const LV_PART = Object.freeze([0.5, 1, 1.5, 2]);
export const LV_CAP = Object.freeze([3, 6, 12, 18]);
export const LV_SFX = Object.freeze({ st: [3, 0, -2, -4], vol: [0.7, 0.85, 1, 1] });
/** 기본 화면 흔들림(px, 틱) — T2 큼·T3 치명. 원형이 덮어쓴다. */
export const SHAKE = Object.freeze([null, null, [2, 6], [3, 8]]);

const E = (L, a, b, type, o = {}) => ({ L, a, b, type, ...o });
const TAU = Math.PI * 2;
const STAR5 = ['..X..', '..X..', 'XXXXX', '..X..', '..X..'];
const BASE = { flash: 'white', fl: 2, push: 3, pt: 4, chroma: 1 };

function ringLine(n, r0, r1) { // 방사 각도 목록
  return Array.from({ length: n }, (_, i) => r0 + ((r1 - r0) * i) / n);
}
function starPts(ro, ri, n = 8, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro; const a = rot + (i * Math.PI) / n; pts.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]); }
  return pts;
}

// ───────── 4.1 slash 베기 ─────────
function slash(o) {
  const { tone, k, d, P, lv } = o;
  const els = [];
  const len = (tone === 'whip' ? 1.3 : tone === 'file' ? 0.6 : 1) * 22 * k;
  const slope = tone === 'file' ? 0 : -14 * k;
  const path = (off = 0) => Array.from({ length: 6 }, (_, i) => {
    const t = (i / 5) * 2 - 1;
    let y = slope * t + 4 * k * (1 - t * t) * (tone === 'file' ? 0 : 1) + off;
    if (tone === 'whip') y += Math.sin(t * Math.PI * 1.4) * 8 * k;
    return [Math.round(len * t * d), Math.round(y)];
  });
  const EDGE = { claw: 'orange_3', venom: 'lime_3', shade: null };
  const edge = tone in EDGE ? EDGE[tone] : 'cyan_4';
  const color = tone === 'shade' ? [[0, 'white'], [2, 'ink_purple']] : 'white';
  const w = lv >= 2 ? 3 : 2;
  const offs = tone === 'claw' ? [[0, 0], [8, 1]] : tone === 'triple' ? [[-8, 0], [0, 2], [8, 4]] : tone === 'file' ? [[-6, 0], [0, 1], [6, 2]] : [[0, 0]];
  for (const [off, a] of offs) els.push(E(1, a, a + (tone === 'triple' ? 4 : tone === 'file' ? 5 : 6), 'line', { pts: path(off), w, color, edge, wipe: [0.34, 1] }));
  const p0 = path(offs[0][0]); const p1 = path(offs[0][0]).slice(-1)[0];
  const ang = Math.atan2(p1[1] - p0[0][1], p1[0] - p0[0][0]);
  els.push(E(2, 2, 12, 'parts', { kind: 'dash', n: 6, line: [p0[0][0], p0[0][1], p1[0], p1[1]], ang: [ang, ang], sp: [1.5, 1.5], fr: 1, colors: ['cyan_3', 'mauve_2'], life: 8 }));
  const dot = tone === 'venom';
  for (const [pt, a2] of [[p0[0], ang + Math.PI], [p1, ang]]) {
    els.push(E(3, 4, 22, 'parts', { kind: dot ? 'dot' : 'spark', n: P(dot ? 3 : 3), ox: pt[0], oy: pt[1], ang: [a2 - 0.7, a2 + 0.7], sp: [1.2, 2.6], colors: dot ? ['lime_2'] : ['white', 'cyan_4'], seed: o.seed }));
  }
  const st = { whip: 2, shade: -3 }[tone] || 0;
  const sfx = tone === 'triple' ? [0, 2, 4].map((at, i) => ({ name: 'sfx_hit_slash', st: st + i, vol: 1, at })) : [{ name: 'sfx_hit_slash', st, vol: 1, at: 0 }];
  return { els, reaction: { ...BASE, flash: 'cyan_4', push: 3, chroma: 1 }, sfx };
}

// ───────── 4.2 pierce 찌르기 ─────────
function pierce(o) {
  const { tone, k, d, P } = o;
  const els = [];
  const beam = tone === 'beam';
  const stop = -4 * d;
  if (beam) {
    els.push(E(1, 0, 6, 'line', { pts: [[-40 * d, 0], [0, 0]], w: 2, color: 'magenta_3', grow: [0, 0.5] }));
    els.push(E(1, 0, 6, 'line', { pts: [[-40 * d, 0], [0, 0]], w: 1, color: 'white', grow: [0, 0.5] }));
    els.push(E(2, 3, 10, 'shape', { rows: STAR5, sc: [[0, 1], [3, 2], [7, 1]], x: 0, y: 0, color: 'white', alpha: [1, 0.3] }));
  } else {
    const len = (tone === 'tack' ? 9 : 15) * k;
    els.push(E(1, 0, 7, 'dart', { x: [[0, -44 * d], [3, stop]], y: 0, len, w: Math.max(2, Math.round(k * 1.3)), color: 'white', tail: 'yellow_3', tailLen: Math.round(9 * k), d, tip: tone === 'venom' ? 'lime_4' : null, feather: tone === 'dart' ? 'lime_3' : null }));
    els.push(E(1, 4, 5, 'rect', { x: stop, y: 0, w: 3, h: 3, color: 'white' }));
    els.push(E(1, 6, 7, 'rect', { x: stop, y: 0, w: 3, h: 3, color: 'white' }));
    els.push(E(2, 3, 11, 'ring', { x: stop, y: 0, r: [3, 12 * k], color: 'yellow_4', w: 2, alpha: [1, 0.3] }));
    els.push(E(2, 3, 9, 'parts', { kind: 'dash', n: 6, ox: stop, oy: 0, angs: ringLine(6, 0.3, TAU + 0.3), sp: [3.4, 3.4], fr: 0.9, life: 6, colors: ['yellow_4', 'white'] }));
  }
  const bx = beam ? 0 : stop;
  const back = d > 0 ? Math.PI : 0;
  els.push(E(3, 4, 18, 'parts', { kind: tone === 'venom' ? 'dot' : 'spark', n: P(4), ox: bx, oy: 0, ang: [back - 0.9, back + 0.9], sp: [0.8, 2], colors: tone === 'venom' ? ['lime_2'] : ['yellow_4', 'white'], seed: o.seed }));
  return { els, reaction: { ...BASE, flash: 'yellow_4', fl: 1, push: 2, pt: 4, chroma: 0 }, sfx: [{ name: beam ? 'sfx_hit_pierce_beam' : 'sfx_hit_pierce', st: 0, vol: 1, at: 0 }], shake: null };
}

// ───────── 4.3 blunt 둔타 ─────────
function blunt(o) {
  const { tone, k, d, P, fy } = o;
  const els = [];
  const dl = tone === 'throw' ? 2 : 0; // 껍질이 먼저 날아온다
  const coreK = (tone === 'hammer' ? 1.3 : tone === 'cannon' ? 1.4 : 1) * k;
  const dip = tone === 'dip';
  const star = (a, kk, color, edge) => {
    if (edge) els.push(E(1, a, a + 4, 'poly', { pts: starPts(11, 5), sc: [[0, 1.2 * kk], [2, kk], [4, 0.8 * kk]], color: edge, y: 0 }));
    els.push(E(1, a, a + 4, 'poly', { pts: starPts(10, 5), sc: [[0, 1.2 * kk], [2, kk], [4, 0.8 * kk]], color, y: 0 }));
    els.push(E(1, a, a + 4, 'rect', { x: 0, y: 0, w: Math.round(6 * kk), h: Math.round(6 * kk), color: 'white', alpha: [1, 0.6] }));
  };
  if (tone === 'drum') {
    for (let i = 0; i < 3; i++) els.push(E(1, i, i + 6, 'ring', { r: [2 + i * 2, (10 + i * 4) * k], color: i === 1 ? 'mauve_2' : 'orange_3', w: 2, alpha: [1, 0.3] }));
  } else if (tone === 'shell') {
    els.push(E(1, 0, 5, 'disc', { circles: [[0, 0, Math.round(9 * k)]], sc: [[0, 1.2], [2, 1], [5, 0.6]], color: 'orange_2', edge: 'orange_1' }));
    els.push(E(1, 0, 5, 'rect', { x: -3, y: -3, w: 4, h: 2, color: 'white', alpha: [1, 0.5] }));
  } else if (dip) { star(0, coreK * 0.7, 'orange_3', null); star(3, coreK * 0.7, 'orange_3', null); }
  else if (tone === 'neon') star(0, coreK, 'white', 'magenta_2');
  else if (tone === 'coal') { star(0, coreK, 'orange_4', null); els.push(E(2, 2, 10, 'parts', { kind: 'spark', n: 2, ang: [-2.4, -0.7], sp: [1.5, 2.5], colors: ['orange_4'], grav: 0.03 })); }
  else star(0, coreK, 'orange_3', null);
  if (tone === 'throw') els.push(E(1, 0, 3, 'rect', { x: [[0, -30 * d], [2, 0]], y: 0, w: 8, h: 8, color: 'orange_2', edge: 'orange_1', fixed: true }));
  if (tone === 'cannon') els.push(E(3, 4, 24, 'parts', { kind: 'dust', n: P(6), ang: [-2.5, -0.6], sp: [0.3, 0.9], grav: -0.01, colors: ['mauve_1'], alpha: 0.5, seed: o.seed }));
  els.push(E(2, 1, 8, 'parts', { kind: 'dash', n: 8, angs: ringLine(8, 0.2, TAU + 0.2), sp: [3.6, 3.6], fr: 0.88, life: 7, colors: ['orange_4', 'white'] }));
  els.push(E(2, 2, 13, 'ring', { r: [4, 26 * k], color: 'orange_3', w: 2, alpha: [1, 0.2] }));
  els.push(E(2, 2, 11, 'ring', { r: [2, 17 * k], color: 'white', w: 1, alpha: [0.9, 0] }));
  els.push(E(2, 3, 14, 'parts', { kind: 'dust', n: tone === 'hammer' ? 5 : 3, oy: fy - 2, ang: [0, 0], angs: [0, Math.PI, 0.2, Math.PI - 0.2, 0.1], sp: [0.8, 1.6], grav: -0.004, colors: ['secondary', 'mauve_2'], alpha: 0.6, seed: o.seed }));
  els.push(E(3, 4, 20, 'parts', { kind: 'dot', n: P(5), ang: [0.2, 2.9], sp: [1, 2.4], grav: 0.05, jit: [6, 4], colors: ['orange_3', 'mauve_2', 'white'], seed: o.seed }));
  if (dl) for (const e of els) if (!e.fixed) { e.a += dl; e.b += dl; }
  const drum = tone === 'drum';
  return {
    els,
    reaction: { ...BASE, flash: 'orange_3', push: 4, pt: 5, press: 2, pr: 2, chroma: 1, jump: tone === 'quake' ? 3 : 0 },
    sfx: [{ name: drum ? 'sfx_hit_blunt_drum' : 'sfx_hit_blunt', st: 0, vol: 1, at: dl }],
    hitStop: 1,
    sweep: tone === 'quake' ? (g) => [E('S', 0, 12, 'rect', { x: [g.x0 - 40, g.x1 + 40], y: g.fy, w: 28, h: 2, color: 'orange_3', alpha: [1, 0.4] }), E('S', 0, 12, 'rect', { x: [g.x0 - 40, g.x1 + 40], y: g.fy - 2, w: 14, h: 1, color: 'mauve_2', alpha: [1, 0.4] })] : null,
  };
}

// ───────── 4.4 burst 폭발 ─────────
function burst(o) {
  const { tone, k, P, d } = o;
  const els = [];
  const delay = tone === 'fuse' ? 6 : tone === 'implode' ? 7 : 0;
  const ringC = { overload: 'cyan_3', cracker: 'yellow_3' }[tone] || 'orange_4';
  const tongueC = { spore: 'lime_3', overload: 'white', pepper: 'orange_3', cracker: 'white' }[tone] || 'yellow_3';
  const smokeC = { spore: 'lime_2', pepper: 'orange_1' }[tone] || 'secondary';
  const coreK = (tone === 'cracker' ? 0.8 : 1) * k;
  const cc = tone === 'overload' ? [[0, 'white'], [2, 'cyan_4'], [4, 'cyan_3']] : tone === 'pepper' ? [[0, 'white'], [2, 'orange_4'], [4, 'orange_3']] : tone === 'spore' ? [[0, 'white'], [2, 'lime_4'], [4, 'lime_3']] : [[0, 'white'], [2, 'yellow_4'], [4, 'orange_3']];
  els.push(E(1, delay, delay + 6, 'disc', { circles: [[0, 0, 1]], sc: [[0, 4 * coreK], [1, 4.5 * coreK], [3, 6.5 * coreK], [5, 6 * coreK]], color: cc }));
  els.push(E(1, delay, delay + 3, 'disc', { circles: [[0, 0, 1]], sc: [[0, 6 * coreK], [2, 8 * coreK]], color: 'white', alpha: [0.7, 0] }));
  if (tone !== 'implode') els.push(E(2, delay + 2, delay + 10, 'disc', { circles: [[0, 0, 1]], sc: [[0, 6 * k], [3, 15 * k], [8, 11 * k]], color: tone === 'spore' ? 'lime_3' : tone === 'overload' ? 'cyan_3' : 'orange_3', alpha: [0.75, 0] }));
  if (tone === 'implode') {
    for (let i = 0; i < 2; i++) els.push(E(1, i * 2, 7 + i, 'ring', { r: [(32 - i * 6) * k, 3], color: i ? 'cyan_4' : 'white', alpha: [0.4, 1] }));
  } else els.push(E(2, delay + 2, delay + 14, 'ring', { r: [3, Math.min(38, 36 * k)], color: ringC, w: 2, alpha: [1, 0] }));
  if (tone === 'fuse') {
    els.push(E(1, 0, 6, 'rect', { x: [[0, -12], [6, 0]], y: [[0, 16], [6, 6]], w: 2, h: 2, color: 'orange_4' }));
    els.push(E(2, 0, 6, 'parts', { kind: 'spark', n: 3, ox: -6, oy: 12, ang: [-2.6, -0.5], sp: [0.5, 1.2], colors: ['yellow_4', 'orange_3'], blink: true }));
  }
  if (tone === 'fireworks') els.push(E(2, delay + 2, delay + 10, 'parts', { kind: 'star', n: 8, angs: ringLine(8, 0, TAU), sp: [2, 2], fr: 1, life: 8, colors: ['yellow_4', 'cyan_4', 'magenta_4'] }));
  else if (tone !== 'glitter') els.push(E(2, delay + 2, delay + 8, 'parts', { kind: 'dash', n: 8, angs: ringLine(8, 0, TAU), sp: [2, 2], fr: 1, life: 6, colors: [tongueC] }));
  if (tone === 'glitter') els.push(E(3, delay + 3, delay + 18, 'parts', { kind: 'star', n: P(10), ang: [0.6, 2.5], sp: [0.5, 1.6], grav: 0.05, jit: [14, 6], colors: ['yellow_4', 'magenta_4', 'cyan_4', 'white'], seed: o.seed }));
  els.push(E(3, delay + 4, delay + 26, 'parts', { kind: 'spark', n: P(7), ang: [0, TAU], sp: [1.2, 3], colors: tone === 'spore' ? ['lime_3', 'lime_4'] : tone === 'pepper' ? ['orange_4', 'orange_3'] : ['yellow_4', 'orange_4', 'white'], seed: o.seed }));
  els.push(E(3, delay + 4, delay + 26, 'parts', { kind: 'dust', n: Math.max(2, Math.min(4, P(4))), ang: [-2.4, -0.7], sp: [0.2, 0.7], fr: 0.96, grav: -0.008, colors: [smokeC], alpha: 0.5, jit: [8, 4], seed: o.seed + 3 }));
  const sfxName = tone === 'implode' ? 'sfx_hit_burst_implode' : 'sfx_hit_burst';
  return {
    els,
    reaction: { ...BASE, flash: 'yellow_4', push: 3, pt: 4, lift: 2, chroma: 1 },
    sfx: [{ name: sfxName, st: 0, vol: 1, at: tone === 'implode' ? 0 : delay }],
    vignette: 'orange_1',
    sweep: (g) => [E('S', delay, delay + 10, 'ring', { x: g.xm, y: g.cy, r: [2, Math.max(20, (g.x1 - g.x0) / 2 + 40)], color: 'orange_3', alpha: [1, 0.2] })],
  };
}

// ───────── 4.5 fire 불꽃 ─────────
function fire(o) {
  const { tone, k, d, P, fy } = o;
  const els = [];
  const cool = tone === 'ash';
  const hot = cool ? 'mauve_2' : 'orange_3';
  const inner = cool ? 'mauve_1' : 'yellow_4';
  const sizes = tone === 'ember' ? [[0, 12, 4], [-7, 8, 3], [7, 8, 3]] : [[0, 15, 5], [-9, 10, 4], [9, 10, 4]];
  if (tone === 'sun') {
    els.push(E(1, 0, 6, 'disc', { circles: [[0, 0, 1]], sc: [[0, 6 * k], [3, 8 * k], [6, 5 * k]], color: 'yellow_4', edge: 'orange_3' }));
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; els.push(E(1, 0, 6, 'line', { pts: [[Math.round(Math.cos(a) * 10 * k), Math.round(Math.sin(a) * 10 * k)], [Math.round(Math.cos(a) * 15 * k), Math.round(Math.sin(a) * 15 * k)]], w: 2, color: 'yellow_3' })); }
  } else if (tone === 'kiln') {
    els.push(E(1, 0, 7, 'rect', { x: 0, y: 4, w: 14, h: 12, color: 'orange_1' }));
    els.push(E(1, 0, 7, 'rect', { x: 0, y: 5, w: 10, h: 8, color: 'yellow_4' }));
    els.push(E(1, 1, 7, 'flame', { x: 0, y: 2, h: 10 * k, w: 5, colors: [inner, hot], sway: 1 }));
  } else if (tone === 'streak') {
    for (const [dy, h] of [[-3, 14], [1, 18], [5, 12]]) els.push(E(1, 0, 7, 'flame', { x: -h * 0.4 * d, y: dy, h: h * k, w: 3, colors: [inner, hot], ori: d, sway: 1 }));
  } else {
    sizes.forEach(([x, h, w], i) => els.push(E(1, i ? 1 : 0, 7, 'flame', { x, y: 6, h: h * k, w: w * (tone === 'tongs' ? 0.8 : 1), colors: [inner, hot], sway: 1 })));
  }
  if (tone === 'bed') els.push(E(1, 0, 8, 'rect', { x: 0, y: fy - 2, w: 24, h: 3, color: 'orange_3', blinkEvery: 2 }));
  if (tone === 'tongs') for (const s of [-1, 1]) els.push(E(1, 0, 4, 'line', { pts: [[s * 14, -8], [s * 3, 2]], w: 2, color: 'white', grow: [0, 0.5] }));
  els.push(E(2, 0, 9, 'disc', { circles: [[0, 0, 1]], sc: [[0, 8 * k], [4, 15 * k], [9, 10 * k]], color: 'orange_2', alpha: [0.55, 0] }));
  els.push(E(2, 2, 14, 'flame', { x: 0, y: [[0, 2], [12, -14]], h: 10 * k, w: 4, colors: ['orange_4', 'orange_3'], rise: true, alpha: [0.7, 0], hotTo: 'orange_1' }));
  els.push(E(2, 2, 4, 'rect', { x: 0, y: 18, w: 40, h: 10, color: 'orange_2', alpha: 0.3 }));
  els.push(E(3, 6, 26, 'parts', { kind: 'dot', n: P(tone === 'ember' ? 6 : 5), ang: [-2.4, -0.75], sp: [0.8, 1.8], grav: -0.03, jit: [8, 4], blink: true, colors: cool ? ['mauve_2'] : ['orange_4', 'yellow_4'], seed: o.seed }));
  const st = { sun: 2, ash: 4 }[tone] || 0;
  return { els, reaction: { ...BASE, flash: 'orange_4', push: 2, pt: 4, chroma: 0, tint: { color: 'orange_2', alpha: 0.25, from: 8, to: 14 } }, sfx: [{ name: 'sfx_hit_fire', st, vol: 1, at: 0 }] };
}

// ───────── 4.6 shock 전기 ─────────
function shock(o) {
  const { tone, k, P, ht } = o;
  const els = [];
  const top = ht + 8;
  const vis = [0, 1, 3, 5];
  const bolt = (x0, x1, segs, amp, seed, w = 2) => els.push(E(1, 0, 6, 'bolt', { x0, y0: top, x1, y1: 0, segs, amp, vis, seeds: seed, w: 3, color: 'white', edge: 'cyan_4' }));
  if (tone === 'pulse') {
    for (let i = 0; i < 2; i++) { els.push(E(1, i * 3, i * 3 + 4, 'ring', { r: [4, 18 * k], color: 'cyan_4', w: 2, alpha: [1, 0.3] })); }
  } else if (tone === 'static') els.push(E(1, 0, 6, 'flick', { n: 10, radius: 22 * k, seed: o.seed + 3, colors: ['cyan_4', 'white'], tip: 'yellow_4', hold: 2 }));
  else if (tone === 'chain') { bolt(-6, -3, 5, 6 * k, o.seed); bolt(6, 3, 5, 6 * k, o.seed + 9); } else if (tone === 'hands') { bolt(-14, -4, 4, 5 * k, o.seed); bolt(14, 4, 4, 5 * k, o.seed + 5); } else if (tone === 'zigzag') bolt(0, 0, 8, 5 * k, o.seed); else if (tone === 'eel') bolt(0, 0, 6, 10 * k, o.seed); else bolt(0, 0, 5, 7 * k, o.seed);
  if (tone !== 'pulse' && tone !== 'static') for (const sx of [-1, 1]) els.push(E(2, 0, 6, 'bolt', { x0: 0, y0: top + 14, x1: sx * 20 * k, y1: 8, segs: 3, amp: 4 * k, vis: [1, 3, 5], seeds: o.seed + 21 * sx, w: 2, color: 'cyan_4', edge: null }));
  els.push(E(2, 2, 12, 'flick', { n: tone === 'static' ? 4 : 6, radius: 34 * k, seed: o.seed, colors: ['cyan_3'], tip: 'yellow_4' }));
  els.push(E(3, 4, 18, 'parts', { kind: 'spark', n: P(5), ang: [0, TAU], sp: [2.2, 4.5], life: 9, colors: ['cyan_4', 'white'], seed: o.seed }));
  const st = { static: 4, thunder: -3, eel: 2 }[tone] || 0;
  return {
    els,
    reaction: { ...BASE, flash: 'cyan_4', push: 0, wobble: { amp: 1, ticks: 8, axis: 'xalt' }, chroma: 2 },
    sfx: [{ name: 'sfx_hit_shock', st, vol: 1, at: 0 }],
    shake: [null, null, [2, 4], [3, 6]],
    sweep: tone === 'thunder' || tone === 'eel' ? (g) => [E('S', 0, 6, 'bolt', { x0: g.x0 - 30, y0: g.cy, x1: g.x1 + 30, y1: g.cy, segs: 9, amp: 6, vis: [0, 1, 2, 3, 4, 5], seeds: o.seed + 40, w: 2, color: 'white', edge: 'cyan_4', frame: 2 })] : null,
  };
}

// ───────── 4.7 spore 포자·점액 ─────────
function spore(o) {
  const { tone, k, d, P, fy } = o;
  const els = [];
  const kk = (tone === 'puff' ? 0.7 : 1) * k;
  const cl = [[0, 0, 7], [-6, 3, 5], [6, 2, 5]];
  const col = tone === 'jelly' ? [[0, 'cyan_2'], [3, 'lime_3']] : [[0, 'lime_3'], [3, 'lime_2']];
  const sc = tone === 'jelly' ? [[0, 0.6 * kk], [2, kk], [3, 0.9 * kk], [5, kk], [6, kk]] : [[0, 0.6 * kk], [2, kk], [6, kk]];
  if (tone === 'slime') {
    for (let i = 0; i < 3; i++) els.push(E(1, i, i + 4, 'disc', { circles: [[0, 0, 3]], sc: 1, x: [[0, -30 * d], [3, (i - 1) * 6]], y: (i - 1) * 6, color: 'lime_3', edge: 'lime_2' }));
  } else els.push(E(1, 0, 7, 'disc', { circles: cl, sc, color: col, edge: tone === 'jelly' ? 'cyan_3' : null }));
  els.push(E(2, 3, 16, 'disc', { circles: cl, sc: [[0, kk], [13, kk * 1.4]], sy: 0.8, color: 'lime_2', alpha: [0.8, 0] }));
  const stainC = tone === 'mold' ? ['lime_1', 'ink_purple'] : ['lime_1'];
  if (tone === 'mold') for (let i = 0; i < 6; i++) els.push(E(2, 4, 14, 'rect', { x: -10 + (i % 3) * 4 * 2, y: fy - 8 + Math.floor(i / 3) * 4, w: 4, h: 4, color: stainC[i % 2] }));
  else for (const sx of [-10, 9]) els.push(E(2, 4, 14, 'disc', { circles: [[sx, fy - 8, 4]], sc: 1, sy: 0.45, color: 'lime_1' }));
  els.push(E(3, 4, 28, 'parts', { kind: 'dust', n: P(7), ang: [-2.5, -0.65], sp: [0.2, 0.6], fr: 0.96, grav: -0.01, wob: 1, jit: [10, 4], colors: ['lime_2'], alpha: 0.7, seed: o.seed }));
  return {
    els,
    reaction: { ...BASE, flash: 'lime_3', fl: 1, push: 0, press: 1, pr: 4, chroma: 0 },
    sfx: [{ name: 'sfx_hit_spore', st: tone === 'puff' ? 3 : 0, vol: 1, at: 0 }],
    shake: null,
    sweep: tone === 'cloud' ? (g) => [E('S', 0, 8, 'rect', { x: [g.x0 - 20, g.x1 + 20], y: g.cy, w: 36, h: 16, color: 'lime_3', alpha: [0.6, 0.2] }), E('S', 0, 8, 'disc', { circles: [[g.x0 - 10, g.cy, 9]], sc: 1, color: 'lime_2', alpha: 0.5 })] : null,
  };
}

// ───────── 4.8 spike 가시 ─────────
function spike(o) {
  const { tone, d, P, fy } = o;
  const k = tone === 'reflect' ? 0.75 : o.k;
  const els = [];
  const n = tone === 'quill' ? 8 : tone === 'reflect' ? 2 : 6;
  if (tone === 'rebound') {
    els.push(E(1, 0, 8, 'ring', { x: [[0, -20 * d], [4, 0], [8, -20 * d]], y: 0, r: [10 * k, 10 * k], sy: 1.8, color: 'cyan_4', w: 2, arc: d, alpha: [1, 0.4] }));
  } else if (tone === 'scatter') {
    for (let i = 0; i < 6; i++) els.push(E(1, i % 3, i % 3 + (i < 3 ? 9 : 5), 'spike', { x: (-10 + i * 7) * d, y: fy - 6, ang: -Math.PI / 2 + (i - 2.5) * 0.18, r: [[0, 0], [2, 3]], len: 9 * k, w: 3, color: 'white', edge: 'mauve_2' }));
  } else {
    const base = tone === 'reflect' ? (d > 0 ? 0 : Math.PI) : 0;
    for (let i = 0; i < n; i++) {
      const a = tone === 'reflect' ? base + (i ? 0.35 : -0.35) : (i * TAU) / n + 0.3;
      els.push(E(1, 0, 5, 'spike', { ang: a, r: [[0, 0], [2, 14 * k], [3, 14 * k]], len: (tone === 'quill' ? 11 : 9) * k, w: tone === 'quill' ? 2 : 3, color: 'white', edge: 'mauve_2' }));
      els.push(E(2, 3, 5, 'line', { pts: [[Math.round(Math.cos(a) * 23 * k), Math.round(Math.sin(a) * 23 * k)], [Math.round(Math.cos(a) * 27 * k), Math.round(Math.sin(a) * 27 * k)]], w: 1, color: 'yellow_3' }));
    }
  }
  els.push(E(2, 2, 10, 'ring', { r: [6, 20 * k], color: 'mauve_2', alpha: [0.8, 0] }));
  els.push(E(3, 4, 16, 'parts', { kind: 'spark', n: P(4), ang: [0, TAU], sp: [1.2, 2.5], colors: ['yellow_3', 'white'], seed: o.seed }));
  return { els, reaction: { ...BASE, flash: 'mauve_2', fl: 1, push: tone === 'reflect' ? 0 : 2, pt: 4, chroma: 0 }, sfx: [{ name: 'sfx_hit_spike', st: tone === 'reflect' ? -2 : 0, vol: tone === 'reflect' ? 0.8 : 1, at: 0 }], shake: tone === 'reflect' ? null : undefined };
}

// ───────── 4.9 sonic 소리 파동 ─────────
function sonic(o) {
  const { tone, k, d, P } = o;
  const els = [];
  const ringC = { bell: 'yellow_3', howl: 'magenta_3', debt: 'ink_purple' }[tone] || 'cyan_3';
  const nr = { resonate: 4, fork: 2, clap: 1 }[tone] || 3;
  const gap = tone === 'resonate' ? 1 : 2;
  const long = tone === 'resonate' ? 4 : tone === 'debt' ? 4 : tone === 'fork' ? 6 : 0;
  const R = 22 * k;
  const centers = tone === 'chorus' ? [-8, 0, 8] : tone === 'stereo' ? [-14, 14, -14] : [0, 0, 0, 0];
  if (tone === 'clap') {
    for (const s of [-1, 1]) els.push(E(1, 0, 4, 'rect', { x: [[0, s * 26], [3, s * 5]], y: 0, w: 3, h: 16 * k, color: 'cyan_4', alpha: [1, 0.6] }));
  }
  for (let i = 0; i < nr; i++) {
    const a = (tone === 'clap' ? 3 : 0) + i * gap;
    const w = tone === 'fork' ? 1 : 1;
    els.push(E(1, a, a + 10 + long, 'ring', { x: centers[i] * 1, y: 0, r: [2, R], sy: tone === 'howl' ? 1.4 : 1, color: ringC, w, alpha: [1, 0.2], ...(tone === 'debt' ? { edge: 'violet_2' } : {}) }));
    els.push(E(2, a + 2, a + 12 + long, 'orbit', { x: centers[i] * 1, y: 0, r: [2, R], ang0: i * 2.1, w: 1.3, color: 'white', size: 2, sy: tone === 'howl' ? 1.4 : 1, ring: i }));
  }
  if (tone === 'stereo') for (const cx of [-14, 14]) els.push(E(1, 2, 12, 'ring', { x: cx, y: 0, r: [2, R * 0.8], color: ringC, alpha: [1, 0.2] }));
  els.push(E(3, 6, 20, 'parts', { kind: 'star', n: Math.min(4, Math.max(2, P(3))), ang: [-2.4, -0.7], sp: [0.5, 1.2], grav: -0.01, blink: true, colors: ['cyan_4'], seed: o.seed }));
  const name = tone === 'clap' ? 'sfx_hit_sonic_clap' : tone === 'bell' ? 'sfx_hit_sonic_bell' : 'sfx_hit_sonic';
  const st = { howl: 5, debt: -6 }[tone] || 0;
  return { els, reaction: { ...BASE, flash: 'cyan_3', fl: 1, push: 0, wobble: { amp: 2, ticks: 6, axis: 'xalt' }, chroma: 1 }, sfx: [{ name, st, vol: 1, at: 0 }] };
}

// ───────── 4.10 echo 메아리 겹침 ─────────
function echo(o) {
  const { tone, k, d, P } = o;
  const els = [];
  const sgn = tone === 'relay' ? d : -d;
  const up = tone === 'puppet';
  els.push(E(1, 0, 3, 'rect', { x: 0, y: 0, w: Math.round(10 * k), h: Math.round(10 * k), color: 'white' }));
  const offs = tone === 'twin' ? [[6, 0.6]] : tone === 'crowd' ? [[6, 0.5], [12, 0.4], [18, 0.3], [24, 0.2]] : [[6, 0.6], [12, 0.35]];
  offs.forEach(([px, al], i) => {
    const x = up ? 0 : sgn * px; const y = up ? -px : 0;
    els.push(E(1, 2 + i * 2, 6 + i * 2, 'rect', { x, y, w: Math.round(10 * k), h: Math.round(10 * k), color: i % 2 ? 'cyan_3' : 'magenta_3', alpha: al }));
    els.push(E(2, 2 + i * 2, tone === 'infinity' ? 16 : 14, 'ghost', { dx: x, dy: y, alpha: [al * 0.9, 0], tint: null, alt: tone === 'infinity' ? 2 : 0 }));
    els.push(E(3, 6, 18, 'parts', { kind: 'dot', n: Math.max(1, P(3)), ox: x, oy: y, ang: [0, TAU], sp: [0.6, 1.6], colors: ['white', 'magenta_3', 'cyan_3'], seed: o.seed + i }));
  });
  els.push(E(3, 6, 18, 'parts', { kind: 'dot', n: Math.max(1, P(3)), ang: [0, TAU], sp: [0.6, 1.6], colors: ['white', 'cyan_3'], seed: o.seed + 7 }));
  const sfx = tone === 'infinity' ? [0, 3, 6, 9].map((at) => ({ name: 'sfx_hit_echo', st: -2, vol: 0.8, at })) : [{ name: 'sfx_hit_echo', st: 0, vol: 1, at: 0 }];
  return {
    els,
    reaction: { ...BASE, flash: 'white', fl: 1, flashes: [[0, 'white'], [2, 'magenta_3'], [4, 'cyan_3']], push: 2, pt: 4, chroma: 2 },
    sfx,
    sweep: tone === 'crowd' ? (g) => g.mids.map((mx) => E('S', 1, 8, 'rect', { x: mx, y: g.cy, w: 10, h: 10, color: 'magenta_3', alpha: 0.25 })) : null,
  };
}

// ───────── 4.11 mirror 거울 반사 ─────────
function mirror(o) {
  const { tone, k, P } = o;
  const els = [];
  const n = tone === 'glance' ? 2 : tone === 'glass' ? 8 : tone === 'flip' ? 0 : 5;
  const big = tone === 'glass' ? 1.3 : 1;
  for (let i = 0; i < n; i++) {
    const ang = (i * TAU) / n + 0.5;
    const dist = (tone === 'glass' ? 8 : 11) * k;
    const cx = Math.cos(ang) * dist; const cy = Math.sin(ang) * dist;
    const sz = (i === 0 ? 3 : 2.5) * big * k;
    const pts = [[0, -Math.round(sz * 2)], [Math.round(sz), 0], [0, Math.round(sz * 2)], [-Math.round(sz), 0]];
    const grid = tone === 'glitch';
    els.push(E(1, 0, 7, 'poly', { pts, edge: i === 0 ? 'magenta_4' : 'cyan_4', color: 'white', x: [[0, 0], [2, 0], [6, grid ? Math.round(cx / 4) * 4 : cx]], y: tone === 'glass' ? [[0, 0], [2, 0], [6, cy + 6]] : [[0, 0], [2, 0], [6, grid ? Math.round(cy / 4) * 4 : cy]], rot: grid ? 0 : [[0, 0], [2, 45], [4, 90], [6, 135]] }));
    els.push(E(2, 3, 5, 'line', { pts: [[0, 0], [Math.round(cx), Math.round(cy)]], w: 1, color: 'white' }));
  }
  if (tone === 'glance') {
    els.push(E(1, 1, 5, 'shape', { rows: ['..XXXXXX..', '.XXXXXXXX.', '..XXXXXX..'], sc: 1, x: 0, y: 0, color: 'white' }));
    els.push(E(1, 1, 5, 'rect', { x: 0, y: 0, w: 2, h: 2, color: 'cyan_4' }));
  }
  if (tone === 'flip') {
    for (let i = 0; i < 2; i++) els.push(E(1, i * 3, i * 3 + 3, 'ghost', { dx: 0, dy: 0, alpha: 0.35, flipH: true, tint: null }));
    els.push(E(2, 1, 10, 'rect', { x: 0, y: 0, w: 1, h: Math.round(44 * k), color: 'white', alpha: [1, 0.3] }));
  }
  else els.push(E(2, 0, 3, 'ghost', { dx: 0, dy: 0, alpha: 0.3, flipH: true, tint: null }));
  if (tone === 'glitch') { els.push(E(2, 0, 2, 'ghost', { dx: 2, dy: 0, alpha: 0.5, tint: null, band: [0, 0.5] })); els.push(E(2, 0, 2, 'ghost', { dx: -2, dy: 0, alpha: 0.5, tint: null, band: [0.5, 1] })); }
  els.push(E(3, 6, 22, 'parts', { kind: 'spark', n: P(4), ang: [0, TAU], sp: [1, 2.2], colors: ['white'], seed: o.seed }));
  return { els, reaction: { ...BASE, flash: 'white', fl: 1, push: 0, flipTicks: 2, chroma: 1 }, sfx: [{ name: tone === 'glass' ? 'sfx_hit_mirror_glass' : 'sfx_hit_mirror', st: tone === 'glass' ? -2 : 0, vol: 1, at: 0 }] };
}

// ───────── 4.12 star 별 파편 ─────────
function star(o) {
  const { tone, k, d, P, ht } = o;
  const els = [];
  const cross = (x, a, kk, dl = 0) => {
    els.push(E(1, a + dl, a + dl + 6, 'shape', { rows: STAR5, sc: [[0, 2.8 * kk], [2, 2 * kk], [4, 2.4 * kk], [6, 0.8 * kk]], x, y: 0, color: 'white' }));
    els.push(E(1, a + dl, a + dl + 5, 'rect', { x, y: 0, w: 2, h: 2, color: 'yellow_4' }));
  };
  if (tone === 'string') [-10, 0, 10].forEach((x, i) => cross(x, 0, k * 0.7, i));
  else if (tone === 'vanish') els.push(E(1, 0, 6, 'shape', { rows: STAR5, sc: [[0, 2.4 * k], [6, 0]], x: 0, y: 0, color: 'white' }));
  else cross(0, tone === 'omen' ? 1 : 0, tone === 'nova' ? k * 1.5 : k);
  if (tone === 'omen') els.push(E(1, 0, 2, 'poly', { pts: [[-3, 0], [0, -2], [3, 0], [0, 2]], x: [[0, -12 * d], [1, 12 * d]], y: ht + 6, color: 'ink_purple', edge: 'violet_3' }));
  if (tone === 'nova') els.push(E(1, 0, 6, 'parts', { kind: 'dash', n: 8, angs: ringLine(8, 0, TAU), sp: [3.2, 3.2], fr: 1, life: 6, ox: 0, oy: 0, colors: ['yellow_3', 'yellow_4'] }));
  const tail = tone === 'streak' ? 1.5 : 1;
  els.push(E(2, 0, 10, 'line', { pts: [[Math.round(-28 * d * tail), ht + 2], [0, 0]], w: 1, color: 'yellow_3', grow: [0, 0.2], wipe: [0.3, 1] }));
  els.push(E(3, 4, 24, 'parts', tone === 'vanish'
    ? { kind: 'star', n: P(5), inward: 22, ang: [0, TAU], sp: [1, 1.4], fr: 1, life: 6, colors: ['yellow_4', 'white'], seed: o.seed }
    : { kind: 'star', n: P(5), ang: [0, TAU], sp: [0.7, 1.8], blink: true, colors: ['yellow_4', 'cyan_4', 'white'], seed: o.seed }));
  return {
    els,
    reaction: { ...BASE, flash: 'yellow_4', push: 2, pt: 4, drop: 1, chroma: 0 },
    sfx: [{ name: 'sfx_hit_star', st: tone === 'streak' ? 1 : 0, vol: 1, at: 0 }],
    sweep: tone === 'comet' || tone === 'nova' ? (g) => [E('S', 0, 8, 'line', { pts: [[g.x0 - 30, g.cy - 50], [g.x1 + 30, g.cy + 10]], w: 2, color: 'yellow_3', grow: [0, 0.6], wipe: [0.5, 1] })] : null,
  };
}

// ───────── 4.13 jackpot 잭팟 금빛 ─────────
export function coinCore(o, wide = 1, x = 0, tone = 'gold') {
  const { k } = o;
  const w = tone === 'edge' ? [[0, 0.17], [6, 0.17]] : [[0, 0.17], [1.5, 1], [3, 0.17], [4.5, 1], [6, 0.17]];
  const col = tone === 'wild' ? [[0, 'yellow_3'], [2, 'cyan_4'], [4, 'yellow_3']] : 'yellow_3';
  const yy = [[0, 0], [1, -5], [2, -6], [4, -3], [6, 0]];
  return [
    E(1, 0, 7, 'disc', { circles: [[x, 0, 1]], sc: w.map(([t, v]) => [t, 6 * k * v * wide]), sy: 1, scy: 6 * k * wide, color: tone === 'wild' ? col : 'yellow_2', y: yy, big: 1 }),
    E(1, 0, 7, 'disc', { circles: [[x, 0, 1]], sc: w.map(([t, v]) => [t, 5 * k * v * wide]), scy: 5 * k * wide, color: col, y: yy }),
    E(1, 0, 7, 'rect', { x, y: yy.map(([t, v]) => [t, v - 3 * k]), w: w.map(([t, v]) => [t, Math.max(0, Math.round(3 * v * k))]), h: 1, color: 'white' }),
  ];
}
function jackpot(o) {
  const { tone, k, P, ht } = o;
  const els = [];
  if (tone === 'double') els.push(...coinCore(o, 1.3, -8), ...coinCore(o, 1.3, 8)); else els.push(...coinCore(o, tone === 'house' ? 1.7 : 1.3, 0, tone));
  els.push(E(2, 2, 14, 'ring', { r: [2, 22 * k], color: 'yellow_3', alpha: [1, 0] }));
  [[-22, -20], [-12, -30], [12, -30], [22, -20]].forEach(([x, y], i) => els.push(E(2, 2 + (i % 2) * 2, 8 + (i % 2) * 2, 'rect', { x, y: Math.max(y, ht + 8), w: 2, h: 2, color: 'white' })));
  els.push(E(3, 4, 26, 'parts', { kind: 'star', n: P(7), ang: [-2.5, -0.6], sp: [1.2, 2.2], grav: 0.03, colors: ['yellow_4', 'yellow_3', 'white'], seed: o.seed }));
  return {
    els,
    reaction: { ...BASE, flash: 'yellow_4', push: 2, pt: 4, chroma: 1, tint: { color: 'yellow_2', alpha: 0.2, from: 8, to: 14 } },
    sfx: [{ name: 'sfx_hit_jackpot', st: tone === 'house' ? -2 : 0, vol: 1, at: 0 }],
    pulse: 'gauge',
    sweep: tone === 'house' || tone === 'double' ? (g) => [E('S', 0, 8, 'rect', { x: [g.x0 - 40, g.x1 + 40], y: g.fy - 2, w: 24, h: 2, color: 'yellow_3', alpha: [1, 0.4] })] : null,
  };
}

// ───────── 4.14 hex 저주 먹 ─────────
function hex(o) {
  const { tone, k, P } = o;
  const els = [];
  const blob = [[0, 0, 7], [-7, 1, 4], [8, 0, 4], [2, 4, 4]];
  const kk = (tone === 'mortar' ? 1.2 : tone === 'tab' ? 0.7 : 1) * k;
  const dl = tone === 'mortar' ? 2 : 0;
  if (tone === 'mortar') els.push(E(1, 0, 3, 'poly', { pts: starPts(7, 3), sc: [[0, 1.1], [3, 0.6]], color: 'orange_3', y: 0 }));
  els.push(E(1, dl, dl + 3, 'disc', { circles: [[0, 0, 5]], sc: 1, y: [[0, -26], [2, -2]], color: 'ink_purple', edge: 'violet_4' }));
  if (tone === 'cat') {
    for (const sx of [-6, 6]) els.push(E(1, 2, 3, 'rect', { x: sx, y: -4, w: 3, h: 2, color: 'yellow_4' }));
    els.push(E(1, dl + 3, dl + 7, 'disc', { circles: blob.slice(0, 2), sc: kk * 0.7, color: 'ink_purple', edge: 'violet_4' }));
  } else if (tone === 'ledger') {
    for (let i = 0; i < 4; i++) els.push(E(1, dl + 3, dl + 8, 'rect', { x: 0, y: -6 + i * 4, w: Math.round((18 - i * 2) * kk), h: 1, color: 'ink_purple', edge: 'violet_4' }));
  } else els.push(E(1, dl + 3, dl + 8, 'disc', { circles: blob, sc: kk, sy: 0.75, color: 'ink_purple', edge: 'violet_4' }));
  if (tone === 'doll') els.push(E(1, 3, 9, 'rect', { x: 2, y: -2, w: 1, h: 7, color: 'white' }));
  if (tone === 'crown') [-6, 0, 6].forEach((x, i) => els.push(E(1, 4, 9, 'poly', { pts: [[-2, 3], [0, -i === 1 ? 5 : 3], [2, 3]], x, y: -9, color: 'yellow_2' })));
  if (tone === 'candle') { els.push(E(1, 3, 9, 'rect', { x: -1, y: -12, w: 2, h: 8, color: 'white' })); els.push(E(1, 3, 5, 'rect', { x: -1, y: -15, w: 2, h: 2, color: 'magenta_3' })); }
  if (tone === 'whetstone') for (const s of [-1, 1]) els.push(E(1, 0, 5, 'line', { pts: [[s * 12, -8], [-s * 12, 8]], w: 1, color: 'white', grow: [0, 0.6] }));
  els.push(E(2, dl + 3, dl + 16, 'disc', { circles: blob, sc: kk, sy: 0.75, color: 'ink_purple', alpha: [0.9, 0.3], dy: [0, 6] }));
  els.push(E(2, dl + 3, dl + 7, 'ring', { x: 0, y: 4, r: [20 * k, 24 * k], sy: 1.25, color: 'violet_4', w: 2, alpha: [1, 0.3] }));
  els.push(E(3, dl + 6, dl + 24, 'parts', { kind: 'dot', n: P(tone === 'tab' ? 8 : 5), ang: [0.3, 2.8], sp: [0.5, 1.5], grav: 0.05, jit: [8, 3], colors: ['ink_purple', 'magenta_2'], seed: o.seed }));
  return { els, reaction: { ...BASE, flash: 'violet_4', push: 0, press: 2, pr: 4, chroma: 1, tint: { color: 'ink_purple', alpha: 0.3, from: 8, to: 14 } }, sfx: [{ name: 'sfx_hit_hex', st: { crown: -2, mortar: -4 }[tone] || 0, vol: 1, at: 0 }], shake: null };
}

// ───────── 4.15 shadow 그림자 ─────────
function shadow(o) {
  const { tone, k, d, P, fy, ht } = o;
  const els = [];
  const sc = tone === 'umbra' ? 1.2 : 1;
  const alpha = tone === 'umbra' ? 1 : 0.8;
  if (tone === 'eclipse') {
    els.push(E(1, 0, 3, 'disc', { circles: [[0, ht - 4, 4]], sc: 1, color: 'cyan_4' }));
    els.push(E(1, 0, 3, 'disc', { circles: [[0, ht - 4, 4]], sc: 1, x: [[0, 4], [3, -1]], color: 'void' }));
  } else if (tone === 'drum') {
    for (let i = 0; i < 2; i++) els.push(E(1, i * 2, i * 2 + 6, 'ring', { r: [3, (14 + i * 8) * k], color: 'void', w: 2, edge: 'violet_2', alpha: [1, 0.4] }));
  }
  if (tone !== 'drum') {
    const from = tone === 'moth' ? [0, -16] : tone === 'shy' ? [-14 * d, 0] : [-12 * d, 0];
    const dly = tone === 'haggle' ? 2 : 0;
    els.push(E(1, 0, 7, 'ghost', { dx: [[0, from[0]], [6, 0]], dy: [[0, from[1]], [6, 0]], alpha: [[0, alpha], [2, alpha], [7, 0]], tint: 'void', sc, flipAlt: tone === 'moth' ? 2 : 0, clip: tone === 'shy' ? d : 0 }));
    if (tone === 'haggle') els.push(E(1, 2, 9, 'ghost', { dx: [[0, 12 * d], [6, 0]], dy: 0, alpha: [[0, 0.8], [2, 0.8], [7, 0]], tint: 'void', sc }));
    void dly;
  }
  if (tone === 'midnight') els.push(E(1, 0, 2, 'disc', { circles: [[0, ht - 2, 3]], sc: 1, color: 'mauve_2' }));
  els.push(E(2, 2, 14, 'disc', { circles: [[0, fy - 1, 1]], sc: [[0, 22], [6, 35], [14, 22]], scy: [[0, 3], [6, 5], [14, 3]], color: 'void', alpha: 0.5 }));
  els.push(E(2, 5, 10, 'ring', { x: 0, y: 4, r: [22 * k, 27 * k], sy: 1.25, color: 'white', w: 2, alpha: [1, 0.2] }));
  els.push(E(3, 6, 22, 'parts', { kind: 'dust', n: P(4), ang: [1.2, 1.9], sp: [0.3, 0.8], grav: 0.02, jit: [14, 6], colors: ['void', 'ink_purple'], alpha: 0.9, seed: o.seed }));
  return { els, reaction: { ...BASE, flash: 'void', push: 2, pt: 4, chroma: 0, outline: 'white' }, sfx: [{ name: 'sfx_hit_shadow', st: { drum: -5, moth: 2, midnight: -3, shy: 3 }[tone] || 0, vol: tone === 'shy' ? 0.8 : 1, at: 0 }] };
}

// ───────── 4.16 chaos 무작위 혼돈 ─────────
function chaos(o) {
  const { tone, k, P } = o;
  const els = [];
  const cyc = [[0, 'cyan_4'], [2, 'lime_4'], [4, 'yellow_4'], [6, 'magenta_4']];
  const pos = [[0, -8], [2, 6], [4, -4], [6, 0]];
  const die = (dx, dl = 0) => els.push(E(1, dl, dl + 7, 'die', { x: pos.map(([t, v]) => [t, v * 0.5 + dx]), y: [[0, -10], [2, 2], [4, -4], [6, 0]], size: Math.round(11 * k), faces: [[0, 1], [2, 4], [4, 6]], tilt: [[0, 0], [2, 1], [4, 0]], edge: cyc }));
  if (tone === 'pick') return { els: [E(1, 0, 6, 'rect', { x: 0, y: o.ht - 2, w: 4, h: 4, color: [[0, 'white'], [2, 'cyan_4'], [4, 'yellow_4']] })], reaction: null, sfx: [{ name: 'sfx_hit_pick', st: 0, vol: 0.9, at: 0 }], cue: true };
  if (tone === 'dice') { die(-6); die(6, 1); } else if (tone === 'juggle') {
    for (let i = 0; i < 3; i++) els.push(E(1, i * 2, i * 2 + 5, 'disc', { circles: [[0, 0, 3]], sc: 1, x: (i - 1) * 12, y: [[0, -32], [3, 0]], color: ['cyan_4', 'yellow_4', 'magenta_4'][i], edge: 'white' }));
  } else if (tone === 'top') {
    els.push(E(1, 0, 8, 'disc', { circles: [[0, 0, 1]], sc: [[0, 1], [1, 5], [2, 1], [3, 5], [4, 1], [5, 5], [6, 1], [8, 5]], scy: 5, color: cyc, edge: 'white' }));
  } else die(0);
  const hits = tone === 'juggle' ? [1, 3, 5] : [2, 4];
  hits.forEach((t, i) => els.push(E(2, t, t + 8, 'ring', { x: tone === 'juggle' ? (i - 1) * 12 : [-3, 1][i % 2], y: 0, r: [1, 7 * k], color: cyc.map(([tt, c]) => [Math.max(0, tt - t), c]), alpha: [1, 0.2] })));
  els.push(E(3, 4, 22, 'parts', { kind: 'dot', n: P(5), ang: [0, TAU], sp: [0.8, 2], grav: 0.03, colors: ['cyan_4', 'lime_4', 'yellow_4', 'magenta_4'], seed: o.seed }));
  const sfx = tone === 'juggle' ? [1, 3, 5].map((at) => ({ name: 'sfx_hit_chaos', st: 0, vol: 0.8, at })) : [{ name: 'sfx_hit_chaos', st: 0, vol: 1, at: 0 }];
  return { els, reaction: { ...BASE, flash: 'cyan_4', flashes: [[0, 'cyan_4'], [2, 'yellow_4'], [4, 'cyan_4'], [6, 'yellow_4']], fl: 2, push: 2, pt: 4, chroma: 1 }, sfx, sweep: tone === 'top' ? null : null };
}

export const ARCH = { slash, pierce, blunt, burst, fire, shock, spore, spike, sonic, echo, mirror, star, jackpot, hex, shadow, chaos };
