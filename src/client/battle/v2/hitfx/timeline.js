// FX65: 타격 연출 타임라인 빌더(순수). 원형 빌더(archetypes.js)에 단계·묶음·설정을 입히고 사운드·반응·화면 효과를 함께 돌려준다.
//  buildHitTimeline({ fx, tone, level, targets, speed, reduceFx, pitch, jackpot, tier, hit }) → timeline | null
//   targets = [{ id, cx, cy, hy, fy, boss?, level?, dir? }]  (cx,cy = 몸 중심, hy = 머리 위, fy = 바닥; 화면 좌표)
//   timeline = { fx, tone, level, length, warp, groups:[{ id, cx, cy, els, reaction, lv }], sweep, sfx:[{ name, semitones, vol, at }], shake, hitStop, vignette, pulse, reduce }
//  시간 규칙: 모든 틱은 기본 속도 기준이고 재생 때 t × warp 로 표본한다(animSpeed 1.5·2 와 다단 히트 60% 길이를 같은 방식으로 처리).
import { ARCH, FX_IDS, LV_K, LV_EXT, LV_PART, LV_CAP, LV_SFX, SHAKE, coinCore } from './archetypes.js';
import { LEVEL_NO } from './resolve.js';

export const MAX_LEN = 36;
export const BOSS_K = 1.25;
export const ZOOM = 1.5; // 스프라이트(128px) 대비 읽히도록 원형 치수에 곱하는 배율 — 기획서 치수는 ±40 상자 기준의 비율이다(FIXES FX65)
export const PARTICLE_TOTAL = Object.freeze({ 1: 6, 2: 12, 3: 24 }); // 묶음 합계 상한(T1·T2·T3)
const lvIndex = (name) => (name === 'blocked' ? 1 : Math.max(0, LEVEL_NO[name] ?? 1));

/** 틱 수를 속도로 줄인다(최소 1). */
export const scaleTicks = (n, speed) => (n <= 0 ? 0 : Math.max(1, Math.round(n / (speed || 1))));

function scaleReaction(r, warp) {
  if (!r) return null;
  const sc = (n) => (n ? scaleTicks(n, warp) : n);
  const out = { ...r, fl: Math.max(1, sc(r.fl ?? 2)), pt: sc(r.pt), pr: sc(r.pr) };
  if (r.wobble) out.wobble = { ...r.wobble, ticks: sc(r.wobble.ticks) };
  if (r.tint) out.tint = { ...r.tint, from: sc(r.tint.from), to: sc(r.tint.to) };
  if (r.flashes) out.flashes = r.flashes.map(([t, c]) => [Math.round(t / warp), c]);
  if (r.flipTicks) out.flipTicks = sc(r.flipTicks);
  out.len = Math.max(6, Math.round(14 / warp));
  return out;
}

/** 단계 이름 + 보스 → 크기 배율. 보스 ×1.25(치명 ×1.5 상한). */
export function sizeK(lvName, boss) {
  const k = LV_K[lvIndex(lvName)];
  return boss ? Math.min(1.5, k * BOSS_K) : k;
}

function limitParticles(groups, lvMax, nT, tier) {
  const crit = lvMax === 3;
  const instCap = Math.min(LV_CAP[lvMax] + (crit && tier >= 3 ? 6 : 0), Math.max(1, Math.floor(PARTICLE_TOTAL[Math.min(3, Math.max(1, lvMax >= 3 ? 3 : lvMax >= 2 ? 2 : 1))] / nT)));
  for (const g of groups) {
    const parts = g.els.filter((e) => e.L === 3 && e.type === 'parts');
    let total = parts.reduce((s, e) => s + e.n, 0);
    if (total <= instCap) continue;
    // 큰 요소부터 하나씩 깎아 합이 상한이 되게(각 요소 최소 0)
    while (total > instCap) {
      const big = parts.reduce((m, e) => (e.n > m.n ? e : m), parts[0]);
      big.n--; total--;
    }
  }
  return instCap;
}

