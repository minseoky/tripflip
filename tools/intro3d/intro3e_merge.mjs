// INTRO3E W6 병합: cuts[] c1–c8 + cN.* 트랙 → 1500 f 평면 정본(assets/intro3d/timeline_1500.json, 생성물·손편집 금지) + 병합 점검.
// 점검: 컷·샷 연속(틈·겹침 0) · 목록 이름/id 중복 · 목록 항목이 자기 컷 안 · 자막 훅 T1–T4·오디오 큐가 콘티 §3 표와 같음 ·
//       연속 컷 경계(C4→C5·C5→C6·C6→C7·C7→C8)에서 트랙 값 튐 · 앞 컷에 기본값이 없는 늦은 트랙의 첫 값(=그 앞 프레임 값) · 포즈 이름 연속.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3e_merge.mjs [--check]   (--check: 정본 파일을 쓰지 않고 같은지만)
import fs from 'node:fs';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';
import { evalTrack } from '../../assets/intro3d/scene/timeline.js';

const TL_PATH = 'assets/intro3d/timeline.json';
const OUT_PATH = 'assets/intro3d/timeline_1500.json';
const REPORT = 'out/intro3/e/merge_check.json';
const checkOnly = process.argv.includes('--check');

// 콘티 §3 정본 표(자막 훅·오디오 큐). 콘티와 다르게 정한 값은 각 담당 기록(docs/INTRO3D.md §15–17)의 가정 — 여기 `why` 로 남긴다.
export const CONTI_TEXT_HOOKS = [
  { id: 'T1', from: 60, to: 170, key: 'intro.scenes[0].lines[0]' },
  { id: 'T2', from: 470, to: 560, key: 'intro.scenes[0].lines[1]' },
  { id: 'T3', from: 640, to: 760, key: 'intro.scenes[1].lines[0]' },
  { id: 'T4', from: 1500, to: null, key: 'intro.scenes[1].lines[1]' },
];
export const CONTI_AUDIO = {
  amb_room_hum: [0], tube_tick: [31, 101, 318], phone_buzz: [50], desk_creak: [250], bag_rustle: [338], candy_pick: [368, 428, 480],
  candy_mouth: [396, 450, 540], roulette_far: [500, 600], swallow: [556], melt_drone_in: [630],
  drip: [696, 723, 756, 780, 800, 812, 826, 838, 850, 858, 866, 872, 880, 886, 892, 898], marquee_on: [760],
  fold_snap: 'x12 930–1050', tunnel_rush: [990], flatten_whoosh: [1110], pixel_step: [1158, 1182, 1206, 1230],
  lobby_sting: [1300], slide_furniture: [1290], marquee_lower: [1320], form_fill: [1380], hold: [1485],
};
// 콘티와 다른 큐(담당 가정): 프레임 이동·추가 이름
export const AUDIO_DEVIATIONS = {
  'candy_mouth@538': 'INTRO3B §15.2-5: 캔디를 숨기는 프레임 538(콘티 540)',
  'bag_rustle@582': 'INTRO3B: C4 봉지 집기(콘티에 없던 두 번째 바스락)',
  'roulette_far@810': '콘티 C5 본문 "드론 안의 박자로 흡수(f810)" — 표에는 빠져 있던 3회째',
  'drone_pitch_up@1040': '콘티 C6 본문 "드론 피치 상승" 마커화(INTRO3D)',
  'roulette_stop@1230': '콘티 C7 본문 "룰렛 소리 멎음(f1230)" 마커화(INTRO3C)',
  'eye_blink@1380': 'INTRO3C: 글림 왼 별눈 점등', 'eye_blink@1383': 'INTRO3C: 오른 별눈 점등', 'glim_turn@1449': 'INTRO3C: 돌아서기',
};

function first(x) { return Array.isArray(x.frames) ? x.frames[0] : x.frame ?? x.from ?? x.attachFrame ?? null; }
const num = (v) => (Array.isArray(v) ? v : [v]);
const dist = (a, b) => Math.max(...num(a).map((x, i) => Math.abs(x - num(b)[i])));

