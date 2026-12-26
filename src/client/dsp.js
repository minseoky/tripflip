// 순수 JS DSP — 브라우저(audio.js)와 Node(tools/audio_render.mjs)가 같은 코드를 쓴다. Web Audio 에 의존하지 않는다.
// 보이스 스펙: { w, f:[Hz,Hz], t, d, v, a, env:{a,d,s,r}, flt:{type,f:[a,b],q,t}, vib:{hz,depth|cents}, trem:{hz,depth},
//   det(센트), uni:[센트…], pw, fm:{r,i,decay}, crush:{bits,hold}, drive, glide, pan(-1~1), sd/rv(센드), seed }
// w: sine|triangle|sawtooth|square|pulse|noise. 출력 버퍼 out = { L, R, D, V, n, wrap } (D=딜레이 센드, V=리버브 센드, 모노).

export const TWO_PI = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

export function mulberry32(a) {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOut(n, wrap = false) {
  return { L: new Float32Array(n), R: new Float32Array(n), D: new Float32Array(n), V: new Float32Array(n), n, wrap };
}

export class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; }
  set(type, f, q, sr) {
    const w = TWO_PI * clamp(f, 20, sr * 0.45) / sr;
    const cw = Math.cos(w);
    const al = Math.sin(w) / (2 * Math.max(0.1, q));
    let b0, b1, b2;
    if (type === 'highpass') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else if (type === 'bandpass') { b0 = al; b1 = 0; b2 = -al; }
    else if (type === 'notch') { b0 = 1; b1 = -2 * cw; b2 = 1; }
    else { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cw) / a0; this.a2 = (1 - al) / a0;
  }
  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

