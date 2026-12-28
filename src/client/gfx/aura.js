// 코인 등급 오라(FX6): 선택지·상점·주머니·도감·전투 어디서든 높은 등급을 한눈에. 한 곳(drawAura)에서 모두 그린다.
// 픽셀아트 톤 — 디더링된 반투명 픽셀 링/후광/입자(블러 글로우 없음), 코인 뒤(behind)에 그린다.
// 순수 부분(auraTier·auraParams·auraColor·auraParticles·auraRays·auraState)은 DOM 없이 테스트된다. 결정적(시드 고정).
// 안전: 모든 변화는 STEP(20틱 = 초당 3회) 이하 속도, reduceFx 면 맥동·일렁임·회전·입자·색 순환·명멸 전부 정지(정적 외곽선+모양만).
import { PAL } from '../text.js';

export const STEP_TICKS = 20;
export const MAX_PARTICLES_PER_COIN = 12;
export const MAX_PARTICLES_SCREEN = 80;

/** 희귀도 → 오라 단계. 실제 등급은 basic/common/uncommon(고급)/rare(희귀)/curse(4단: 보라+암적, 금 간 링, 아래로 흐르는 방울). 1단은 예약(림라이트만) — 게임 데이터에는 쓰이지 않는다. */
export const TIER_BY_RARITY = Object.freeze({ basic: 0, common: 0, curse: 4, uncommon: 2, rare: 3 });
/** 등급별 링 개수(코인·유물 공용 표기): common 1·uncommon 2·rare 3·curse 4. 코인 common 은 오라를 그리지 않는다(링 1 = 기본 테두리). */
export const RING_COUNT = Object.freeze({ basic: 1, common: 1, uncommon: 2, rare: 3, curse: 4 });
export const ringCount = (rarity) => RING_COUNT[rarity] || 1;
export const auraTier = (rarity) => TIER_BY_RARITY[rarity] || 0;

const CYCLE3 = Object.freeze([27, 24, 9, 20, 13, 17]); // trip32: 금→주황→분홍→보라→청록→연두
const SPEC = Object.freeze([
  Object.freeze({ rings: [], halo: 0, particles: 0, rays: 0, amp: 0, alpha: 0, colors: [], pColors: [], stepTicks: STEP_TICKS, cycle: false, flicker: false }),
  Object.freeze({ rings: [2], halo: 0, particles: 0, rays: 0, amp: 0, alpha: 0.55, colors: [13], pColors: [13], stepTicks: 30, cycle: false, flicker: false }),
  Object.freeze({ rings: [2, 5], halo: 4, particles: 6, rays: 0, amp: 1, alpha: 0.7, colors: [13, 12], pColors: [14, 13, 21], stepTicks: STEP_TICKS, cycle: false, flicker: false }),
  Object.freeze({ rings: [2, 5, 8], halo: 18, thick: true, particles: 12, rays: 8, amp: 2, alpha: 0.95, colors: CYCLE3, pColors: CYCLE3, stepTicks: STEP_TICKS, cycle: true, flicker: true }),
  // 저주(FX23): 짙은 보라 + 암적색, 금 간(끊어진) 링 4개, 아래로 흐르는 방울, 느린 맥동(2/s), 가장자리 밝은 선(링 0 = 밝은 보라)
  Object.freeze({ rings: [2, 5, 8, 11], halo: 14, particles: 10, rays: 0, amp: 0, alpha: 1, colors: [20, 19, 20, 7], pColors: [22, 23, 7, 19], haloColor: 7, stepTicks: 30, cycle: false, flicker: false, broken: true, down: true }),
]);
const PULSE = Object.freeze([0.6, 0.75, 0.9, 1, 0.9, 0.75]);

/**
 * 단계 → 그리기 파라미터(순수). opts: hover/selected(강화), reduceFx(정지), subtle(전투 손패·테이블: 최상위만 약하게).
 * 반환: { tier, rings[오프셋 px], halo, particles(≤12), rays, amp, alpha, cycle, flicker, stepTicks, colors, pColors, animated }.
 */
