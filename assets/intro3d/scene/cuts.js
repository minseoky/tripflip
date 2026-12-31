// INTRO3 컷 단위 병렬 편집 → 유효 타임라인(순수 함수). 정본 규칙은 schema.md §2.1.
// timeline.json 에 cuts[](c1..c8: start/end/cutIn/shots/flicker/…)와 `cN.<트랙>` 트랙이 있으면, 컷 순서대로 이어 붙인 타임라인을 만든다.
// 없으면 입력 그대로(INTRO2 스파이크). 같은 함수를 렌더(main.js)·가드(tools/intro3d/*.mjs)·해석본 출력(resolve_timeline.mjs)이 쓴다.
import { evalTrack } from './timeline.js';

// 컷마다 이어 붙이는 프레임 목록(컷 객체의 같은 이름 키를 순서대로 합침). 스파이크의 같은 키는 쓰지 않는다.
export const CUT_LISTS = ['flicker', 'intendedChanges', 'intendedSteps', 'audioCues', 'textHooks', 'silhouetteChecks', 'candies', 'drips', 'holdFrames'];
const PREFIX = /^(c\d+)\.(.+)$/;
const clone = (v) => (Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
const addTo = (v, d) => (Array.isArray(v) ? v.map((x) => x + d) : v + d);

export function resolveTimeline(tl) {
  if (!tl.cuts || !tl.cuts.length) return tl;
  const cuts = [...tl.cuts].sort((a, b) => a.start - b.start);
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i].start <= cuts[i - 1].end) throw new Error(`cuts: ${cuts[i - 1].id} ${cuts[i - 1].start}-${cuts[i - 1].end} overlaps ${cuts[i].id}`);
  }
  const ids = new Set(cuts.map((c) => c.id));
  const out = {};
  for (const [k, v] of Object.entries(tl)) if (k !== 'cuts' && k !== 'tracks') out[k] = clone(v);
  out.meta = { ...out.meta, frames: Math.max(...cuts.map((c) => c.end)) + 1, resolvedCuts: cuts.map((c) => [c.id, c.start, c.end]) };
  out.cutTable = cuts.map((c) => ({ id: c.id, start: c.start, end: c.end, cutIn: !!c.cutIn }));
  out.shots = cuts.flatMap((c) => (c.shots ? clone(c.shots) : [{ id: c.id, start: c.start, end: c.end, cutIn: !!c.cutIn, hands: clone(c.hands || []) }]));
  for (const k of CUT_LISTS) out[k] = cuts.flatMap((c) => clone(c[k] || []));
  out.candy = out.candies[0] || null;   // INTRO2 코드 호환(한 알 필드) — 컷이 캔디를 정의하지 않으면 없음
  // 왼손 책상 얹기(restOn) 등 손 정의 덮어쓰기: cuts[i].handDefs = { L: { restOn: {...} } }
  for (const c of cuts) for (const [id, patch] of Object.entries(c.handDefs || {})) {
    const hd = out.hands.find((h) => h.id === id);
    if (hd) Object.assign(hd, clone(patch));
  }
  // 포즈 팔레트: cuts[i].poses = 이름 목록 → 그 컷의 hand*.pose 값은 팔레트 색인(인접 색인끼리만 섞이므로 컷마다 순서를 따로 둔다)
  const poseOff = {};
  for (const c of cuts) {
    if (!c.poses) continue;
    poseOff[c.id] = out.handPoses.length;
    for (const n of c.poses) {
      const p = tl.handPoses.find((x) => x.name === n);
      if (!p) throw new Error(`cuts: ${c.id} pose ${n} not in handPoses`);
      out.handPoses.push({ ...clone(p), name: `${c.id}:${n}` });
    }
  }
  const handPrefixes = new Set(tl.hands.map((h) => h.prefix));
  const names = new Set();
  for (const k of Object.keys(tl.tracks)) {
    const m = k.match(PREFIX);
    if (!m) names.add(k);
    else if (ids.has(m[1])) names.add(m[2]);
  }
  out.tracks = {};
  for (const name of names) {
    const base = tl.tracks[name];
    const isPose = name.endsWith('.pose') && handPrefixes.has(name.slice(0, -5));
    let interp = null, last;
    const keys = [];
    const mark = (k, c) => { if (c.cutIn && keys.length) k[2] = { ...(k[2] || {}), cut: true }; return k; };
    for (const c of cuts) {
      const src = tl.tracks[`${c.id}.${name}`];
      if (src) {
        const it = src.interp || 'qh';
        if (interp && interp !== it) throw new Error(`cuts: ${c.id}.${name} interp ${it} ≠ ${interp}`);
        interp = it;
        const ks = src.keys.map((k) => {
          if (k[0] < c.start || k[0] > c.end) throw new Error(`cuts: ${c.id}.${name} key ${k[0]} outside ${c.start}-${c.end}`);
          const v = isPose && poseOff[c.id] != null ? addTo(k[1], poseOff[c.id]) : clone(k[1]);
          return k[2] ? [k[0], v, clone(k[2])] : [k[0], v];
        });
        if (ks[0][0] > c.start) ks.unshift([c.start, clone(ks[0][1])]);
        mark(ks[0], c);
        keys.push(...ks);
        last = ks[ks.length - 1][1];
      } else {
        if (last === undefined) {
          if (!base) continue;
          last = evalTrack(base, 0);   // 앞 컷이 정의하지 않은 트랙 = 스파이크 0프레임 값(정지 상태)
          interp ||= base.interp || 'qh';
        }
        keys.push(mark([c.start, clone(last)], c));
      }
    }
    if (keys.length) out.tracks[name] = { interp: interp || 'qh', keys };
  }
  return out;
}