function blep(t, dt) {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

const SIN_N = 4096;
const SIN_T = new Float32Array(SIN_N + 2);
for (let i = 0; i < SIN_N + 2; i++) SIN_T[i] = Math.sin(TWO_PI * i / SIN_N);
/** 위상(주기 단위, 임의 실수) → sin(2π·x) — 테이블 + 선형 보간(오차 ~1e-7). */
export function sinCyc(x) {
  x -= Math.floor(x);
  const f = x * SIN_N;
  const i = f | 0;
  const a = SIN_T[i];
  return a + (SIN_T[i + 1] - a) * (f - i);
}
const INV_2PI = 1 / TWO_PI;

const WAVE = { sine: 0, triangle: 1, sawtooth: 2, square: 3, pulse: 3, noise: 4 };

/** 보이스 1개를 out 에 더한다. o: { t: 시간 오프셋(초), level, sd, rv, seed } */
export function renderVoice(out, spec, sr, o = {}) {
  const wave = WAVE[spec.w] ?? 0;
  if (wave !== 4 && spec.f && spec.f[0] > sr * 0.45 && spec.f[1] > sr * 0.45) return; // 나이퀴스트 위 음은 앨리어싱이므로 버린다
  const level = o.level ?? 1;
  const env = spec.env || null;
  const gate = Math.max(0.002, spec.d);
  const rel = env ? (env.r ?? 0.05) : 0;
  const total = gate + rel;
  const start = Math.round(((spec.t || 0) + (o.t || 0)) * sr);
  const len = Math.ceil(total * sr);
  const gateN = Math.ceil(gate * sr);
  const peak = Math.max(1e-4, (spec.v ?? 1) * level);
  const [fa, fb] = spec.f || [440, 440];
  const det = 2 ** ((spec.det || 0) / 1200);
  const glideN = Math.max(1, Math.ceil((spec.glide ?? gate) * sr));
  const fMul = fb !== fa && fa > 0 && fb > 0 ? (fb / fa) ** (1 / glideN) : 1;
  let freq = fa * det;
  const uni = spec.uni && spec.uni.length ? spec.uni.map((c) => 2 ** (c / 1200)) : [1];
  const un = uni.length;
  const uniGain = 1 / Math.sqrt(un);
  const rnd = mulberry32((spec.seed ?? o.seed ?? 1) * 2654435761 + start);
  const ph = new Float64Array(un);
  for (let k = 0; k < un; k++) ph[k] = wave === 0 || wave === 1 ? 0 : (un > 1 ? rnd() : 0);
  const pw = spec.pw ?? 0.5;
  const fm = spec.fm || null;
  let nz = (Math.imul(start | 1, 2654435761) ^ ((spec.seed || 1) * 40503)) >>> 0 || 1;
  // 필터
  const flt = spec.flt || null;
  const bq = flt ? new Biquad() : null;
  let fc = flt ? flt.f[0] : 0;
  const fcN = flt ? Math.max(1, Math.ceil((flt.t ?? gate) * sr)) : 1;
  const fcMul = flt && flt.f[1] !== flt.f[0] ? (flt.f[1] / flt.f[0]) ** (1 / fcN) : 1;
  if (flt) bq.set(flt.type, fc, flt.q || 1, sr);
  // 인벨로프
  const aN = Math.max(1, Math.ceil((env ? (env.a ?? 0.005) : (spec.a ?? 0.003)) * sr));
  const dN = env ? Math.max(1, Math.ceil((env.d ?? 0.1) * sr)) : 0;
  const sus = env ? (env.s ?? 0.7) : 0;
  const relN = Math.max(1, Math.ceil(rel * sr));
  const k = env ? 0 : 0.001 ** (1 / Math.max(1, gateN - aN));
  let dec = peak;
  const drive = spec.drive || 0;
  const driveNorm = drive ? 1 / Math.tanh(drive * 0.7) : 0;
  let endLevel = 0;
  // LFO
  const vib = spec.vib || null;
  const vibStep = vib ? TWO_PI * vib.hz / sr : 0;
  const trem = spec.trem || null;
  const tremStep = trem ? TWO_PI * trem.hz / sr : 0;
  const crush = spec.crush || null;
  const cq = crush ? 2 ** ((crush.bits || 8) - 1) : 0;
  const hold = crush ? Math.max(1, crush.hold || 1) : 1;
  let held = 0;
  const pan = clamp(spec.pan || 0, -1, 1);
  const gl = Math.cos((pan + 1) * Math.PI / 4);
  const gr = Math.sin((pan + 1) * Math.PI / 4);
  const sd = spec.sd ?? o.sd ?? 0;
  const rv = spec.rv ?? o.rv ?? 0;
  const fadeN = Math.min(len, Math.ceil(0.002 * sr));
  const { L, R, D, V, n, wrap } = out;
  let lfoPh = 0;
  let tPh = 0;
  // FM 인덱스: 매 샘플 exp 대신 곱셈으로 감쇠(주기 단위 변조량 = I/2π)
  let fmI = fm ? fm.i * INV_2PI : 0;
  const fmDec = fm && fm.decay ? Math.exp(-1 / (sr * fm.decay)) : 1;
  const sweep = fcMul !== 1;
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  if (bq) { b0 = bq.b0; b1 = bq.b1; b2 = bq.b2; a1 = bq.a1; a2 = bq.a2; }
  for (let i = 0; i < len; i++) {
    let idx = start + i;
    if (idx >= n) { if (!wrap) break; idx %= n; }
    if (idx < 0) continue;
    // 인벨로프
    let e;
    if (env) {
      if (i < gateN) {
        e = i < aN ? peak * (i + 1) / aN : i < aN + dN ? peak * (1 - (1 - sus) * ((i - aN) / dN)) : peak * sus;
        endLevel = e;
      }
      else { const r = 1 - (i - gateN) / relN; e = endLevel * r * r; }
    } else if (i < aN) e = peak * (i + 1) / aN;
    else { e = dec; dec *= k; }
    // 주파수
    let fNow = freq;
    if (vib) {
      lfoPh += vibStep;
      const s = sinCyc(lfoPh * INV_2PI);
      fNow = vib.cents ? freq * (1 + s * vib.cents * 5.776e-4) : freq + s * vib.depth;
    }
    let y = 0;
    if (wave === 4) {
      nz ^= nz << 13; nz >>>= 0; nz ^= nz >>> 17; nz ^= nz << 5; nz >>>= 0;
      y = nz / 2147483648 - 1;
    } else {
      const dtBase = fNow / sr;
      for (let u = 0; u < un; u++) {
        const dt = dtBase * uni[u];
        let p = ph[u] + dt;
        if (p >= 1) p -= 1;
        ph[u] = p;
        let s;
        if (fm) {
          s = sinCyc(p + fmI * sinCyc(fm.r * p));
        } else if (wave === 0) s = sinCyc(p);
        else if (wave === 1) s = 4 * Math.abs(p - 0.5) - 1;
        else if (wave === 2) s = 2 * p - 1 - blep(p, dt);
        else {
          s = (p < pw ? 1 : -1) + blep(p, dt) - blep((p + 1 - pw) % 1, dt);
        }
        y += s;
      }
      y *= uniGain;
    }
    if (drive) y = Math.tanh(y * drive) * driveNorm;
    if (crush) {
      if (i % hold === 0) held = Math.round(y * cq) / cq;
      y = held;
    }
    if (bq) {
      if (sweep && (i & 31) === 31 && i < fcN) { bq.set(flt.type, fc, flt.q || 1, sr); b0 = bq.b0; b1 = bq.b1; b2 = bq.b2; a1 = bq.a1; a2 = bq.a2; }
      const yo = b0 * y + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = y; y2 = y1; y1 = yo;
      y = yo;
      if (sweep && i < fcN) fc *= fcMul;
    }
    if (fm) fmI *= fmDec;
    if (trem) { tPh += tremStep; y *= 1 - trem.depth * (0.5 + 0.5 * sinCyc(tPh * INV_2PI)); }
    if (i < gateN) freq *= i < glideN ? fMul : 1;
    y *= e;
    if (len - i < fadeN) y *= (len - i) / fadeN;
    L[idx] += y * gl;
    R[idx] += y * gr;
    if (sd) D[idx] += y * sd;
    if (rv) V[idx] += y * rv;
  }
}

// ───────────── 이펙트 ─────────────
class Delay1 {
  constructor(n) { this.b = new Float32Array(Math.max(1, n)); this.i = 0; this.lp = 0; }
}

/** 핑퐁 피드백 딜레이(모노 입력 → 스테레오). time: 초, fb: 0~0.9, damp: 0~1(높을수록 어두움) */
export class PingPong {
  constructor(sr, time, fb = 0.4, damp = 0.35) {
    this.l = new Delay1(Math.round(sr * time)); this.r = new Delay1(Math.round(sr * time * 1.5));
    this.fb = fb; this.damp = damp; this.yl = 0; this.yr = 0;
  }
  process(x) {
    const { l, r, fb, damp } = this;
    const ol = l.b[l.i];
    const or = r.b[r.i];
    l.lp += (or - l.lp) * (1 - damp);
    r.lp += (ol - r.lp) * (1 - damp);
    l.b[l.i] = x + l.lp * fb;
    r.b[r.i] = r.lp * fb;
    if (++l.i >= l.b.length) l.i = 0;
    if (++r.i >= r.b.length) r.i = 0;
    this.yl = ol; this.yr = or;
  }
}

const COMB = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLP = [556, 441, 341, 225];
/** Freeverb 계열(컨볼버 없음). size: 0~1, damp: 0~1 */
export class Reverb {
  constructor(sr, size = 0.7, damp = 0.4) {
    const sc = sr / 44100;
    this.fb = 0.7 + size * 0.28;
    this.damp = damp;
    const mk = (arr, spread) => arr.map((n) => ({ b: new Float32Array(Math.round((n + spread) * sc)), i: 0, s: 0 }));
    this.cl = mk(COMB, 0); this.cr = mk(COMB, 23);
    this.al = mk(ALLP, 0); this.ar = mk(ALLP, 23);
    this.yl = 0; this.yr = 0;
  }
  process(x) {
    const xin = x * 0.015;
    let sl = 0, sr_ = 0;
    const { fb, damp } = this;
    for (const c of this.cl) { const y = c.b[c.i]; c.s = y * (1 - damp) + c.s * damp; c.b[c.i] = xin + c.s * fb; if (++c.i >= c.b.length) c.i = 0; sl += y; }
    for (const c of this.cr) { const y = c.b[c.i]; c.s = y * (1 - damp) + c.s * damp; c.b[c.i] = xin + c.s * fb; if (++c.i >= c.b.length) c.i = 0; sr_ += y; }
    for (const a of this.al) { const bo = a.b[a.i]; const y = bo - sl; a.b[a.i] = sl + bo * 0.5; if (++a.i >= a.b.length) a.i = 0; sl = y; }
    for (const a of this.ar) { const bo = a.b[a.i]; const y = bo - sr_; a.b[a.i] = sr_ + bo * 0.5; if (++a.i >= a.b.length) a.i = 0; sr_ = y; }
    this.yl = sl; this.yr = sr_;
  }
}

/**
 * 센트럴 FX 믹스: dry(L,R) + 딜레이/리버브 센드를 처리해 out.L/R 에 합친다.
 * 루프(wrap)면 버퍼를 두 번 돌려(꼬리가 되감김) 두 번째 패스만 기록한다 → 이음매 없는 루프.
 * fx: { delay:{time,fb,damp,mix}, reverb:{size,damp,mix} }. yieldFn 은 청크마다 await.
 */
export function* fxSteps(out, fx, sr) {
  const { L, R, D, V, n, wrap } = out;
  const dl = fx && fx.delay ? new PingPong(sr, fx.delay.time, fx.delay.fb, fx.delay.damp ?? 0.35) : null;
  const rv = fx && fx.reverb ? new Reverb(sr, fx.reverb.size ?? 0.7, fx.reverb.damp ?? 0.4) : null;
  if (!dl && !rv) return;
  const dm = dl ? fx.delay.mix ?? 1 : 0;
  const rm = rv ? fx.reverb.mix ?? 1 : 0;
  const passes = wrap ? 2 : 1;
  const CH = 1 << 15;
  for (let p = 0; p < passes; p++) {
    for (let s = 0; s < n; s += CH) {
      const e = Math.min(n, s + CH);
      for (let i = s; i < e; i++) {
        let al = 0, ar = 0;
        if (dl) { dl.process(D[i]); al += dl.yl * dm; ar += dl.yr * dm; }
        if (rv) { rv.process(V[i]); al += rv.yl * rm; ar += rv.yr * rm; }
        if (p === passes - 1) { L[i] += al; R[i] += ar; }
      }
      yield;
    }
  }
}

export function applyFxSync(out, fx, sr) { for (const _ of fxSteps(out, fx, sr)); }

export async function applyFx(out, fx, sr, yieldFn) {
  for (const _ of fxSteps(out, fx, sr)) if (yieldFn) await yieldFn();
}

/** 테이프 워블: 변조 지연선(루프에서도 이음매 없도록 LFO 를 정수 사이클로 맞춘다). */
export function tapeWobble(out, { hz = 0.4, depth = 0.001, flutter = 0.0003, flutterHz = 6 } = {}, sr) {
  const { L, R, n, wrap } = out;
  if (!(depth > 0 || flutter > 0)) return;
  const secs = n / sr;
  const snap = (h) => (wrap ? Math.max(1, Math.round(h * secs)) / secs : h);
  const w1 = TWO_PI * snap(hz) / sr;
  const w2 = TWO_PI * snap(flutterHz) / sr;
  const dN = depth * sr;
  const fN = flutter * sr;
  const base = dN + fN + 2;
  const srcL = L.slice();
  const srcR = R.slice();
  for (let i = 0; i < n; i++) {
    const d = base + dN * Math.sin(w1 * i) + fN * Math.sin(w2 * i);
    let p = i - d;
    if (wrap) p = ((p % n) + n) % n; else if (p < 0) { L[i] = 0; R[i] = 0; continue; }
    const i0 = Math.floor(p);
    const fr = p - i0;
    const i1 = i0 + 1 >= n ? (wrap ? 0 : n - 1) : i0 + 1;
    L[i] = srcL[i0] * (1 - fr) + srcL[i1] * fr;
    R[i] = srcR[i0] * (1 - fr) + srcR[i1] * fr;
  }
}

/** 테이프 정지: startSec 부터 durSec 동안 재생 속도가 1 → 0 으로 떨어진다(길이 유지, 끝은 무음). */
export function tapeStop(out, startSec, durSec, sr) {
  const { L, R, n } = out;
  const s0 = Math.round(startSec * sr);
  const srcL = L.slice();
  const srcR = R.slice();
  const dN = Math.max(1, Math.round(durSec * sr));
  let pos = s0;
  for (let i = s0; i < n; i++) {
    const t = (i - s0) / dN;
    if (t >= 1) { L[i] = 0; R[i] = 0; continue; }
    const speed = (1 - t) ** 2;
    pos += speed;
    const i0 = Math.floor(pos);
    const fr = pos - i0;
    const a = Math.min(n - 1, i0);
    const b = Math.min(n - 1, i0 + 1);
    const g = 1 - t ** 3;
    L[i] = (srcL[a] * (1 - fr) + srcL[b] * fr) * g;
    R[i] = (srcR[a] * (1 - fr) + srcR[b] * fr) * g;
  }
}

/** 부드러운 리미터: |x| ≤ knee 는 그대로, 그 위는 1 에 점근. */
export function softLimit(x, knee = 0.8, ceil = 0.97) {
  const a = Math.abs(x);
  if (a <= knee) return x;
  const y = knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee));
  return x < 0 ? -y : y;
}

export function peakOf(...bufs) {
  let m = 0;
  for (const b of bufs) for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  return m;
}

export function rmsOf(...bufs) {
  let s = 0, c = 0;
  for (const b of bufs) { for (let i = 0; i < b.length; i++) s += b[i] * b[i]; c += b.length; }
  return Math.sqrt(s / Math.max(1, c));
}

/** 여러 스템을 같은 비율로 정규화한다(합산 RMS 목표, 피크 상한) 후 소프트 리밋. */
export function masterStems(stems, { targetRms = 0.16, peakCap = 1.6 } = {}) {
  const n = stems[0].L.length;
  const mixL = new Float32Array(n);
  const mixR = new Float32Array(n);
  for (const s of stems) for (let i = 0; i < n; i++) { mixL[i] += s.L[i]; mixR[i] += s.R[i]; }
  const rms = rmsOf(mixL, mixR) || 1e-9;
  const peak = peakOf(mixL, mixR) || 1e-9;
  const g = Math.min(targetRms / rms, peakCap / peak);
  for (const s of stems) for (let i = 0; i < n; i++) { s.L[i] = softLimit(s.L[i] * g); s.R[i] = softLimit(s.R[i] * g); }
  return g;
}
