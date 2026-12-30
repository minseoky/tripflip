// INTRO1 타임라인 평가기 — timeline.json 의 트랙을 프레임(실수 허용)에서 계산하는 순수 함수 모음.
// 같은 알고리즘의 파이썬 판이 tools/intro3d/timeline_eval.py 에 있다(두 구현이 같은 값을 내는지 frame_metrics 가 검사).
// 규칙은 assets/intro3d/schema.md §3 이 정본이다.

const lerp = (a, b, s) => a + (b - a) * s;

function mapV(v, fn) {
  return Array.isArray(v) ? v.map((x, i) => fn(x, i)) : fn(v, -1);
}
function at(v, i) { return i < 0 ? v : v[i]; }

// keys 를 cut 키에서 끊어 독립 구간으로 나눈다.
function splitCuts(keys) {
  const parts = [];
  let cur = [];
  for (const k of keys) {
    if (k[2] && k[2].cut && cur.length) { parts.push(cur); cur = []; }
    cur.push(k);
  }
  if (cur.length) parts.push(cur);
  return parts;
}

// 구간 안 키 i 의 속도(단위/프레임). 첫·끝·stop 키는 0, 나머지는 비균일 중앙 차분에 단조 제한:
// 양옆 할선 기울기 부호가 다르거나 0(극값·평탄)이면 0, 아니면 크기를 2×min(|할선|) 으로 자른다(넘침 방지).
function velocity(keys, i, comp) {
  const k = keys[i];
  if (i === 0 || i === keys.length - 1 || (k[2] && k[2].stop)) return 0;
  const a = keys[i - 1], b = keys[i + 1];
  const p0 = at(a[1], comp), p1 = at(k[1], comp), p2 = at(b[1], comp);
  const d0 = (p1 - p0) / (k[0] - a[0]), d1 = (p2 - p1) / (b[0] - k[0]);
  if (d0 * d1 <= 0) return 0;
  const v = (p2 - p0) / (b[0] - a[0]);
  const cap = 2 * Math.min(Math.abs(d0), Math.abs(d1));
  return Math.sign(v) * Math.min(Math.abs(v), cap);
}

export function evalTrack(track, f) {
  const parts = splitCuts(track.keys);
  let keys = parts[0];
  for (const p of parts) if (f >= p[0][0]) keys = p;
  const interp = track.interp || 'qh';
  if (f <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (f >= last[0]) return last[1];
  let i = 0;
  while (f >= keys[i + 1][0]) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  const h = k1[0] - k0[0];
  const s = (f - k0[0]) / h;
  if (interp === 'step') return k0[1];
  if (interp === 'linear') return mapV(k0[1], (x, c) => lerp(x, at(k1[1], c), s));
  // qh: 5차 에르미트, 키에서 가속도 0 → 위치·속도·가속도 연속(C2).
  const s2 = s * s, s3 = s2 * s, s4 = s3 * s, s5 = s4 * s;
  const H0 = 1 - 10 * s3 + 15 * s4 - 6 * s5;
  const H1 = s - 6 * s3 + 8 * s4 - 3 * s5;
  const H4 = -4 * s3 + 7 * s4 - 3 * s5;
  const H5 = 10 * s3 - 15 * s4 + 6 * s5;
  return mapV(k0[1], (x, c) => {
    const v0 = velocity(keys, i, c), v1 = velocity(keys, i + 1, c);
    return H0 * x + H1 * h * v0 + H4 * h * v1 + H5 * at(k1[1], c);
  });
}

export function param(tl, name, f) {
  const t = tl.tracks[name];
  if (!t) throw new Error('timeline: no track ' + name);
  return evalTrack(t, f);
}

// 손떨림(결정적): Σ amp·sin(2π·hz·f/fps + phase). 위상은 timeline.json 에 숫자로 고정돼 있다.
export function handheld(spec, f, fps) {
  const out = {};
  for (const term of spec) {
    out[term.axis] = (out[term.axis] || 0) + term.amp * Math.sin(2 * Math.PI * term.hz * f / fps + term.phase);
  }
  return out;
}

// 이름 붙은 의도 이벤트(형광등 flicker 등)의 프레임별 배율.
export function flickerGain(tl, f) {
  let g = 1;
  for (const ev of tl.flicker) {
    const idx = ev.frames.indexOf(Math.round(f));
    if (idx >= 0 && Math.abs(f - Math.round(f)) < 1e-6) g *= ev.gain[idx];
  }
  return g;
}

export function shotAt(tl, f) {
  for (const s of tl.shots) if (f >= s.start && f <= s.end) return s;
  return tl.shots[tl.shots.length - 1];
}
