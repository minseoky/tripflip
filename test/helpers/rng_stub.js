// 난수 스텁 (계약서 §19). src 를 import 하지 않는다 — mulberry32 는 RULES §6.5 와 같은 식을 여기 따로 둔다.

function exhausted(n) {
  const e = new Error(`scriptedRng: 값이 떨어졌다(${n}개 사용)`);
  e.code = 'RNG_EXHAUSTED';
  return e;
}

function empty(msg) {
  const e = new Error(msg);
  e.code = 'EMPTY';
  return e;
}

// next() 하나로 계약서 §3 의 Rng 메서드를 전부 만든다(같은 수식).
function withMethods(core) {
  const rng = {
    next: core.next,
    pct() {
      return Math.floor(rng.next() * 100);
    },
    int(min, max) {
      return min + Math.floor(rng.next() * (max - min + 1));
    },
    pick(arr) {
      if (!arr || arr.length === 0) throw empty('pick: 빈 배열');
      return arr[Math.floor(rng.next() * arr.length)];
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let k = a.length - 1; k >= 1; k--) {
        const j = Math.floor(rng.next() * (k + 1));
        const t = a[k];
        a[k] = a[j];
        a[j] = t;
      }
      return a;
    },
    chance(p) {
      return rng.next() < p;
    },
    weighted(weights) {
      const ws = weights.map((w) => (w > 0 ? w : 0));
      const total = ws.reduce((s, w) => s + w, 0);
      if (!(total > 0)) throw empty('weighted: 가중치 합 0');
      const r = rng.next() * total;
      let acc = 0;
      for (let k = 0; k < ws.length; k++) {
        acc += ws[k];
        if (acc > r) return k;
      }
      return ws.length - 1;
    },
    getState: core.getState,
    setState: core.setState,
  };
  Object.defineProperty(rng, 'used', { get: core.getState, enumerable: false });
  return rng;
}

// 미리 정한 [0,1) 값을 차례로 내는 가짜 Rng. 상태 = 사용한 값 개수.
export function scriptedRng(values) {
  if (!Array.isArray(values)) throw new TypeError('values 는 배열이어야 한다');
  let i = 0;
  return withMethods({
    next() {
      if (i >= values.length) throw exhausted(values.length);
      return values[i++];
    },
    getState: () => i,
    setState(s) {
      i = s;
    },
  });
}

// pct() 가 정확히 주어진 정수 퍼센트(0~99)를 차례로 내는 Rng. next() = (p + 0.5) / 100.
export function pctRng(percents) {
  for (const p of percents) {
    if (!Number.isInteger(p) || p < 0 || p > 99) throw new RangeError(`pctRng: 0~99 정수가 아니다: ${p}`);
  }
  return scriptedRng(percents.map((p) => (p + 0.5) / 100));
}

// mulberry32 1스텝(src/shared/rng.js 의 mulberry32Step 과 같은 식).
export function mulberryNext(state) {
  let a = state | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: a >>> 0 };
}

// 실제 mulberry32 상태 중, 다음 next() 값들의 floor(×100) 이 percents 와 차례로 같은 첫 상태를 찾는다.
// 전투 상태의 rng.toss / rng.bust 에 넣어 RULES §15 사례(E1, E17 …)를 전투 수준에서 재현한다.
export function rngStateFor(percents, { start = 0, limit = 5e6 } = {}) {
  if (!Array.isArray(percents) || percents.length === 0) throw new TypeError('percents 는 비어 있지 않은 배열');
  for (let k = 0; k < limit; k++) {
    const s0 = (start + k) >>> 0;
    let s = s0;
    let ok = true;
    for (const p of percents) {
      const r = mulberryNext(s);
      if (Math.floor(r.value * 100) !== p) {
        ok = false;
        break;
      }
      s = r.state;
    }
    if (ok) return s0;
  }
  const e = new Error(`rngStateFor: ${limit} 회 안에 [${percents}] 를 내는 상태가 없다`);
  e.code = 'NOT_FOUND';
  throw e;
}