export function auraParams(tier, { hover = false, selected = false, reduceFx = false, subtle = false, compact = false } = {}) {
  const t = Math.max(0, Math.min(4, tier | 0));
  const s = SPEC[t];
  if (subtle) {
    if (t < 3) return { ...SPEC[0], tier: 0, animated: false };
    if (t === 4) return { ...s, tier: 4, rings: [2, 4], halo: 0, particles: reduceFx ? 0 : 3, amp: 0, alpha: 1, animated: !reduceFx };
    return { ...s, tier: 3, rings: [2], halo: 0, rays: 0, particles: reduceFx ? 0 : 2, amp: reduceFx ? 0 : 1, alpha: 0.55, flicker: false, animated: !reduceFx };
  }
  const boost = selected ? 2 : hover ? 1 : 0;
  const on = t > 0;
  if (compact && on) { // 칸이 좁은 목록(주머니·도감): 링 개수·입자 수는 단계대로, 폭만 줄인다(링 오프셋 2·4·6, 후광 ≤ 6, 광선 없음)
    return {
      ...s, tier: t, rings: s.rings.map((_, i) => 2 + 2 * i), halo: s.halo ? (t >= 3 ? 6 : 4) : 0, rays: 0, alpha: Math.min(1, s.alpha + 0.1 * boost),
      particles: reduceFx || !s.particles ? 0 : t === 3 ? 4 : t === 4 ? 3 : 2, amp: reduceFx ? 0 : Math.min(1, s.amp), flicker: false, cycle: s.cycle && !reduceFx, animated: !reduceFx,
    };
  }
  return {
    ...s,
    tier: t,
    alpha: on ? Math.min(1, s.alpha + 0.1 * boost) : 0,
    halo: on && s.halo ? s.halo + 2 * boost : 0,
    particles: reduceFx || !on || !s.particles ? 0 : Math.min(MAX_PARTICLES_PER_COIN, s.particles + 2 * boost),
    amp: reduceFx ? 0 : s.amp,
    flicker: s.flicker && !reduceFx,
    cycle: s.cycle && !reduceFx,
    animated: on && !reduceFx,
  };
}

/** 링 i 의 색 인덱스. cycle 이면 step 마다 팔레트를 돈다(링마다 2칸 어긋남). reduceFx 면 step 0 고정. */
export function auraColor(p, i, step) {
  if (!p.colors.length) return 0;
  return p.cycle ? p.colors[(step + i * 2) % p.colors.length] : p.colors[i % p.colors.length];
}

/** 맥동 배율(0.6~1). 정지 시 1. 값이 바뀌는 간격 = stepTicks(≥20틱). */
export function auraPulse(p, t) {
  if (!p.animated) return 1;
  return PULSE[Math.floor(t / p.stepTicks) % PULSE.length];
}

/** 스프라이트 명멸 배율: 최상위만, 90틱마다 6틱 동안 0.9(초당 0.7회). */
export function auraSpriteAlpha(p, t) {
  return p.flicker && t % 90 < 6 ? 0.9 : 1;
}

function hash(seed, a, b = 0) {
  let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}
