// 사망 분해(ART_BIBLE §9.2) 순수 규칙 — tools/sprites/dissolve.py 의 마스크 규칙을 JS 로 옮긴 것. 결정론(시드), DOM 없음.

/** mulberry32 — 코스메틱 난수(게임 상태 스트림과 무관). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 픽셀별 사라지는 순서(0~1, 순위 기반이라 분포 균일). 4×4 블록 군집 0.40 + 픽셀 잡음 0.30 + 위→아래 스윕 0.30.
 * 위쪽 값이 작아 먼저 사라진다. 반환 Float32Array(w*h).
 */
export function thresholdMap(w, h, seed = 7) {
  const rnd = mulberry32(seed);
  const bw = Math.ceil(w / 4);
  const bh = Math.ceil(h / 4);
  const blocks = new Float32Array(bw * bh);
  for (let i = 0; i < blocks.length; i++) blocks[i] = rnd();
  const t = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const b = blocks[(y >> 2) * bw + (x >> 2)];
      const px = rnd();
      const sweep = h > 1 ? y / (h - 1) : 0;
      t[y * w + x] = 0.4 * b + 0.3 * px + 0.3 * sweep;
    }
  }
  const order = Array.from(t.keys()).sort((a, b) => t[a] - t[b] || a - b);
  const out = new Float32Array(w * h);
  for (let r = 0; r < order.length; r++) out[order[r]] = r / order.length;
  return out;
}

/** n 단계 마스크 중 k(0-기반)단계: 남는 픽셀 = threshold ≥ (k+1)/n. 마지막 단계는 전부 사라진다. */
export function maskAt(thresholds, k, n = 12) {
  const m = new Uint8Array(thresholds.length);
  const cut = (k + 1) / n;
  for (let i = 0; i < m.length; i++) m[i] = thresholds[i] >= cut ? 1 : 0;
  return m;
}

/**
 * 4×4 블록 파티클 목록. idx = 인덱스 PNG(255=투명), 블록 안 불투명 픽셀 ≥ 4 개면 파티클 1개(최대 w*h/16).
 * 속도 = 중심에서 바깥 0.5~2 px/틱(스프라이트 px) + 위로 −0.5, 중력 0.05, 수명 20~30틱. color = 블록 최빈 인덱스.
 */
export function makeBlocks(idx, w, h, seed = 1) {
  const rnd = mulberry32(seed);
  const out = [];
  const cx = w / 2;
  const cy = h / 2;
  for (let by = 0; by < h; by += 4) {
    for (let bx = 0; bx < w; bx += 4) {
      const counts = new Map();
      let n = 0;
      for (let y = by; y < Math.min(h, by + 4); y++) {
        for (let x = bx; x < Math.min(w, bx + 4); x++) {
          const v = idx[y * w + x];
          if (v === 255) continue;
          n++;
          counts.set(v, (counts.get(v) || 0) + 1);
        }
      }
      if (n < 4) continue;
      let best = 0;
      let bc = -1;
      for (const [v, c] of counts) if (c > bc || (c === bc && v < best)) { best = v; bc = c; }
      const dx = bx + 2 - cx;
      const dy = by + 2 - cy;
      const len = Math.hypot(dx, dy) || 1;
      const sp = 0.5 + rnd() * 1.5;
      out.push({ x: bx, y: by, color: best, vx: (dx / len) * sp, vy: (dy / len) * sp - 0.5, life: 20 + Math.floor(rnd() * 11) });
    }
  }
  return out;
}

/** 블록 파티클 한 틱 전진(제자리 수정). g = 중력. */
export function stepBlock(p, g = 0.05) {
  p.x += p.vx;
  p.y += p.vy;
  p.vy += g;
  p.life--;
  return p.life > 0;
}
