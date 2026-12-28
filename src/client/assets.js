// 계약 §16.4 — 에셋 매니페스트 해석과 절차 플레이스홀더. DOM 접근은 함수 안에서만(§0.2).
// ART1: 폴백은 알파벳 사각형이 아니라 종류별 공용 실루엣. 로드는 동시 요청 수 제한 + 우선순위 큐 + 개별 타임아웃 + 백오프 재시도.
import { fnv1a32 } from '../shared/rng.js';

const DEFAULT_PALETTE = ['#1b1b2f', '#ffe34d'];
const NEON = [9, 13, 17, 20, 24, 27]; // trip32 네온 6색(ART_BIBLE §2.3)

export function placeholderSpec(asset, palette) {
  const pal = palette && palette.length ? palette : DEFAULT_PALETTE;
  const h32 = fnv1a32(asset.id);
  const bgIdx = h32 % pal.length;
  let fgIdx = (h32 >>> 8) % pal.length;
  if (fgIdx === bgIdx) fgIdx = (fgIdx + 1) % pal.length;
  const afterUnderscore = asset.id.split('_').slice(1).join('_');
  const first = [...afterUnderscore][0] ?? [...asset.id][0] ?? '?';
  return { w: asset.w, h: asset.h, bg: pal[bgIdx], fg: pal[fgIdx], label: first.toUpperCase() };
}

const KIND_BY_PREFIX = { alien: 'creature', boss: 'creature', species: 'creature', portrait: 'creature', relic: 'relic', event: 'event', consum: 'potion', coin: 'coin', icon: 'icon', ui: 'icon', fx: 'icon', logo: 'icon', bg: 'bg' };
/** 에셋 ID(+kind)로 실루엣 종류를 고른다: creature | relic | event | potion | coin | icon | bg. */
export function silhouetteKind(asset) {
  const pre = String(asset.id).split('_')[0];
  return KIND_BY_PREFIX[asset.kind] || KIND_BY_PREFIX[pre] || 'icon';
}

// 색 키 → 팔레트 인덱스(trip32). 팔레트가 32색이 아니면 spec 색으로 대체한다.
const COL = { dark: 1, body: 3, body2: 4, rim: 20, hi: 21, ink: 0, eye: 31, pupil: 0 };

/**
 * 실루엣을 사각형 목록으로 만든다: [x, y, w, h, colorKey] (colorKey = COL 키 또는 'accent').
 * 순수 함수 — 캔버스 없이 테스트한다. 모든 사각형은 [0,w]×[0,h] 안.
 */