export function buildHitTimeline(spec) {
  const { fx, tone, level = 'normal', targets = [], speed = 1, reduceFx = false, pitch = 0, jackpot = false, tier = 3, hit = { i: 0, n: 1 } } = spec;
  const build = ARCH[fx];
  if (!build || !targets.length || speed >= 3) return null;
  const blockedOnly = level === 'blocked';
  const nonLast = hit.n > 1 && hit.i < hit.n - 1;
  const warp = speed / (nonLast ? 0.6 : 1);
  const lvs = targets.map((t) => (blockedOnly || t.level === 'blocked' ? 'blocked' : (t.level || level)));
  const lvMax = lvs.reduce((m, l) => Math.max(m, l === 'blocked' ? -1 : lvIndex(l)), -1);
  const topLv = Math.max(0, lvMax);
  const groups = [];
  let proto = null;
  targets.forEach((t, ti) => {
    const lvName = lvs[ti];
    const lv = lvIndex(lvName);
    const small = lvName === 'blocked';
    const d = (t.dir ?? 1) * (hit.i % 2 ? -1 : 1);
    const o = {
      tone, lv: small ? 1 : lv, k: (small ? 0.5 : sizeK(lvName, t.boss)) * ZOOM, box: t.boss ? 56 : 40, d, seed: ((t.cx | 0) * 31 + ti * 7 + (spec.seed || 1)) | 0,
      fy: t.fy - t.cy, ht: t.hy - t.cy, boss: !!t.boss,
      P: (n) => Math.max(1, Math.min(LV_CAP[small ? 0 : lv], Math.round(n * LV_PART[small ? 0 : lv]))),
    };
    const r = build(o);
    if (!proto) proto = r;
    let els = r.els.map((e) => ({ ...e }));
    for (const e of els) if (e.type === 'ring' && e.L === 2 && e.w === undefined) e.w = 2; // 확산 링은 2px(1px 은 128px 몸 앞에서 안 보인다)
    for (const e of els) if (e.type === 'ring' && Array.isArray(e.r) && typeof e.r[0] === 'number') e.r = [Math.min(e.r[0], o.box), Math.min(e.r[1], o.box)]; // 상자(±40, 보스 ±56) 밖으로 안 나간다
    if (small) els = els.filter((e) => e.L === 1);
    else { const ext = LV_EXT[lv]; for (const e of els) if (e.L >= 2) e.b = Math.min(MAX_LEN, Math.max(e.a + 2, e.b + ext)); }
    for (const e of els) if (e.type === 'parts' && e.life != null) e.life = Math.min(e.life, e.b - e.a);
    if (jackpot && !small) els.push(...coinCore({ k: o.k }, 1, 0, 'gold'));
    groups.push({ id: t.id, cx: t.cx, cy: t.cy, fy: t.fy, hy: t.hy, d, k: o.k / ZOOM, lv: lvName, els, reaction: small ? null : scaleReaction(r.reaction, warp), cue: !!r.cue });
  });
  if (!proto) return null;
  const cap = limitParticles(groups, topLv, targets.length, tier);

  // 공유 스윕(전체 대상만, 잭팟 면은 없음)
  let sweep = null;
  if (targets.length >= 2 && proto.sweep && !jackpot && !blockedOnly) {
    const xs = targets.map((t) => t.cx).sort((a, b) => a - b);
    const g = { x0: xs[0], x1: xs[xs.length - 1], xm: Math.round((xs[0] + xs[xs.length - 1]) / 2), cy: Math.round(targets.reduce((s, t) => s + t.cy, 0) / targets.length), fy: targets[0].fy, mids: xs.slice(1).map((x, i) => Math.round((x + xs[i]) / 2)) };
    sweep = proto.sweep(g);
  }

  // reduceFx: 코어 중간 1프레임을 6틱 정지 + 반응(플래시 색)만
  if (reduceFx) {
    for (const g of groups) {
      g.els = g.els.filter((e) => e.L === 1).map((e) => ({ ...e, fz: e.a + (e.b - e.a) / 2, show: [0, 6] }));
      if (g.reaction) g.reaction = { flash: g.reaction.flash, fl: 2, push: 0, chroma: 0, len: 14 };
    }
    sweep = null;
  }

  // 사운드: 원형 음 + 단계 피치·볼륨 + 큼·치명 heavy 밑깔기
  const sfx = [];
  if (!blockedOnly && proto.sfx) {
    const pi = topLv;
    for (const s of proto.sfx) {
      if (jackpot && s.name !== 'sfx_hit_jackpot') continue;
      sfx.push({ name: s.name, semitones: s.st + LV_SFX.st[pi] + pitch + Math.min(hit.i, 4), vol: +(s.vol * LV_SFX.vol[pi]).toFixed(3), at: Math.round(s.at / warp) });
    }
    if (jackpot) sfx.splice(0, sfx.length, { name: 'sfx_hit_jackpot', semitones: LV_SFX.st[pi] + pitch, vol: LV_SFX.vol[pi], at: 0 });
    if (pi >= 2) sfx.push({ name: 'sfx_hit_heavy', semitones: 0, vol: pi === 3 ? 1 : 0.5, at: 0 });
  }

  // 화면 효과(단계 상한은 호출부 capFx 가 다시 깎는다)
  let shake = null; let vignette = null; let hitStop = 0;
  if (!reduceFx && !blockedOnly) {
    const tbl = proto.shake === undefined ? SHAKE : proto.shake || SHAKE.map(() => null);
    const use = topLv === 3 && tier < 3 ? tbl[2] : tbl[topLv];
    shake = use ? [use[0], use[1]] : null;
    if (topLv === 3 && tier >= 3 && proto.vignette) vignette = proto.vignette;
    hitStop = [0, 2, 3, 3][topLv] + (proto.hitStop && topLv === 1 ? proto.hitStop : 0);
  }

  let length = 0;
  for (const g of groups) for (const e of g.els) length = Math.max(length, e.show ? e.show[1] : e.b);
  if (sweep) for (const e of sweep) length = Math.max(length, e.b);
  for (const s of sfx) length = Math.max(length, s.at + 1);
  const len = reduceFx ? 6 : Math.min(Math.ceil(length / warp), Math.ceil(MAX_LEN / Math.max(1, warp)));
  return { fx, tone, level: blockedOnly ? 'blocked' : level, lv: topLv, length: Math.max(1, len), warp, cap, groups, sweep, sfx, shake, hitStop, vignette, pulse: !reduceFx && topLv >= 2 ? proto.pulse || null : null, reduce: !!reduceFx, nonLast, cue: !!proto.cue };
}

export { FX_IDS };
