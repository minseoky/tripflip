// 계약 §16.4 — 에셋 매니페스트 해석과 절차 플레이스홀더. DOM 접근은 함수 안에서만(§0.2).
import { fnv1a32 } from '../shared/rng.js';

const DEFAULT_PALETTE = ['#1b1b2f', '#ffe34d'];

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

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawPlaceholder(spec) {
  const w = Math.max(1, spec.w | 0);
  const h = Math.max(1, spec.h | 0);
  const canvas = makeCanvas(w, h);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = spec.bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = spec.fg;
  g.fillRect(0, 0, w, 1);
  g.fillRect(0, h - 1, w, 1);
  g.fillRect(0, 0, 1, h);
  g.fillRect(w - 1, 0, 1, h);
  g.font = `${Math.max(8, Math.floor(Math.min(w, h) / 2))}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(spec.label, w / 2, h / 2);
  return canvas;
}

// filter: 없음(전부) | 함수(asset → bool) | kind 문자열 | kind 배열
function toPredicate(filter) {
  if (!filter) return () => true;
  if (typeof filter === 'function') return filter;
  const kinds = Array.isArray(filter) ? filter : [filter];
  return (a) => kinds.includes(a.kind);
}

export function createAssets(manifest, { baseUrl = '/', loadImage } = {}) {
  const palette = manifest.palette ?? [];
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));
  const images = new Map(); // id → 로드된 이미지
  const placeholders = new Map(); // id → 그려둔 플레이스홀더(지연 생성)
  const failed = new Set();

  function placeholderFor(id) {
    let p = placeholders.get(id);
    if (!p) {
      const asset = byId.get(id) ?? { id, w: 16, h: 16 };
      p = drawPlaceholder(placeholderSpec(asset, palette));
      placeholders.set(id, p);
    }
    return p;
  }

  async function loadOne(asset) {
    try {
      images.set(asset.id, await loadImage(baseUrl.replace(/\/$/, '') + '/' + asset.file.replace(/^\//, '')));
      failed.delete(asset.id);
      return true;
    } catch {
      failed.add(asset.id);
      return false;
    }
  }

  async function load(filter) {
    const targets = manifest.assets.filter(toPredicate(filter));
    const loaded = [];
    const missing = [];
    await Promise.all(
      targets.map(async (asset) => {
        // pending = 아트 미납(파일 없음): 요청하지 않고 곧바로 절차적 폴백 — 404 콘솔 오류를 만들지 않는다
        const ok = asset.file && !asset.pending ? await loadOne(asset) : false;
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
  };
}