export function mergeCheck(src) {
  const tl = resolveTimeline(src);
  const errors = [], notes = [];
  const cuts = [...src.cuts].sort((a, b) => a.start - b.start);
  // 1. 컷·샷 연속
  if (cuts[0].start !== 0) errors.push(`cuts: 첫 컷 ${cuts[0].id} start ${cuts[0].start} ≠ 0`);
  for (let i = 1; i < cuts.length; i++) if (cuts[i].start !== cuts[i - 1].end + 1) errors.push(`cuts: ${cuts[i - 1].id}–${cuts[i].id} 틈/겹침 ${cuts[i - 1].end}→${cuts[i].start}`);
  if (tl.meta.frames !== 1500) errors.push(`meta.frames ${tl.meta.frames} ≠ 1500`);
  const shots = tl.shots;
  if (shots[0].start !== 0 || shots[shots.length - 1].end !== tl.meta.frames - 1) errors.push('shots: 0..끝을 덮지 않음');
  for (let i = 1; i < shots.length; i++) if (shots[i].start !== shots[i - 1].end + 1) errors.push(`shots: ${shots[i - 1].id}–${shots[i].id} 틈/겹침`);
  for (const c of cuts) for (const s of c.shots || []) if (s.start < c.start || s.end > c.end) errors.push(`shots: ${s.id} 가 컷 ${c.id} 밖`);
  // 2. 이름/id 중복
  const dup = (arr, key, label) => {
    const seen = new Map();
    for (const x of arr) { const k = typeof key === 'function' ? key(x) : x[key]; if (seen.has(k)) errors.push(`${label}: 중복 ${k}`); seen.set(k, 1); }
  };
  dup(shots, 'id', 'shots');
  dup(tl.flicker, 'name', 'flicker');
  dup(tl.intendedSteps, 'name', 'intendedSteps');
  dup(tl.intendedChanges, 'name', 'intendedChanges');
  dup(tl.textHooks, 'id', 'textHooks');
  dup(tl.audioCues, (a) => `${a.name}@${a.frame}`, 'audioCues');
  dup(tl.drips, 'frame', 'drips');
  // flicker 프레임끼리 겹침
  const ff = tl.flicker.flatMap((e) => e.frames);
  if (new Set(ff).size !== ff.length) errors.push('flicker: 프레임 겹침');
  // 3. 목록 항목이 자기 컷 안(자막 훅은 컷을 넘어도 됨 — T2 는 C3 끝~C4, T4 는 영상 뒤)
  for (const c of cuts) for (const k of ['flicker', 'intendedSteps', 'intendedChanges', 'audioCues', 'drips', 'holdFrames', 'silhouetteChecks']) {
    for (const x of c[k] || []) {
      const fr = typeof x === 'number' ? [x] : x.frames || [x.frame ?? first(x)];
      for (const f of fr) if (f != null && (f < c.start || f > c.end)) errors.push(`${c.id}.${k}: ${x.name || x.why || x} 프레임 ${f} 가 컷 ${c.start}-${c.end} 밖`);
    }
  }
  // 4. 자막 훅·오디오 큐 = 콘티 §3
  for (const h of CONTI_TEXT_HOOKS) {
    const g = tl.textHooks.find((x) => x.id === h.id);
    if (!g) errors.push(`textHooks: ${h.id} 없음`);
    else if (g.from !== h.from || g.to !== h.to || g.key !== h.key) errors.push(`textHooks: ${h.id} ${g.from}-${g.to} ${g.key} ≠ 콘티 ${h.from}-${h.to} ${h.key}`);
  }
  if (tl.textHooks.length !== CONTI_TEXT_HOOKS.length) errors.push(`textHooks: ${tl.textHooks.length}개 ≠ 4`);
  const audio = [];
  for (const [name, frames] of Object.entries(CONTI_AUDIO)) {
    const got = tl.audioCues.filter((a) => a.name === name).map((a) => a.frame).sort((a, b) => a - b);
    if (frames === 'x12 930–1050') { if (got.length !== 12 || got[0] !== 930 || got[11] !== 1050) errors.push(`audioCues: fold_snap ${got}`); continue; }
    for (const f of frames) if (!got.includes(f)) {
      const moved = got.find((g) => Math.abs(g - f) <= 3 && !frames.includes(g));
      if (moved != null && AUDIO_DEVIATIONS[`${name}@${moved}`]) audio.push({ name, conti: f, timeline: moved, why: AUDIO_DEVIATIONS[`${name}@${moved}`] });
      else errors.push(`audioCues: ${name}@${f} 없음`);
    }
  }
  for (const a of tl.audioCues) {
    const k = `${a.name}@${a.frame}`;
    const inConti = Array.isArray(CONTI_AUDIO[a.name]) ? CONTI_AUDIO[a.name].includes(a.frame) : CONTI_AUDIO[a.name] != null;
    if (!inConti) {
      if (AUDIO_DEVIATIONS[k]) { if (!audio.some((d) => d.timeline === a.frame && d.name === a.name)) audio.push({ name: a.name, conti: null, timeline: a.frame, why: AUDIO_DEVIATIONS[k] }); }
      else errors.push(`audioCues: 콘티에 없는 ${k}(AUDIO_DEVIATIONS 에 근거를 적을 것)`);
    }
  }
  // 5. 연속 컷 경계의 트랙 튐: |v(b) − v(b−1)| 가 양옆 프레임 차의 3배 + ε 보다 크면 위반(step 트랙은 경계에서 값이 바뀌면 메모)
  const boundaries = [];
  for (let i = 1; i < cuts.length; i++) {
    const b = cuts[i].start, cont = !cuts[i].cutIn;
    const row = { at: b, from: cuts[i - 1].id, to: cuts[i].id, continuous: cont, jumps: [], steps: [] };
    for (const [name, tr] of Object.entries(tl.tracks)) {
      const v = (f) => evalTrack(tr, f);
      const d = dist(v(b), v(b - 1)), dl = dist(v(b - 1), v(b - 2)), dr = dist(v(b + 1), v(b));
      if (tr.interp === 'step') { if (d > 0) row.steps.push({ track: name, before: v(b - 1), after: v(b) }); continue; }
      if (name.endsWith('.pose')) continue;   // 포즈 = 컷별 팔레트 색인 — 아래에서 이름으로 비교
      if (cont && d > 3 * Math.max(dl, dr) + 1e-6) row.jumps.push({ track: name, d: +d.toFixed(6), left: +dl.toFixed(6), right: +dr.toFixed(6) });
    }
    if (cont) {
      for (const j of row.jumps) errors.push(`boundary ${b} (${row.from}→${row.to}): ${j.track} 튐 ${j.d} (양옆 ${j.left}/${j.right})`);
      // 포즈 이름 연속(정수 프레임 — 팔레트 색인을 이름으로)
      for (const p of ['hand.pose', 'handL.pose']) {
        const tr = tl.tracks[p]; if (!tr) continue;
        const nm = (f) => { const x = evalTrack(tr, f); return Number.isInteger(x) ? tl.handPoses[x].name.replace(/^c\d+:/, '') : `mix(${x.toFixed(3)})`; };
        if (nm(b - 1) !== nm(b)) notes.push(`boundary ${b}: ${p} ${nm(b - 1)} → ${nm(b)}`);
      }
    }
    boundaries.push(row);
  }
  // 6. 늦게 시작하는 트랙(스파이크 기본 트랙 없음): 그 앞 프레임은 첫 키 값 — 기본값(자산 숨김)인지 기록
  const late = [];
  for (const [name, tr] of Object.entries(tl.tracks)) {
    if (src.tracks[name]) continue;
    const k0 = tr.keys[0];
    if (k0[0] > 0) late.push({ track: name, firstKey: k0[0], valueBefore: k0[1] });
  }
  return { tl, errors, notes, audioDeviations: audio, boundaries, late };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('intro3e_merge.mjs')) {
  const src = JSON.parse(fs.readFileSync(TL_PATH, 'utf8'));
  const r = mergeCheck(src);
  const canon = { ...r.tl, meta: { ...r.tl.meta, generated: 'tools/intro3d/intro3e_merge.mjs ← timeline.json cuts[] c1–c8 + cN.* (손편집 금지, schema.md §2.5)' } };
  const text = JSON.stringify(canon) + '\n';
  let stale = false;
  if (checkOnly) stale = !fs.existsSync(OUT_PATH) || fs.readFileSync(OUT_PATH, 'utf8') !== text;
  else fs.writeFileSync(OUT_PATH, text);
  fs.mkdirSync('out/intro3/e', { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify({ errors: r.errors, notes: r.notes, audioDeviations: r.audioDeviations, late: r.late, boundaries: r.boundaries }, null, 1));
  console.log(JSON.stringify({ frames: r.tl.meta.frames, shots: r.tl.shots.length, tracks: Object.keys(r.tl.tracks).length, errors: r.errors, notes: r.notes,
    boundarySteps: r.boundaries.map((b) => `${b.at}${b.continuous ? '~' : '|'}:${b.steps.map((s) => s.track).join(',')}`), late: r.late.map((l) => `${l.track}@${l.firstKey}=${JSON.stringify(l.valueBefore)}`), stale }, null, 1));
  if (r.errors.length || stale) process.exit(1);
}