export function placeholderOps(kind, w, h, seed = 0) {
  w = Math.max(1, w | 0);
  h = Math.max(1, h | 0);
  const ops = [];
  const R = (x, y, rw, rh, c) => {
    x = Math.round(x); y = Math.round(y); rw = Math.round(rw); rh = Math.round(rh);
    const x0 = Math.max(0, x); const y0 = Math.max(0, y);
    const x1 = Math.min(w, x + rw); const y1 = Math.min(h, y + rh);
    if (x1 > x0 && y1 > y0) ops.push([x0, y0, x1 - x0, y1 - y0, c]);
  };
  // 채운 원/타원(행 단위)
  const ellipse = (cx, cy, rx, ry, c) => {
    for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
      const t = ry ? y / ry : 0;
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      R(cx - half, cy + y, half * 2 + 1, 1, c);
    }
  };
  const m = Math.min(w, h);
  if (kind === 'bg') {
    const bands = 6;
    for (let i = 0; i < bands; i++) R(0, (h * i) / bands, w, h / bands + 1, i % 2 ? 'body' : 'dark');
    R(0, h * 0.62, w, 2, 'accent');
  } else if (kind === 'relic' || kind === 'coin') {
    const cx = (w - 1) / 2; const cy = (h - 1) / 2;
    if (kind === 'coin') {
      ellipse(cx, cy, m * 0.45, m * 0.45, 'rim');
      ellipse(cx, cy, m * 0.45 - 1.5, m * 0.45 - 1.5, 'body2');
      R(cx - 1, cy - m * 0.2, 3, m * 0.4, 'accent');
    } else {
      // 마름모 보석 + 하이라이트
      const r = m * 0.46;
      for (let y = -Math.floor(r); y <= Math.floor(r); y++) {
        const half = Math.round(r - Math.abs(y));
        R(cx - half, cy + y, half * 2 + 1, 1, 'rim');
        if (half > 1) R(cx - half + 1, cy + y, half * 2 - 1, 1, y < 0 ? 'body2' : 'body');
      }
      R(cx - 1, cy - r * 0.55, 2, 2, 'hi');
      R(cx, cy - 1, 2, 2, 'accent');
    }
  } else if (kind === 'potion') {
    const cx = w / 2;
    R(cx - m * 0.12, h * 0.1, m * 0.24, h * 0.2, 'rim');
    R(cx - m * 0.18, h * 0.08, m * 0.36, 2, 'hi');
    ellipse(cx - 0.5, h * 0.62, m * 0.36, m * 0.32, 'rim');
    ellipse(cx - 0.5, h * 0.66, m * 0.3, m * 0.26, 'body2');
    R(cx - m * 0.22, h * 0.66, m * 0.44, m * 0.14, 'accent');
  } else if (kind === 'event') {
    // 포털 문 장면: 프레임 + 안쪽 소용돌이 + 가운데 눈
    R(0, 0, w, h, 'dark');
    for (let i = 0; i < 4; i++) R(w * (0.12 + i * 0.07), h * (0.1 + i * 0.07), w * (0.76 - i * 0.14), h * (0.8 - i * 0.14), i % 2 ? 'body' : 'body2');
    R(w * 0.12, h * 0.1, w * 0.76, 2, 'rim');
    R(w * 0.12, h * 0.1, 2, h * 0.8, 'rim');
    R(w * 0.88 - 2, h * 0.1, 2, h * 0.8, 'rim');
    const cx = w / 2; const cy = h * 0.5;
    ellipse(cx, cy, w * 0.14, h * 0.1, 'eye');
    ellipse(cx, cy, w * 0.05, h * 0.1, 'accent');
    R(0, h * 0.9, w, h * 0.1, 'body');
  } else if (kind === 'creature') {
    // 공용 외계인: 둥근 몸 + 눈 둘 + 안테나 + 바닥 그림자
    const cx = w / 2;
    const bodyR = m * 0.3;
    const cy = h * 0.56;
    R(cx - bodyR * 0.9, h * 0.9, bodyR * 1.8, 2, 'dark');
    ellipse(cx, cy, bodyR + 1, bodyR + 1, 'rim');
    ellipse(cx, cy, bodyR, bodyR, 'body2');
    ellipse(cx, cy + bodyR * 0.35, bodyR * 0.8, bodyR * 0.55, 'body');
    const ey = cy - bodyR * 0.25;
    const ex = bodyR * 0.42;
    ellipse(cx - ex, ey, Math.max(1, m * 0.07), Math.max(1, m * 0.09), 'eye');
    ellipse(cx + ex, ey, Math.max(1, m * 0.07), Math.max(1, m * 0.09), 'eye');
    R(cx - ex, ey, 1 + (m > 24), 2, 'pupil');
    R(cx + ex, ey, 1 + (m > 24), 2, 'pupil');
    R(cx - 1, cy - bodyR - m * 0.2, 2, m * 0.2, 'rim');
    R(cx - 2, cy - bodyR - m * 0.26, 4, 3, 'accent');
  } else {
    // 아이콘·UI: 둥근 모서리 플레이트 + 가운데 점
    R(1, 0, w - 2, h, 'rim');
    R(0, 1, w, h - 2, 'rim');
    R(2, 1, w - 4, h - 2, 'body');
    R(1, 2, w - 2, h - 4, 'body');
    R((w - 1) / 2 - 1, (h - 1) / 2 - 1, 3, 3, 'accent');
  }
  void seed;
  return ops;
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawPlaceholder(spec, asset, palette) {
  const w = Math.max(1, spec.w | 0);
  const h = Math.max(1, spec.h | 0);
  const canvas = makeCanvas(w, h);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const full = palette && palette.length >= 32;
  const neon = full ? palette[NEON[fnv1a32(asset.id) % NEON.length]] : spec.fg;
  const color = (key) => {
    if (key === 'accent') return neon;
    if (!full) return key === 'dark' || key === 'ink' || key === 'pupil' ? spec.bg : spec.fg;
    return palette[COL[key]];
  };
  for (const [x, y, rw, rh, c] of placeholderOps(silhouetteKind(asset), w, h, 0)) {
    g.fillStyle = color(c);
    g.fillRect(x, y, rw, rh);
  }
  return canvas;
}

// filter: 없음(전부) | 함수(asset → bool) | kind 문자열 | kind 배열
function toPredicate(filter) {
  if (!filter) return () => true;
  if (typeof filter === 'function') return filter;
  const kinds = Array.isArray(filter) ? filter : [filter];
  return (a) => kinds.includes(a.kind);
}

/**
 * opts: baseUrl, loadImage(url) → Promise<image>,
 *   timeoutMs(8000) — 요청 하나가 이 시간 안에 안 끝나면 실패 처리하고 다음으로(load() 가 한 에셋 때문에 멈추지 않는다),
 *   maxConcurrent(32) — 동시 요청 상한(급한 요청이 수백 개 뒤로 밀리지 않게. 너무 낮으면 다음 요청을 JS 가 시작해야 해서 메인 스레드가 바쁠 때 처리량이 떨어진다),
 *   retries(2)·retryDelayMs(1500) — 실패한 에셋은 백오프(1.5s, 3s…)로 뒤에서 다시 받아 오면 get() 이 자동으로 실물을 준다,
 *   onChange(id) — 늦게라도 로드에 성공했을 때, timers — 테스트용 { set, clear }.
 */