export function seedOf(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) h = Math.imul(h ^ String(str).charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * 오라 입자(순수·결정적): 같은 (seed, t) → 같은 결과. 모양 중심 기준 상대 좌표.
 * shape = {k:'c', r} | {k:'r', w, h}. 반환 n 개 { x, y, color, plus(+자 별), a(0~1 — 0.5 미만은 디더로 절반만) }.
 * 수명 70~119틱, 올라가며 사라진다(점멸 아님).
 */
export function auraParticles(seed, n, t, shape, p, scale = 1) {
  const out = [];
  const count = Math.min(n, MAX_PARTICLES_PER_COIN);
  const rise = 12 + 4 * scale;
  for (let i = 0; i < count; i++) {
    const life = 70 + (hash(seed, i, 1) % 50);
    const off = hash(seed, i, 2) % life;
    const cyc = Math.floor((t + off) / life);
    const age = (t + off) % life;
    const h1 = hash(seed, i, 100 + cyc);
    const h2 = hash(seed, i, 200 + cyc);
    const k = age / life;
    let x;
    let y;
    if (shape.k === 'c') {
      const ang = ((h1 % 360) * Math.PI) / 180;
      const rr = shape.r + 3 + (h2 % 6);
      x = Math.cos(ang) * rr;
      y = Math.sin(ang) * rr;
    } else {
      const side = h1 & 1 ? 1 : -1;
      x = side * (shape.w / 2 + 3 + (h2 % 6));
      y = (((h1 >>> 3) % 100) / 100 - 0.5) * shape.h * 0.9;
    }
    const sway = p.down ? 0 : Math.sin(k * Math.PI * 2 + (h2 % 6)) * 1.5;
    const a = k < 0.15 ? 0.4 : k > 0.75 ? 0.4 : 1;
    out.push({ x: Math.round(x + sway), y: Math.round(p.down ? y + k * rise : y - k * rise), color: p.pColors[h2 % p.pColors.length], plus: p.tier === 3 && k > 0.2 && k < 0.7, drip: !!p.down, a });
  }
  return out;
}

/** 회전 광선(최상위, 순수): n 개, 긴/짧은 광선이 번갈아. rot = t*0.004 rad(≈초당 0.24rad). reduceFx 면 정지(rot 0). */
export function auraRays(p, t, shape) {
  const rot = p.animated ? t * 0.004 : 0;
  return Array.from({ length: p.rays }, (_, i) => {
    const ang = rot + (i * Math.PI * 2) / p.rays;
    let r0 = shape.k === 'c' ? shape.r + 3 : 0;
    if (shape.k !== 'c') while (shapeDist(shape, Math.cos(ang) * r0, Math.sin(ang) * r0) < 3 && r0 < 400) r0++; // 카드 가장자리에서 시작
    return { ang, r0, len: i % 2 ? 8 : 18 };
  });
}

// ───────── 모듈 상태(메인 루프가 틱/프레임마다 갱신) ─────────
const S = { t: 0, reduceFx: false, budget: MAX_PARTICLES_SCREEN, frameParticles: 0, frameAuras: 0, builds: 0, prefetched: 0 };
export const auraState = S;
export function auraTick(reduceFx) { S.t++; S.reduceFx = !!reduceFx; }
export function auraBeginFrame() { S.budget = MAX_PARTICLES_SCREEN; S.frameParticles = 0; S.frameAuras = 0; S.prefetched = 0; }
/** 화면 전체 입자 예산에서 최대 n 개를 받는다. */
export function claimParticles(n) {
  const k = Math.max(0, Math.min(n, S.budget));
  S.budget -= k;
  return k;
}

// ───────── 모양 거리장 ─────────
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** 모양 바깥까지의 부호 거리(px, 바깥 > 0). 중심 상대 좌표. */
export function shapeDist(shape, x, y) {
  if (shape.k === 'c') return Math.sqrt(x * x + y * y) - shape.r;
  const rad = shape.rad || 0;
  const qx = Math.abs(x) - (shape.w / 2 - rad);
  const qy = Math.abs(y) - (shape.h / 2 - rad);
  const mx = qx > 0 ? qx : 0;
  const my = qy > 0 ? qy : 0;
  return Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - rad;
}

/** 금 간 링: 각도를 12칸으로 나눠 일부(링마다 다르게)를 비운다 — 점선이 아니라 끊어진 선. */
export function crackGap(th, i, dd) {
  const bin = Math.floor(((th + Math.PI) / (Math.PI * 2)) * 12) % 12;
  return (bin * 5 + i * 7) % 12 < 3 || (dd > 0.2 && (bin * 3 + i) % 5 === 0);
}

/** 한 층(후광+링)의 픽셀 목록(순수). 반환 { halo:[[x,y,c]], ring:[[x,y,c]] } — 중심 상대 정수 좌표. */
export function auraPixels(shape, p, phase, step, clip = null) {
  const maxOff = Math.max(p.halo, ...(p.rings.length ? p.rings : [0])) + Math.ceil(p.amp) + 1;
  const ex = (shape.k === 'c' ? shape.r : shape.w / 2) + maxOff + 1;
  const ey = (shape.k === 'c' ? shape.r : shape.h / 2) + maxOff + 1;
  const halo = [];
  const ring = [];
  const hc = auraColor(p, 0, step);
  // 안쪽(모양 내부)은 통째로 건너뛴다 — 층 생성 비용의 대부분
  const ix = shape.k === 'c' ? shape.r * 0.72 : shape.w / 2 - (shape.rad || 0) - 1;
  const iy = shape.k === 'c' ? shape.r * 0.72 : shape.h / 2 - (shape.rad || 0) - 1;
  for (let y = -Math.ceil(ey); y < Math.ceil(ey); y++) {
    const inY = y > -iy && y < iy;
    for (let x = -Math.ceil(ex); x < Math.ceil(ex); x++) {
      if (inY && x > -ix && x < ix) { x = Math.ceil(ix) - 1; continue; }
      if (clip && (x < clip.x || y < clip.y || x >= clip.x + clip.w || y >= clip.y + clip.h)) continue;
      const d = shapeDist(shape, x + 0.5, y + 0.5);
      if (d <= 0 || d > maxOff) continue;
      const th = p.amp || p.broken ? Math.atan2(y, x) : 0;
      let hit = -1;
      for (let i = 0; i < p.rings.length; i++) {
        if (p.broken && crackGap(th, i, d - p.rings[i])) continue;
        const wob = p.amp ? p.amp * Math.sin(th * 6 + (phase * Math.PI) / 3 + i * 2) : 0;
        if (Math.abs(d - (p.rings[i] + wob)) < (i === 0 && p.thick ? 1 : 0.5) && (i === 0 || p.broken || ((x + y) & 1) === 0)) { hit = i; break; }
      }
      if (hit >= 0) { ring.push([x, y, auraColor(p, hit, step)]); continue; }
      if (p.halo && d < p.halo) {
        const dens = (1 - d / p.halo) * 0.9;
        if (BAYER[(y & 3) * 4 + (x & 3)] / 16 < dens) halo.push([x, y, p.haloColor !== undefined ? p.haloColor : p.cycle ? auraColor(p, Math.min(2, Math.floor((d * 3) / p.halo)), step) : hc]); // 최상위는 후광이 안→밖 3띠 다색
      }
    }
  }
  return { halo, ring };
}

// ───────── 오프스크린 캐시(층 = 후광+링, 키 = 모양·파라미터·단계) ─────────
let mkCanvas = (w, h) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function setAuraCanvasFactory(fn) { mkCanvas = fn; cache.clear(); }
const cache = new Map();
const CACHE_MAX = 200;

function paintPixels(g, px, ox, oy, alpha) {
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  let last = -1;
  for (const [x, y, c] of px) {
    if (c !== last) { g.fillStyle = PAL[c]; last = c; }
    g.fillRect(ox + x, oy + y, 1, 1);
  }
  g.globalAlpha = prev;
}

function layerKey(shape, p, phase, step, clip) {
  return `${shape.k}${shape.r || 0}:${shape.w || 0}x${shape.h || 0}:${shape.rad || 0}|${p.tier}|${p.rings}|${p.halo}|${p.amp}|${phase}|${auraColor(p, 0, step)}.${auraColor(p, 1, step)}.${auraColor(p, 2, step)}|${clip ? `${clip.x},${clip.y},${clip.w},${clip.h}` : ''}`;
}

function buildLayer(key, shape, p, phase, step, clip) {
  const { halo, ring } = auraPixels(shape, p, phase, step, clip);
  S.builds++;
  const ex = Math.ceil((shape.k === 'c' ? shape.r : shape.w / 2) + p.halo + 14);
  const ey = Math.ceil((shape.k === 'c' ? shape.r : shape.h / 2) + p.halo + 14);
  const cv = mkCanvas(ex * 2, ey * 2);
  let ent;
  if (cv) {
    const cg = cv.getContext('2d');
    paintPixels(cg, halo, ex, ey, 0.8);
    paintPixels(cg, ring, ex, ey, 0.95);
    ent = { cv, ex, ey };
  } else ent = { halo, ring };
  cache.set(key, ent);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return ent;
}

/** 층(후광+링)을 그린다. 지금 단계는 없으면 즉시 만들고, 다음 단계(들)는 프레임당 1장씩 미리 만들어 20틱마다 생기던 스파이크를 없앤다. */
function drawLayer(g, shape, cx, cy, p, phase, step, clip, mul, animated) {
  const key = layerKey(shape, p, phase, step, clip);
  const ent = cache.get(key) || buildLayer(key, shape, p, phase, step, clip);
  if (animated && S.prefetched < 1) {
    for (let a = 1; a <= 5; a++) {
      const k2 = layerKey(shape, p, (step + a) % 6, step + a, clip);
      if (!cache.has(k2)) { buildLayer(k2, shape, p, (step + a) % 6, step + a, clip); S.prefetched++; break; }
    }
  }
  if (ent.cv) {
    const prev = g.globalAlpha;
    g.globalAlpha = prev * mul;
    g.drawImage(ent.cv, cx - ent.ex, cy - ent.ey);
    g.globalAlpha = prev;
  } else {
    paintPixels(g, ent.halo, cx, cy, 0.8 * mul);
    paintPixels(g, ent.ring, cx, cy, 0.95 * mul);
  }
}

function drawRays(g, rays, cx, cy, p, step, clip, mul) {
  const prev = g.globalAlpha;
  g.globalAlpha = prev * 0.9 * mul;
  rays.forEach((ry, i) => {
    g.fillStyle = PAL[auraColor(p, i, step)];
    const dx = Math.cos(ry.ang);
    const dy = Math.sin(ry.ang);
    for (let j = 0; j < ry.len; j++) {
      if (j > ry.len / 2 && (j & 1)) continue; // 끝으로 갈수록 성기게(디더)
      const x = Math.round(cx + dx * (ry.r0 + j));
      const y = Math.round(cy + dy * (ry.r0 + j));
      if (clip && (x < cx + clip.x || y < cy + clip.y || x >= cx + clip.x + clip.w || y >= cy + clip.y + clip.h)) continue;
      g.fillRect(x, y, 2, 2);
    }
  });
  g.globalAlpha = prev;
}

function drawParticles(g, parts, cx, cy, px, clip, mul) {
  const prev = g.globalAlpha;
  for (const q of parts) {
    const x = Math.round(cx + q.x);
    const y = Math.round(cy + q.y);
    if (clip && (x < cx + clip.x || y < cy + clip.y || x >= cx + clip.x + clip.w || y >= cy + clip.y + clip.h)) continue;
    g.globalAlpha = prev * mul;
    g.fillStyle = PAL[q.color];
    if (q.a < 0.5 && ((x + y) & 1)) continue;
    g.fillRect(x, y, px, q.drip ? px * 3 : px);
    if (q.drip && q.a >= 1) g.fillRect(x, y - px, px, px); // 방울 꼬리
    if (q.plus) {
      g.fillRect(x - px, y, px, px);
      g.fillRect(x + px, y, px, px);
      g.fillRect(x, y - px, px, px);
      g.fillRect(x, y + px, px, px);
    }
  }
  g.globalAlpha = prev;
}

/**
 * 오라 그리기. shape = {k:'c', r}(코인 둘레) | {k:'r', w, h, rad}(카드 둘레), (cx, cy) = 모양 중심.
 * opts: { rarity | tier, hover, selected, reduceFx, subtle, t, seed, scale=1, clip({x,y,w,h} 중심 상대), particles=true, alpha=1 }.
 * 반환 { tier, particles(그린 입자 수) } 또는 null(오라 없음). 코인/카드보다 **먼저** 호출한다(뒤에 깔림).
 */
export function drawAura(g, shape, cx, cy, opts = {}) {
  const tier = opts.tier !== undefined ? opts.tier : auraTier(opts.rarity);
  if (!tier) return null;
  const reduceFx = opts.reduceFx !== undefined ? opts.reduceFx : S.reduceFx;
  const p = auraParams(tier, { hover: opts.hover, selected: opts.selected, reduceFx, subtle: opts.subtle, compact: opts.compact });
  if (!p.tier) return null;
  const t = opts.t !== undefined ? opts.t : S.t;
  const step = reduceFx ? 0 : Math.floor(t / p.stepTicks);
  const phase = reduceFx ? 0 : step % 6;
  const mul = p.alpha * auraPulse(p, t) * (opts.alpha === undefined ? 1 : opts.alpha);
  const ccx = Math.round(cx);
  const ccy = Math.round(cy);
  const clip = opts.clip || null;
  drawLayer(g, shape, ccx, ccy, p, phase, step, clip, mul, p.animated);
  if (p.rays) drawRays(g, auraRays(p, t, shape), ccx, ccy, p, step, clip, mul);
  let n = 0;
  if (p.particles && opts.particles !== false) {
    n = claimParticles(p.particles);
    if (n) drawParticles(g, auraParticles(opts.seed || 0, n, t, shape, p, opts.scale || 1), ccx, ccy, (opts.scale || 1) >= 2 ? 2 : 1, clip, mul);
  }
  S.frameParticles += n;
  S.frameAuras++;
  return { tier: p.tier, particles: n, params: p };
}

/** 코인 스프라이트 명멸 배율(최상위만 · reduceFx 면 1). drawCoin 이 alpha 에 곱한다. */
export function coinFlicker(rarity, { reduceFx = S.reduceFx, t = S.t } = {}) {
  const tier = auraTier(rarity);
  if (tier < 3) return 1;
  return auraSpriteAlpha(auraParams(tier, { reduceFx }), t);
}
