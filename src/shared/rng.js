// 시드 PRNG — RULES §11 (mulberry32 + fnv1a32 스트림), 계약 §3.
// 순수 모듈: Math.random·Date.now 사용 금지(계약 §0.2).

const STREAM_NAMES = ['map', 'combat', 'rewards', 'shop', 'events'];

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

// RULES §11.2: 코드 포인트 단위 FNV-1a.
export function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function deriveSeed(runSeed, stream) {
  return fnv1a32(String(runSeed) + '|' + stream);
}

// cosmetic 은 게임 상태에 영향 없으므로 제외(계약 §3).
export function createStreams(runSeed) {
  const out = {};
  for (const name of STREAM_NAMES) out[name] = deriveSeed(runSeed, name);
  return out;
}

// RULES §11.1: 상태 하나로 1스텝.
export function mulberry32Step(state) {
  let a = state | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: a >>> 0 };
}

export function createRng(seedOrState) {
  if (!Number.isInteger(seedOrState)) throw err('BAD_ARG', 'createRng: 정수 시드가 필요하다');
  let a = seedOrState >>> 0;

  const next = () => {
    const r = mulberry32Step(a);
    a = r.state;
    return r.value;
  };

  const isInt = Number.isInteger;
  return {
    next,
    int(min, max) {
      if (!isInt(min) || !isInt(max) || min > max) throw err('BAD_ARG', 'int: 잘못된 범위');
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(arr) {
      if (!arr || arr.length === 0) throw err('EMPTY', 'pick: 빈 배열');
      return arr[Math.floor(next() * arr.length)];
    },
    // RULES §4.3 Fisher–Yates. 입력 불변.
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i >= 1; i--) {
        const j = Math.floor(next() * (i + 1));
        const t = out[i];
        out[i] = out[j];
        out[j] = t;
      }
      return out;
    },
    chance(p) {
      return next() < p;
    },
    weighted(weights) {
      const ws = weights.map((w) => (w > 0 ? w : 0));
      const total = ws.reduce((s, w) => s + w, 0);
      if (!(total > 0)) throw err('EMPTY', 'weighted: 가중치 합이 0');
      const r = next() * total;
      let acc = 0;
      for (let i = 0; i < ws.length; i++) {
        acc += ws[i];
        if (acc > r) return i;
      }
      return ws.length - 1;
    },
    getState: () => a >>> 0,
    setState(s) {
      a = s >>> 0;
    },
  };
}
