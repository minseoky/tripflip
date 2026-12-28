// UI 레이어(겹침 순서) 규약. 숫자가 클수록 위(나중에 그림).
// 씬은 render 안에서 임의 순서로 그리지 않고 layers.add(Z.X, fn) 으로 등록 → 프레임 끝에서 flush(g) 가 계층 순서대로 실행한다.
// 같은 계층은 등록 순서 유지. 디버그 훅(window.__tf.layerLog)은 tools/layer_audit.py 가 읽는다.
export const Z = Object.freeze({
  WORLD: 0, // 적·플레이어·판·손패
  HUD: 10,
  TRAY: 20, // 유물 트레이
  HINT_LINE: 30, // 노란 안내 한 줄·"코인을 던지세요"·정산 안내·원인 말풍선·플로팅 숫자
  BANNER: 40, // 턴/터짐/결과 배너
  EXPLAIN_CARD: 50,
  TOOLTIP: 60, // 코인/유물/상태/키워드 패널 — 모달이 없을 때 항상 일반 UI 위
  TUTORIAL_SPOT: 70,
  MODAL: 80, // 확인 창·선택 팝업(모달 안의 툴팁은 모달 자신의 것)
  SYSTEM_TOAST: 90,
});

export const LAYER_NAMES = Object.freeze(Object.fromEntries(Object.entries(Z).map(([k, v]) => [v, k])));

/** 계층 상수 a 가 b 보다 위(나중에 그려져야)인가. */
export const isAbove = (a, b) => a > b;

/** 이번 프레임에 등록된 {layer, id, fn} 을 안정 정렬해 반환(순수). */
export function sortQueue(items) {
  return items.map((it, i) => ({ it, i })).sort((a, b) => a.it.layer - b.it.layer || a.i - b.i).map((x) => x.it);
}

/** 디버그용: fn 이 그린 fillRect/strokeRect/drawImage 의 합집합 사각형(변환 무시)을 모은다. */
function trackBounds(g) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const add = (x, y, w, h) => { if (!(w > 0 && h > 0) || w >= 640 || h >= 360) return; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
  const orig = {};
  const wrap = (name, pick) => {
    if (typeof g[name] !== 'function') return;
    orig[name] = g[name];
    g[name] = function (...a) { pick(a); return orig[name].apply(this, a); };
  };
  wrap('fillRect', (a) => add(a[0], a[1], a[2], a[3]));
  wrap('strokeRect', (a) => add(a[0], a[1], a[2], a[3]));
  wrap('drawImage', (a) => { if (a.length === 5) add(a[1], a[2], a[3], a[4]); else if (a.length === 9) add(a[5], a[6], a[7], a[8]); });
  return { done() { for (const k of Object.keys(orig)) g[k] = orig[k]; return x0 === Infinity ? null : { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) }; } };
}

/** 프레임 큐. add → flush(g): 계층 순서로 실행하고 큐를 비운다. rect 를 주면 layerLog 에 기록. */
export function createLayers() {
  let q = [];
  return {
    add(layer, fn, meta = null) { q.push({ layer, fn, id: (meta && meta.id) || LAYER_NAMES[layer] || String(layer), rect: (meta && meta.rect) || null }); },
    size: () => q.length,
    /** 실행 순서(레이어 이름)만 — 테스트용. */
    order: () => sortQueue(q).map((x) => x.layer),
    flush(g) {
      const run = sortQueue(q);
      q = [];
      const tf = typeof globalThis !== 'undefined' ? globalThis.__tf : null;
      const log = tf ? (tf.layerLogBuf = []) : null;
      for (let n = 0; n < run.length; n++) {
        const it = run[n];
        const box = log ? trackBounds(g) : null;
        it.fn(g);
        if (box) it.rect = it.rect || box.done();
        if (log) log.push({ layer: it.layer, name: LAYER_NAMES[it.layer], id: it.id, rect: it.rect, order: n });
      }
      if (tf) tf.layerLog = () => tf.layerLogBuf.slice();
    },
  };
}
