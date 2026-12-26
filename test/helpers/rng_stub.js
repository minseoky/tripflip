// 미리 정한 [0,1) 값을 차례로 내는 가짜 Rng (계약서 §3 메서드와 같은 수식). enemyai·dsl 단위 테스트용.
export function scriptedRng(values) {
  if (!Array.isArray(values)) throw new TypeError('values 는 배열이어야 한다');
  let i = 0;
  const rng = {
    next() {
      if (i >= values.length) {
        const e = new Error(`scriptedRng: 값이 떨어졌다(${values.length}개 사용)`);
        e.code = 'RNG_EXHAUSTED';
        throw e;
      }
      return values[i++];
    },
    int(min, max) {
      return min + Math.floor(rng.next() * (max - min + 1));
    },
    pick(arr) {
      if (!arr.length) {
        const e = new Error('scriptedRng.pick: 빈 배열');
        e.code = 'EMPTY';
        throw e;
      }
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
      if (total <= 0) {
        const e = new Error('scriptedRng.weighted: 가중치 합 0');
        e.code = 'EMPTY';
        throw e;
      }
      const r = rng.next() * total;
      let acc = 0;
      for (let k = 0; k < ws.length; k++) {
        acc += ws[k];
        if (acc > r) return k;
      }
      return ws.length - 1;
    },
    // 상태 = 지금까지 사용한 값의 개수
    getState() {
      return i;
    },
    setState(s) {
      i = s;
    },
    get used() {
      return i;
    },
  };
  return rng;
}
