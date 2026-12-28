// 코인 상세 툴팁 "한 덩어리" 배치기(FX34, 순수). 코인 툴팁 + 공식 상자(extra) + 키워드 패널 세 조각을 한꺼번에 놓는다.
// 규칙: ① 세 조각은 서로 맞닿되 겹치지 않는다(키워드 패널·상자는 부모 사각형에 붙는다) ② hard(체력·적 예고·판 위/손패의 다른 코인·버튼·호버한 코인)는 덮지 않는다
// ③ soft(적·플레이어 그림, 판 틀)는 가능하면 덮지 않는다 ④ 키워드 패널이 안 들어가면 상세 → 압축 → 항목 줄이기 순으로 줄인다(옵션 사다리).
// 결과는 입력이 같으면 같다 — 호출부가 입력 서명으로 캐시해 두면 이미 보이는 패널은 움직이지 않는다.
const SCREEN = Object.freeze({ w: 640, h: 360 });
const M = 4; // 화면 가장자리 권장 여백(모자라면 edge 벌점)
const MIN = 1; // 절대 한계 — 이보다 밖으로는 안 나간다
const GAP = 2; // 조각 사이 간격(닿되 겹치지 않음)
const STEP = 6;
const TOP_K = 40;
const SEP = 18; // 후보 다양화: 이미 뽑은 후보와 이만큼 이상 떨어진 것만

const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const hits = (a, b) => area(a, b) > 0;
const sum = (r, list) => list.reduce((n, b) => n + area(r, b), 0);
const inside = (r, s) => r.x >= MIN && r.y >= MIN && r.x + r.w <= s.w - MIN && r.y + r.h <= s.h - MIN;
const edge = (r, s) => (Math.max(0, M - r.x) + Math.max(0, M - r.y) + Math.max(0, r.x + r.w - (s.w - M)) + Math.max(0, r.y + r.h - (s.h - M))) * 20;
const ctr = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** r 에 인접(GAP 만큼 띄워 닿음)한 size 크기 조각의 후보 자리들. */
function around(r, size) {
  const xs = [r.x, r.x + r.w - size.w];
  const ys = [r.y, r.y + r.h - size.h];
  const out = [];
  for (const y of ys) { out.push({ x: r.x + r.w + GAP, y }); out.push({ x: r.x - GAP - size.w, y }); }
  for (const x of xs) { out.push({ x, y: r.y + r.h + GAP }); out.push({ x, y: r.y - GAP - size.h }); }
  return out.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), w: size.w, h: size.h }));
}

/**
 * pieces = { coin:{w,h}, extra:{w,h}|null, kw:[{w,h,n,detail}, …]|null }  (kw 는 풍부한 것부터)
 * ctx = { hard:[rect], soft:[rect], anchor:rect, prefer:'right'|'above', screen }
 * 반환 { coin, extra, kw, kwOpt, hard(덮은 hard 넓이 합), soft }.
 */
