// INTRO2 「칠라스 아트 풍」 저화질 룩 파라미터(순수). lofi(f) = timeline.lofi.default × tracks['lofi.env'](f).
// 강도 → 고정 단계(내부 해상도·정점 스냅·색 깊이)와 연속 성분(그레인·스캔라인·안개·거친 텍스처). 식은 schema.md §5.6.
// 파이썬 판: tools/intro3d/frame_metrics.py lofi_at() — 둘 다 이 규칙을 따른다.
import { evalTrack } from './timeline.js';

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export function lofiLevel(tl, f) {
  const L = tl.lofi;
  if (!L || !tl.tracks['lofi.env']) return 0;
  return Math.min(Math.max(L.default * evalTrack(tl.tracks['lofi.env'], f), 0), 1);
}

// INTRO2B 전역 저해상도(lofi.global, height 0 = 끔): 전 프레임을 내부 (16/9·height)×height 에 무 AA(슈퍼샘플 1×·MSAA 0·최근접)로
// 그려 정수배 최근접 확대 — 카메라가 움직이면 어느 면이 어느 내부 픽셀에 걸리는지가 바뀌어 윤곽이 크롤한다.
// 프레임별 lofi 단계가 더 낮은 해상도면 그쪽을 쓰고(더 거친 쪽 우선), 색 깊이는 global.bits 와 프레임 단계 중 거친 쪽.
export function globalLofi(L, outH) {
  const g = L && L.global;
  if (!g || !(g.height > 0)) return null;
  if (outH % g.height !== 0) throw new Error(`lofi.global.height ${g.height} 는 출력 높이 ${outH} 의 약수여야 한다(정수 배율)`);
  return g;
}

// INTRO3C 전역 높이 트랙 lofi.globalHeight(step, 1080 기준 높이 — C7 135→180→216→270→360, 콘티 A안). 값 0 = 끔.
// 출력 높이의 약수가 아니면(540p 러프의 216·360) 그 높이 이상인 가장 작은 약수로 올린다(더 거칠어지지 않게). 1080p·4K 는 그대로.
export function globalHeightAt(tl, f, outH) {
  const t = tl.tracks && tl.tracks['lofi.globalHeight'];
  if (!t) return null;
  const h = evalTrack(t, f);
  if (!(h > 0)) return 0;
  for (let d = Math.round(h); d <= outH; d++) if (outH % d === 0) return d;
  return outH;
}

function applyGlobal(L, res, outW, outH, hOverride = null) {
  let g = hOverride === 0 ? null : globalLofi(L, outH);
  if (g && hOverride) g = { ...g, height: hOverride };
  if (!g) return;
  if (res.ih > g.height) {
    res.ih = g.height; res.iw = Math.round(g.height * outW / outH); res.k = outH / g.height;
  }
  // 스냅 격자는 snapMinGrid(기본 640 = INTRO2 검증 격자)보다 거칠어지지 않게: 240 격자 스냅은 큰 면의 보간 깊이를
  // 수 cm 기울여 room_shell 받침면(벽 뒤 4 mm)과 z-fighting(INTRO2B v3 f60 왼벽 얼룩). 크롤은 래스터 해상도에서 나온다.
  const sp = g.snapPx ?? L.snapPx;
  if (sp > 0) {
    const gw = Math.max(res.iw / sp, g.snapMinGrid || 0);
    res.snap = [gw, gw * res.ih / res.iw];
  } else res.snap = null;
  res.aa = g.aa === true;
  res.global = true;
  if (g.bits > 0) {
    const lv = (1 << g.bits) - 1;
    if (!res.quant || lv < res.levels) res.levels = lv;
    res.quant = 1;
  }
  res.dither = g.dither === false ? 0 : 1;
}

// outW·outH: 출력 해상도. 반환 internal = 내부 렌더 해상도(정수 배율 k 로 최근접 확대)
export function lofiAt(tl, f, outW, outH) {
  const L = tl.lofi, v = lofiLevel(tl, f);
  const res = { lofi: v, k: 1, iw: outW, ih: outH, snap: null, levels: 0, quant: 0, grain: 0, scan: 0, fogK: 0, texK: 0 };
  const gh = L ? globalHeightAt(tl, f, outH) : null;
  if (!L || v <= 1e-4) { if (L) applyGlobal(L, res, outW, outH, gh); return res; }
  // ① 내부 해상도: 1080 기준 높이 단계 → 출력 배율 k(정수). 예 0.55 → 360(1080p 에서 ×3, 4K 에서 ×6 = 720 내부)
  //    내부 해상도는 출력과 무관하게 고정(4K 판도 같은 640×360 그림을 ×6) — 출력 높이가 단계 높이의 정수배여야 한다
  const st = L.steps.find((s) => v >= s.min - 1e-9);
  if (st && outH % st.height === 0) {
    res.ih = st.height; res.iw = Math.round(st.height * outW / outH); res.k = outH / st.height;
    // ② 정점 스냅: 내부 픽셀 snapPx 칸(NDC 격자 = 내부 해상도 / snapPx)
    res.snap = [res.iw / L.snapPx, res.ih / L.snapPx];
  }
  // ③ 색 깊이(ordered dither + 양자화): 단계
  const b = L.bits.find((s) => v >= s.min - 1e-9);
  if (b) { res.levels = (1 << b.bits) - 1; res.quant = 1; }
  applyGlobal(L, res, outW, outH, gh);
  // ④ 연속 성분(lofi 에 비례, 상한 = timeline 값)
  const r = smooth(0, L.default, v);                     // 기본값에서 1, 0 에서 0
  res.grain = L.grainMax * v;                             // 0..1 색 단위 진폭(±grain/2)
  res.scan = res.k > 1 ? L.scanMax * v : 0;
  res.fogK = L.fog.max * r;
  res.texK = L.tex.amp * r;
  return res;
}
