// FX59: 상점 칸의 「살 수 없음」 흐림을 칸별로 천천히 바꾼다(순수). 구매로 칩이 줄어도 다른 칸이 한 프레임에 확 바뀌지(새로고침처럼 보이지) 않게 한다.
// 첫 등록은 바로 그 값(입장 애니 없음), 목표가 바뀐 칸만 움직이고 나머지는 그대로다.
export const DIM_FRAMES = 12;

export function createDimTrack() {
  const cells = new Map();
  return {
    /** 칸의 목표 흐림(0~1)을 알린다. 처음이면 즉시 그 값. */
    set(key, target) {
      const c = cells.get(key);
      if (!c) { cells.set(key, { v: target, target }); return; }
      c.target = target;
    },
    /** 한 프레임. 목표가 다른 칸만 한 걸음씩 움직인다. */
    tick() {
      for (const c of cells.values()) {
        if (c.v === c.target) continue;
        const d = c.target - c.v;
        c.v = Math.abs(d) <= 1 / DIM_FRAMES ? c.target : c.v + Math.sign(d) / DIM_FRAMES;
      }
    },
    get(key) { const c = cells.get(key); return c ? c.v : 0; },
    /** 지금 움직이는 칸 키. */
    moving() { return [...cells].filter(([, c]) => c.v !== c.target).map(([k]) => k); },
  };
}
