// FX55: 카드가 유물 줄 칸으로 날아 들어가는 연출 모델(순수). 그리기는 호출 쪽이 `flyPose` 결과로 한다.
// 일반: 살짝 들썩 → 호 곡선으로 이동하며 작아짐 → 도착 칸 반짝(flash). reduceFx: 제자리 페이드 → 도착 칸 반짝.
export const FLY = Object.freeze({ lift: 6, move: 32, reduce: 10, flash: 14, minScale: 0.12, arc: 36 });

/** 카드가 사라질 때까지(도착 반짝 제외) 걸리는 틱. */
export const flyTicks = (reduceFx = false) => (reduceFx ? FLY.reduce : FLY.lift + FLY.move);

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * t 틱째 자세. from = 카드 사각형, to = 도착 지점 {x,y}(칸 중심).
 * 반환 { x, y, scale, alpha, done, flash } — x,y = 카드 중심, flash = 도착 칸 반짝 강도 0~1(도착 뒤 FLY.flash 틱).
 */
export function flyPose({ from, to, t, reduceFx = false }) {
  const cx = from.x + (from.w >> 1);
  const cy = from.y + (from.h >> 1);
  const end = flyTicks(reduceFx);
  const flash = t >= end && t < end + FLY.flash ? 1 - (t - end) / FLY.flash : 0;
  if (reduceFx) return { x: cx, y: cy, scale: 1, alpha: clamp01(1 - t / FLY.reduce), done: t >= end, flash };
  const u = clamp01((t - FLY.lift) / FLY.move);
  const e = u * u;
  return {
    x: cx + (to.x - cx) * e,
    y: cy + (to.y - cy) * e - (u >= 1 ? 0 : Math.sin(u * Math.PI) * FLY.arc),
    scale: 1 + (FLY.minScale - 1) * e,
    alpha: u > 0.85 ? clamp01(1 - (u - 0.85) / 0.15 * 0.5) : 1,
    done: t >= end,
    flash,
  };
}