export function createAssets(manifest, { baseUrl = '/', loadImage, timeoutMs = 8000, maxConcurrent = 32, retries = 2, retryDelayMs = 1500, onChange = null, timers = null } = {}) {
  const palette = manifest.palette ?? [];
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));
  const images = new Map(); // id → 로드된 이미지
  const placeholders = new Map(); // id → 그려둔 플레이스홀더(지연 생성)
  const failed = new Set();
  const inflight = new Map(); // id → job
  const queue = []; // 대기 job
  const st = { requested: 0, loaded: 0, failed: 0, timedOut: 0, retried: 0 };
  const setT = timers ? timers.set : (f, ms) => setTimeout(f, ms);
  const clearT = timers ? timers.clear : (t) => clearTimeout(t);
  let active = 0;

  function placeholderFor(id) {
    let p = placeholders.get(id);
    if (!p) {
      const asset = byId.get(id) ?? { id, w: 16, h: 16 };
      p = drawPlaceholder(placeholderSpec(asset, palette), asset, palette);
      placeholders.set(id, p);
    }
    return p;
  }

  const urlOf = (asset) => baseUrl.replace(/\/$/, '') + '/' + asset.file.replace(/^\//, '');

  function attempt(asset) {
    st.requested++;
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok, img) => {
        if (done) return;
        done = true;
        clearT(timer);
        if (ok) { images.set(asset.id, img); failed.delete(asset.id); st.loaded++; } else { failed.add(asset.id); st.failed++; }
        resolve(ok);
      };
      const timer = setT(() => { st.timedOut++; finish(false); }, timeoutMs);
      let p;
      try { p = Promise.resolve(loadImage(urlOf(asset))); } catch (e) { p = Promise.reject(e); }
      p.then((img) => {
        if (done) { // 타임아웃 뒤에 늦게 도착 — 그래도 쓴다(자동 갱신)
          if (!images.has(asset.id)) { images.set(asset.id, img); failed.delete(asset.id); st.loaded++; if (onChange) onChange(asset.id); }
          return;
        }
        finish(true, img);
      }, () => finish(false));
    });
  }

  function pump() {
    while (active < maxConcurrent && queue.length) {
      let bi = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i].prio > queue[bi].prio) bi = i;
      const job = queue.splice(bi, 1)[0];
      active++;
      job.started = true;
      attempt(job.asset).then((ok) => {
        active--;
        if (!ok && job.tries < retries && !images.has(job.asset.id)) {
          // 백오프 재시도: 이번 load() 는 기다리지 않고(폴백으로 계속 진행), 뒤에서 낮은 우선순위로
          const delay = retryDelayMs * 2 ** job.tries;
          setT(() => { st.retried++; enqueue(job.asset, -1, job.tries + 1, true); }, delay);
        }
        job.resolve(ok);
        pump();
      });
    }
  }

  function enqueue(asset, prio, tries = 0, retry = false) {
    let job = inflight.get(asset.id);
    if (job) {
      if (prio > job.prio) job.prio = prio; // 이미 대기 중이면 우선순위만 올린다
      return job.promise;
    }
    job = { asset, prio, tries, started: false, resolve: null, promise: null };
    job.promise = new Promise((r) => { job.resolve = r; });
    inflight.set(asset.id, job);
    job.promise.then((ok) => {
      inflight.delete(asset.id);
      if (ok && retry && onChange) onChange(asset.id);
    });
    queue.push(job);
    pump();
    return job.promise;
  }

  /** prio: 클수록 먼저(기본 0). 이미 받은 에셋은 다시 요청하지 않는다. */
  async function load(filter, { priority = 0 } = {}) {
    const targets = manifest.assets.filter(toPredicate(filter));
    const loaded = [];
    const missing = [];
    await Promise.all(
      targets.map(async (asset) => {
        // pending = 아트 미납(파일 없음): 요청하지 않고 곧바로 절차적 폴백 — 404 콘솔 오류를 만들지 않는다
        if (!asset.file || asset.pending) { missing.push(asset.id); return; }
        const ok = images.has(asset.id) ? true : await enqueue(asset, priority);
        (ok ? loaded : missing).push(asset.id);
      }),
    );
    return { loaded, placeholders: missing };
  }

  return {
    load,
    get: (id) => images.get(id) ?? placeholderFor(id),
    has: (id) => byId.has(id),
    status: (id) => (images.has(id) ? 'loaded' : byId.has(id) ? 'placeholder' : 'missing'),
    stats: () => ({ ...st, queued: queue.length, active, failedNow: failed.size }),
    /** 아직 받는 중이거나 대기 중인 에셋 수(진행 표시·테스트용). */
    busy: () => inflight.size,
  };
}
