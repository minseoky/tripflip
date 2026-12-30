// FX60: 체력·방어도 막대 색·길이 모델(순수). 팔레트 인덱스만 돌려주고 그리기는 stage.js.
export const HP_GHOST = 22;   // orange_1 — 깎인 부분(잔상) 어두운 붉은색
export const HP_FLOOR = 2;    // indigo — 이미 빈 바닥
export const BLOCK_BAND = 13; // cyan_3 — 방어도 띠(체력 채움색과 겹치지 않는 하늘색)
export const BLOCK_CAP = 14;  // cyan_4 — 최대 체력 이상일 때 끝 넘침 표시

/** 채움 색(팔레트 인덱스)과 위험 여부. 적=주황 계열, 플레이어=초록→노랑→주황. */
export function hpFill(side, frac) {
  const danger = frac <= 0.3;
  if (side === 'enemy') return { idx: danger ? 23 : 24, danger };
  return { idx: danger ? 24 : frac <= 0.5 ? 27 : 16, danger };
}

/** 방어도 띠 비율 = min(1, block / maxHp). 0 이하면 0. */
export const blockFrac = (block, maxHp) => (block > 0 ? Math.min(1, block / Math.max(1, maxHp)) : 0);

/** 띠 픽셀 길이(방어도가 있으면 최소 1px)와 넘침 여부(방어도 ≥ 최대 체력). */
export function blockBand(block, maxHp, w) {
  const f = blockFrac(block, maxHp);
  return { len: f > 0 ? Math.max(1, Math.round(w * f)) : 0, over: block > 0 && block >= Math.max(1, maxHp) };
}

/** 방어도 띠 트윈 한 걸음(비율). 약 8프레임(≈130ms)에 도달, reduce 면 즉시. */
export function stepBand(shown, target, reduce) {
  if (reduce) return target;
  const d = target - shown;
  return Math.abs(d) < 0.01 ? target : shown + Math.sign(d) * Math.max(0.01, Math.abs(d) / 3);
}

/**
 * FX63: 묶음 비트의 체력 막대 보간 한 걸음. anim = { t, dur, shown, ghost }(시작 시점 값), 같은 dur 이면 모든 막대가 같은 틱에 출발해 같은 틱에 도착한다.
 * 채움(shown)은 ease-out, 잔상(ghost)은 1.6배 길이로 선형 — 잔상이 채움 뒤를 따라온다. 반환 { shown, ghost, done }.
 */
export function hpBeatStep(anim, targetHp, targetFrac) {
  anim.t += 1;
  const x = Math.min(1, anim.t / Math.max(1, anim.dur));
  const g = Math.min(1, anim.t / Math.max(1, anim.dur * 1.6));
  const v = anim.shown + (targetHp - anim.shown) * (1 - (1 - x) * (1 - x));
  const shown = x >= 1 ? targetHp : targetHp < anim.shown ? Math.ceil(v) : Math.floor(v); // 목표 직전엔 닿지 않게 방향별로 올림/내림 — 도착 틱이 막대마다 어긋나지 않는다
  const ghost = g >= 1 ? targetFrac : anim.ghost + (targetFrac - anim.ghost) * g;
  return { shown, ghost, done: g >= 1 };
}

/**
 * FX72: 적 머리 위 요소(막대·HP 숫자·방어 숫자/방패·의도 칩)의 사각형 모델. stage.js 가 이 값으로 그린다.
 * 1~2마리 = FX60 배치(HP 막대 오른쪽, 방패+숫자 왼쪽). 3마리(막 폭 48·중심 간격 96)는 HP 숫자를 막대 위 중앙으로 올리고
 * 방어 숫자만 막대 왼쪽에 두며 칩을 한 줄 위로 올려, 이웃 적 요소와 닿지 않게 한다. legacy=true 면 FX72 이전 3마리 배치(감사 before 용).
 */
export const OVERHEAD_TXT_H = 10; // sm 글꼴 줄 높이
export const OVERHEAD_SCREEN_W = 636;
export const CHIP_MAX_W_3 = 84; // 3마리 칩 내용 최대 폭(박스 +8 = 92 ≤ 간격 96 − 4)
export function enemyOverheadLayout({ cx, n, boss = false, by, hpW, blockW = 0, chipW = 0, legacy = false, pitch = 0, nbHpW = hpW }) {
  const solo = n === 1;
  const bw = boss && solo ? 96 : n >= 3 ? 48 : 56;
  const bh = boss && solo ? 6 : 5;
  const three = n >= 3 && !legacy;
  const H = OVERHEAD_TXT_H;
  const hpX0 = three ? cx - (hpW >> 1) : cx + (bw >> 1) + 3;
  const sx = Math.max(0, hpX0 + hpW - OVERHEAD_SCREEN_W, three ? cx + (bw >> 1) - OVERHEAD_SCREEN_W : 0);
  const bar = { x: cx - (bw >> 1) - sx, y: by, w: bw, h: bh };
  const hp = { x: hpX0 - sx, y: three ? by - 2 - H : by - 2, w: hpW, h: H };
  let block = null;
  if (blockW > 0) {
    // 방패 아이콘은 1~2마리일 때만, 2마리는 왼쪽 이웃의 HP 숫자와 4px 이상 떨어질 때만(아니면 숫자만)
    const icoLeft = cx - (bw >> 1) - 3 - blockW - 17;
    const ico = n === 1 || (n === 2 && (legacy || !pitch || icoLeft - (cx - pitch + (bw >> 1) + 3 + nbHpW) >= 4));
    const bx = bar.x - (ico ? 3 : 2) - blockW - (ico ? 17 : 0);
    block = { x: bx, y: ico ? by - 6 : by - 2, w: blockW + (ico ? 17 : 0), h: ico ? 16 : H, ico, numX: bx + (ico ? 17 : 0) };
  }
  const iy = by - (three ? 33 : 26);
  const chip = chipW > 0 ? { x: cx - (chipW >> 1) - 4, y: iy - 3, w: chipW + 8, h: 22 } : null;
  return { bw, bh, bar, hp, block, chip, iy, sx };
}