export function planLump(pieces, { hard = [], soft = [], anchor, screen = SCREEN } = {}) {
  const { coin, extra = null, kw = null } = pieces;
  const ac = ctr(anchor);
  const cost = (r) => sum(r, hard) * 1000 + sum(r, soft) * 2 + edge(r, screen);
  // 1) 코인 툴팁 후보: 격자 위 위치를 (hard·soft 겹침 + 앵커와의 거리)로 점수 매겨 상위 K
  const cands = [];
  for (let y = MIN; y <= screen.h - MIN - coin.h; y += STEP) {
    for (let x = M; x <= screen.w - M - coin.w; x += STEP) {
      const r = { x, y, w: coin.w, h: coin.h };
      const c = ctr(r);
      cands.push({ r, s: cost(r) + Math.hypot(c.x - ac.x, c.y - ac.y) * 0.5 });
    }
  }
  cands.sort((a, b) => a.s - b.s);
  const top = [];
  for (const c of cands) {
    if (top.length >= TOP_K) break;
    if (top.every((o) => Math.abs(o.r.x - c.r.x) >= SEP || Math.abs(o.r.y - c.r.y) >= SEP)) top.push(c);
  }
  let best = null;
  for (const cand of top) {
    const placed = [cand.r];
    let total = cost(cand.r);
    let dist = Math.hypot(ctr(cand.r).x - ac.x, ctr(cand.r).y - ac.y);
    // 2) 공식 상자: 코인 툴팁에 붙는 최저 비용 자리
    let ex = null;
    if (extra) {
      let pick = null;
      for (const q of around(cand.r, extra)) {
        if (!inside(q, screen) || placed.some((p) => hits(p, q))) continue;
        const s = cost(q);
        if (!pick || s < pick.s) pick = { q, s };
      }
      if (!pick) continue; // 붙일 자리가 없는 코인 위치는 버린다
      ex = pick.q;
      placed.push(ex);
      total += pick.s;
    }
    // 3) 키워드 패널: 옵션 사다리(풍부 → 압축 → 항목 줄이기). hard 를 안 덮는 첫 옵션을 쓴다.
    let kwPick = null;
    let kwOpt = -1;
    let fallback = null;
    if (kw && kw.length) {
      for (let i = 0; i < kw.length; i++) {
        let pick = null;
        for (const base of placed) {
          for (const q of around(base, kw[i])) {
            if (!inside(q, screen) || placed.some((p) => hits(p, q))) continue;
            const s = cost(q);
            if (!pick || s < pick.s) pick = { q, s };
          }
        }
        if (!pick) continue;
        if (!fallback || pick.s < fallback.pick.s) fallback = { pick, i };
        if (sum(pick.q, hard) === 0) { kwPick = pick; kwOpt = i; break; }
      }
      if (!kwPick && fallback) { kwPick = fallback.pick; kwOpt = fallback.i; }
      if (kwPick) total += kwPick.s + kwOpt * 20; // 줄인 옵션은 정보 손실 비용
      else total += 5000; // 어디에도 못 붙임
    }
    const hardCover = sum(cand.r, hard) + (ex ? sum(ex, hard) : 0) + (kwPick ? sum(kwPick.q, hard) : 0);
    const key = [hardCover > 0 ? 1 : 0, kwPick || !kw ? 0 : 1, total + dist * 0.5];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && key[2] < best.key[2])))) {
      best = { key, coin: cand.r, extra: ex, kw: kwPick ? kwPick.q : null, kwOpt, hard: hardCover };
    }
  }
  if (!best) { // 어떤 후보도 붙지 못함(비정상): 코인 툴팁만 최저 비용 자리에
    const r = cands.length ? cands[0].r : { x: M, y: M, w: coin.w, h: coin.h };
    return { coin: r, extra: null, kw: null, kwOpt: -1, hard: sum(r, hard) };
  }
  return { coin: best.coin, extra: best.extra, kw: best.kw, kwOpt: best.kwOpt, hard: best.hard };
}

/** 계획 캐시: 대상·크기(sig)별로 마지막 결과를 들고 있다. 회피 영역이 그대로이거나, 바뀌었어도 지금 자리가 여전히 hard 를 안 덮으면 그대로 — 이미 보이는 패널은 움직이지 않는다(FX34 ③). */
const cache = new Map();
const q = (r) => `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`;
export function planCached(pieces, ctx) {
  const sig = [q(ctx.anchor), pieces.coin.w, pieces.coin.h, pieces.extra ? `${pieces.extra.w}x${pieces.extra.h}` : '-', (pieces.kw || []).map((k) => `${k.w}x${k.h}`).join('/')].join('|');
  const rsig = `${ctx.hard.map(q).join(';')}#${ctx.soft.map(q).join(';')}`;
  const e = cache.get(sig);
  if (e && e.rsig === rsig) return e.plan;
  const p = e && e.plan;
  if (p && p.hard === 0 && ![p.coin, p.extra, p.kw].some((r) => r && ctx.hard.some((h) => hits(r, h)))) { e.rsig = rsig; return p; }
  if (cache.size > 16) cache.clear();
  const plan = planLump(pieces, ctx);
  cache.set(sig, { rsig, plan });
  return plan;
}
export const resetPlanCache = () => cache.clear();
