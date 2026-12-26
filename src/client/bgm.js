// 절차 BGM 시퀀서: 트랙 데이터(bgm_tracks/*.js) → 이벤트 → dsp.js 보이스 → 스템(스테레오 버퍼).
// 순수 JS(Web Audio 비의존) — 브라우저와 Node(tools/audio_render.mjs)가 같은 코드를 쓴다.
import { makeOut, renderVoice, applyFx, tapeWobble, tapeStop, masterStems, mulberry32, midiToHz } from './dsp.js';
import { INSTRUMENTS, DRUM_NAMES } from './bgm_tracks/instruments.js';

export const BGM_RATE = 32000;
export const STEPS_PER_BEAT = 4;

// ───────────── 음악 이론 ─────────────
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10], phrygianDominant: [0, 1, 4, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11], locrian: [0, 1, 3, 5, 6, 8, 10], pentMinor: [0, 3, 5, 7, 10, 12, 15], pentMajor: [0, 2, 4, 7, 9, 12, 14],
  blues: [0, 3, 5, 6, 7, 10, 12], wholeTone: [0, 2, 4, 6, 8, 10, 12],
};
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function pitchClass(name) {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) throw new Error(`bad note name ${name}`);
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}
export function noteToMidi(s) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error(`bad note ${s}`);
  return pitchClass(m[1]) + (Number(m[2]) + 1) * 12;
}
export function scaleNotes(root, scale, lowMidi, highMidi) {
  const rp = pitchClass(root);
  const iv = SCALES[scale];
  if (!iv) throw new Error(`unknown scale ${scale}`);
  const out = [];
  for (let m = lowMidi; m <= highMidi; m++) if (iv.some((i) => (rp + i) % 12 === m % 12) && iv.slice(0, 7).includes(((m - rp) % 12 + 12) % 12)) out.push(m);
  return out;
}

const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9],
  sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], 6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10], '7b9': [0, 4, 7, 10, 13], aug: [0, 4, 8], '7#9': [0, 4, 7, 10, 15], '7sus4': [0, 5, 7, 10], 'maj7#11': [0, 4, 7, 11, 18],
  m11: [0, 3, 7, 10, 14, 17], 13: [0, 4, 7, 10, 14, 21], '7b13': [0, 4, 7, 10, 20],
};
/** 'Dm7', 'C/E', 'Bb6@8' → { sym, root(pc), tones(간격), bass(pc), steps|null } */
export function parseChord(sym) {
  const m = /^([A-G][#b]?)([^/@]*)(?:\/([A-G][#b]?))?(?:@(\d+))?$/.exec(sym);
  if (!m || !(m[2] in QUAL)) throw new Error(`bad chord ${sym}`);
  const root = pitchClass(m[1]);
  return { sym, root, tones: QUAL[m[2]], bass: m[3] ? pitchClass(m[3]) : root, steps: m[4] ? Number(m[4]) : null };
}
/** 화음 구성음을 center 근처 음역에 배치(보이스 리딩). */
export function voiceChord(ch, center, count = 4) {
  const pcs = ch.tones.map((i) => ch.root + i);
  const notes = pcs.map((p) => {
    let m = p;
    while (m < center - 7) m += 12;
    while (m > center + 7) m -= 12;
    return m;
  });
  notes.sort((a, b) => a - b);
  return notes.filter((n, i) => notes.indexOf(n) === i).slice(0, count);
}
function nearestPc(pc, midi, low = -99, high = 999) {
  let m = midi - (((midi - pc) % 12) + 12) % 12;
  if (midi - m > 6) m += 12;
  while (m < low) m += 12;
  while (m > high) m -= 12;
  return m;
}

/** 스케일 음도 토큰: '5', 'b3', '#4', "5'"(옥타브↑), '5,'(옥타브↓), '8'(=1 옥타브 위). 중심 음 center 근처 */
export function degreeToMidi(key, tok, center = 66) {
  const m = /^([b#]?)(\d+)('*|,*)$/.exec(tok);
  if (!m) throw new Error(`bad degree ${tok}`);
  const iv = SCALES[key.scale].slice(0, 7);
  const rp = pitchClass(key.root);
  const d = Number(m[2]) - 1;
  const oct = Math.floor(d / 7);
  let base = rp;
  while (base < center - 6) base += 12;
  while (base > center + 5) base -= 12;
  let midi = base + iv[((d % 7) + 7) % 7] + 12 * oct;
  if (m[1] === 'b') midi -= 1; else if (m[1] === '#') midi += 1;
  if (m[3]) midi += (m[3][0] === "'" ? 12 : -12) * m[3].length;
  return midi;
}
/** 음도를 diatonic 으로 n 칸 이동(모티프 변주). */
export function shiftDegree(tok, n) {
  const m = /^([b#]?)(\d+)('*|,*)$/.exec(tok);
  let d = Number(m[2]) + n;
  let o = m[3] ? (m[3][0] === "'" ? m[3].length : -m[3].length) : 0;
  while (d < 1) { d += 7; o -= 1; }
  while (d > 7) { d -= 7; o += 1; }
  return `${m[1]}${d}${o > 0 ? "'".repeat(o) : ','.repeat(-o)}`;
}

// ───────────── 타이밍 ─────────────
export const stepDur = (tr) => 60 / tr.bpm / STEPS_PER_BEAT;
export function trackBars(tr) { return tr.form.reduce((a, s) => a + s.bars, 0); }
export function loopSeconds(tr) { return trackBars(tr) * tr.stepsPerBar * stepDur(tr); }
export function trackSeconds(tr) { return loopSeconds(tr) + (tr.oneShot ? tr.tail || 0 : 0); }
/** 소절 내 스텝 s 의 시작 시각(초, 소절 시작 기준). 스윙: swingUnit 스텝 단위 쌍의 두 번째를 swing×unit 스텝만큼 미룬다. */
export function stepOffset(tr, s) {
  const u = tr.swingUnit || 1;
  const sw = tr.swing || 0;
  const late = sw && Math.floor(s / u) % 2 === 1 ? sw * u : 0;
  return (s + late) * stepDur(tr);
}
export function stepTime(tr, bar, s) { return bar * tr.stepsPerBar * stepDur(tr) + stepOffset(tr, s); }

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

// ───────────── 패턴 파싱 ─────────────
const VEL = { x: 0.8, X: 1, o: 0.4, g: 0.3 };
export function patAt(p, barIdx) { return Array.isArray(p) ? p[barIdx % p.length] : p; }
/** 패턴 문자열을 stepsPerBar 길이로 맞춘다(짧으면 반복). */
export function fitPattern(str, n) {
  if (!str) return '.'.repeat(n);
  if (str.length >= n) return str.slice(0, n);
  return str.repeat(Math.ceil(n / str.length)).slice(0, n);
}
/** 모티프 소절 문자열 → [{ step, len, deg|null }]. '1/2 r/2 5,/4' */
export function parseBar(str) {
  const out = [];
  let step = 0;
  for (const tk of str.trim().split(/\s+/)) {
    if (!tk) continue;
    const m = /^(r|[b#]?\d+['|,]*)\/(\d+)$/.exec(tk);
    if (!m) throw new Error(`bad motif token ${tk}`);
    const len = Number(m[2]);
    if (m[1] !== 'r') out.push({ step, len, deg: m[1] });
    step += len;
  }
  return { notes: out, steps: step };
}

// ───────────── 이벤트 생성 ─────────────
function sectionChords(tr, sec) {
  const total = sec.bars * tr.stepsPerBar;
  const list = [];
  let at = 0;
  let i = 0;
  while (at < total) {
    const ch = parseChord(sec.prog[i % sec.prog.length]);
    const n = Math.min(ch.steps || tr.stepsPerBar, total - at);
    list.push({ ...ch, start: at, len: n });
    at += n;
    i++;
  }
  return list;
}
function chordAt(list, step) { for (let i = list.length - 1; i >= 0; i--) if (list[i].start <= step) return list[i]; return list[0]; }

const BASS_TOK = { r: 0, t: 1, f: 2, s: 3, o: 12, l: -12, n: 4 };
function bassInterval(ch, tok) {
  const T = ch.tones;
  if (tok === 'r') return 0;
  if (tok === 't') return T[1];
  if (tok === 'f') return T[2];
  if (tok === 's') return T[3] ?? T[2];
  if (tok === 'o') return 12;
  if (tok === 'l') return -12;
  if (tok === 'n') return T[1] + 1; // 경과음(3도 위 반음)
  if (tok === 'p') return 2; // 2도
  return null;
}

/** 트랙 → 이벤트[]: { t, dur, layer, stage, inst, midi, vel, pan, sd, rv, gain } (시간순) */
export function buildEvents(tr) {
  const rnd = mulberry32(hashStr(tr.id));
  const events = [];
  const sd = stepDur(tr);
  const SPB = tr.stepsPerBar;
  const hum = tr.humanize ?? 0.004;
  let barBase = 0;
  for (const sec of tr.form) {
    const chords = sectionChords(tr, sec);
    for (const L of tr.layers) {
      if (L.in && !L.in.includes(sec.name)) continue;
      if (L.not && L.not.includes(sec.name)) continue;
      const stage = tr.adaptive ? Math.min(L.stage || 0, tr.stages - 1) : 0;
      const base = { layer: L.name, stage, inst: L.inst, pan: L.pan || 0, sd: L.sd ?? 0, rv: L.rv ?? 0, gain: L.gain ?? 1 };
      const push = (bar, s, lenSteps, midi, vel, extra = {}) => {
        const jit = extra.noJitter ? 0 : (rnd() - 0.5) * 2 * hum;
        const t = Math.max(0, stepTime(tr, barBase + bar, s) + jit + (extra.dt || 0));
        const end = stepTime(tr, barBase + bar, s) + lenSteps * sd;
        events.push({ ...base, ...extra, t, dur: Math.max(0.03, end - t - 0.01), midi, vel: Math.min(1, vel * (1 + (rnd() - 0.5) * 0.14)) });
      };
      for (let b = 0; b < sec.bars; b++) {
        const kind = L.kind;
        if (L.fromBar != null && b < L.fromBar) continue;
        if (L.toBar != null && b >= L.toBar) continue;
        if (kind === 'drums') {
          const isFill = L.fill && L.fill.every && b % L.fill.every === L.fill.every - 1;
          const pats = isFill ? { ...L.pat, ...L.fill.pat } : L.pat;
          for (const [name, p] of Object.entries(pats)) {
            const str = fitPattern(patAt(p, b), SPB);
            for (let s = 0; s < SPB; s++) {
              const c = str[s];
              if (!VEL[c]) continue;
              const pitch = L.pitch && L.pitch[name] ? L.pitch[name] : DEF_PITCH[name];
              const pitches = Array.isArray(pitch) ? pitch : [pitch];
              const pv = pitches.length > 1 ? pitches[(b * SPB + s) % pitches.length] : pitches[0];
              push(b, s, 1, 60, VEL[c] * (L.vel?.[name] ?? 1), { hz: pv, inst: name, noJitter: name === 'kick' || name === 'softkick', pan: L.panMap?.[name] ?? DEF_PAN[name] ?? 0, drum: true });
            }
          }
        } else if (kind === 'bass') {
          const str = fitPattern(patAt(L.pat, b), SPB);
          const center = L.center ?? 40;
          for (let s = 0; s < SPB; s++) {
            const c = str[s];
            if (c === '.' || c === '-') continue;
            const ch = chordAt(chords, b * SPB + s);
            const tok = c.toLowerCase();
            const iv = bassInterval(ch, tok);
            if (iv == null) continue;
            let len = 1;
            while (s + len < SPB && str[s + len] === '-') len++;
            const low = nearestPc(ch.bass, center - 1, center - 8, center + 6);
            const midi = low + (tok === 'r' ? 0 : iv);
            push(b, s, len, midi, c === c.toUpperCase() ? 1 : 0.8);
          }
        } else if (kind === 'pad' || kind === 'comp') {
          const center = L.center ?? 60;
          const voices = L.voices ?? 4;
          if (kind === 'pad') {
            for (const ch of chords) {
              if (ch.start < b * SPB || ch.start >= (b + 1) * SPB) continue;
              const len = Math.min(ch.len, SPB * (sec.bars - b)) + (L.extend ?? 0);
              for (const m of voiceChord(ch, center, voices)) push(b, ch.start - b * SPB, len, m, 0.9, { dt: (rnd() - 0.5) * 0.02 });
            }
          } else {
            const str = fitPattern(patAt(L.pat, b), SPB);
            for (let s = 0; s < SPB; s++) {
              const c = str[s];
              if (!VEL[c]) continue;
              const ch = chordAt(chords, b * SPB + s);
              let len = 1;
              while (s + len < SPB && str[s + len] === '-') len++;
              len = Math.max(1, Math.round(len * (L.legato ?? 1)));
              voiceChord(ch, center, voices).forEach((m, k) => push(b, s, len, m, VEL[c], { dt: k * (L.strum ?? 0.008) }));
            }
          }
        } else if (kind === 'arp') {
          const rate = L.rate ?? 2;
          const octs = L.octs ?? 2;
          const mask = L.mask ? fitPattern(patAt(L.mask, b), SPB) : null;
          let n = 0;
          for (let s = 0; s < SPB; s += rate) {
            if (mask && mask[s] === '.') continue;
            const ch = chordAt(chords, b * SPB + s);
            const pool = [];
            for (let o = 0; o < octs; o++) for (const iv of ch.tones) pool.push(ch.root + iv + 12 * o);
            let low = L.center ?? 60;
            const base = nearestPc(ch.root, low, low - 6, low + 6);
            const notes = pool.map((p) => base + (p - ch.root)).sort((a, c2) => a - c2);
            const k = notes.length;
            let idx;
            const shape = L.shape || 'up';
            if (Array.isArray(shape)) idx = shape[n % shape.length] % k;
            else if (shape === 'up') idx = n % k;
            else if (shape === 'down') idx = k - 1 - (n % k);
            else if (shape === 'updown') { const p2 = n % (2 * k - 2); idx = p2 < k ? p2 : 2 * k - 2 - p2; } else idx = Math.floor(rnd() * k);
            n++;
            push(b, s, Math.max(1, Math.round(rate * (L.gate ?? 0.9))), notes[idx], (s % 8 === 0 ? 1 : 0.75));
          }
        }
        if (kind === 'lead') leadBar(tr, L, sec, b, chords, push);
        else if (kind === 'hits') {
          const str = fitPattern(patAt(L.pat, b), SPB);
          const prob = L.prob ?? 1;
          for (let s = 0; s < SPB; s++) {
            const c = str[s];
            if (!VEL[c] || rnd() > prob) continue;
            const ch = chordAt(chords, b * SPB + s);
            let midi;
            if (L.notes === 'chord') {
              const pool = voiceChord(ch, L.center ?? 72, 5).flatMap((m) => [m, m + 12]);
              midi = pool[Math.floor(rnd() * pool.length)];
            } else if (Array.isArray(L.notes)) midi = degreeToMidi(tr.key, L.notes[Math.floor(rnd() * L.notes.length)], L.center ?? 72);
            else midi = L.fixed ?? 72;
            push(b, s, L.len ?? 1, midi, VEL[c] * (0.7 + rnd() * 0.3), { pan: L.pan != null ? L.pan : (rnd() - 0.5) * 1.4 });
          }
        }
      }
    }
    barBase += sec.bars;
  }
  events.sort((a, b) => a.t - b.t);
  return events;
}
const DEF_PITCH = { tom: [110, 140, 90], conga: [330, 250], tabla: [180, 260], woodblock: 1200 };
const DEF_PAN = { hat: 0.25, ohat: -0.2, shaker: -0.3, rim: 0.2, clap: 0, tom: 0, conga: -0.35, tabla: 0.3, cowbell: 0.3, ride: 0.35, crash: -0.2, bubble: 0, coin: 0.2, tick: -0.25 };

/** 리드 소절: phrase 항목 'A' 는 motifs.A[0..] 를 순서대로, 'A+2' 는 diatonic 이동. phrase 는 소절별 항목 배열. */
function leadBar(tr, L, sec, b, chords, push) {
  const phrase = (L.phrases && L.phrases[sec.name]) || L.phrase;
  const item = phrase[b % phrase.length];
  if (!item || item === '-') return;
  const mm = /^([A-Za-z0-9_]+?)(?:\.(\d+))?([+-]\d+)?$/.exec(item);
  const bars = L.motifs[mm[1]];
  if (!bars) throw new Error(`${tr.id}: motif ${mm[1]} missing`);
  const which = mm[2] != null ? Number(mm[2]) : 0;
  const parsed = parseBar(bars[which % bars.length]);
  const shift = mm[3] ? Number(mm[3]) : 0;
  const SPB = tr.stepsPerBar;
  for (const n of parsed.notes) {
    const tok = shift ? shiftDegree(n.deg, shift) : n.deg;
    let midi = degreeToMidi(tr.key, tok, L.center ?? 70) + (L.transpose || 0);
    const ch = chordAt(chords, b * SPB + n.step);
    if (L.snap && n.step % 4 === 0 && n.len >= 2) {
      const pcs = ch.tones.map((i) => (ch.root + i) % 12);
      const ok = pcs.includes(((midi % 12) + 12) % 12) || pcs.includes(((midi - 2) % 12 + 12) % 12) || pcs.includes(((midi - 9) % 12 + 12) % 12);
      if (!ok) {
        let best = midi, bd = 99;
        for (const pc of pcs) { const m2 = nearestPc(pc, midi); const dd = Math.abs(m2 - midi); if (dd < bd) { bd = dd; best = m2; } }
        midi = best;
      }
    }
    push(b, n.step, n.len, midi, (n.step % 4 === 0 ? 0.95 : 0.8) * (L.vel ?? 1), { chord: ch, step: n.step });
  }
}

// ───────────── 렌더 ─────────────
export function validateTrack(tr, { ids } = {}) {
  const errs = [];
  const need = (c, m) => { if (!c) errs.push(m); };
  need(tr && typeof tr.id === 'string', 'id');
  if (!tr) return errs;
  if (ids) need(ids.includes(tr.id), `id ${tr.id} not in BGM_IDS`);
  need(tr.bpm >= 40 && tr.bpm <= 220, 'bpm');
  need(Number.isInteger(tr.stepsPerBar) && tr.stepsPerBar >= 4 && tr.stepsPerBar <= 32, 'stepsPerBar');
  need(tr.key && SCALES[tr.key.scale] && /^[A-G][#b]?$/.test(tr.key.root), 'key');
  need(Array.isArray(tr.form) && tr.form.length > 0, 'form');
  need(Array.isArray(tr.layers) && tr.layers.length > 0, 'layers');
  if (errs.length) return errs;
  const secNames = new Set();
  for (const s of tr.form) {
    need(s.name && s.bars > 0 && Array.isArray(s.prog) && s.prog.length > 0, `section ${s.name}`);
    secNames.add(s.name);
    try { (s.prog || []).forEach(parseChord); } catch (e) { errs.push(`${s.name}: ${e.message}`); }
  }
  const stages = new Set();
  for (const L of tr.layers) {
    const tag = `layer ${L.name}`;
    need(L.name && L.kind, `${tag}: name/kind`);
    if (!['drums', 'bass', 'pad', 'comp', 'arp', 'lead', 'hits'].includes(L.kind)) errs.push(`${tag}: kind ${L.kind}`);
    if (L.kind === 'drums') {
      for (const [n, p] of Object.entries(L.pat || {})) {
        need(INSTRUMENTS[n] && DRUM_NAMES.includes(n), `${tag}: drum ${n}`);
        for (const ps of [].concat(p)) need(/^[.xXog]+$/.test(ps) && ps.length <= tr.stepsPerBar && tr.stepsPerBar % ps.length === 0, `${tag}: drum ${n} pattern ${ps} (len ${ps.length} vs ${tr.stepsPerBar})`);
      }
    } else {
      need(INSTRUMENTS[L.inst], `${tag}: inst ${L.inst}`);
    }
    for (const k of [].concat(L.in || [], L.not || [])) need(secNames.has(k), `${tag}: section ${k}`);
    if (L.kind === 'bass' || L.kind === 'comp' || L.kind === 'hits') for (const ps of [].concat(L.pat || [])) need(/^[.xXogrtfsolnp-]+$/i.test(ps) && ps.length <= tr.stepsPerBar, `${tag}: pat ${ps}`);
    if (L.kind === 'lead') {
      for (const [k, bars] of Object.entries(L.motifs || {})) {
        for (const str of bars) {
          try { const p = parseBar(str); need(p.steps === tr.stepsPerBar, `${tag}: motif ${k} '${str}' = ${p.steps} steps ≠ ${tr.stepsPerBar}`); } catch (e) { errs.push(`${tag}: ${e.message}`); }
        }
      }
      const items = [...(L.phrase || []), ...Object.values(L.phrases || {}).flat()];
      for (const it of items) if (it && it !== '-') need(L.motifs && L.motifs[/^[A-Za-z0-9_]+?(?=\.|[+-]\d|$)/.exec(it)[0]], `${tag}: phrase item ${it}`);
    }
    stages.add(L.stage || 0);
  }
  if (tr.adaptive) need(tr.stages >= 2 && [...stages].every((s) => s < tr.stages), 'stages');
  if (tr.oneShot) need(tr.tail >= 0, 'tail');
  else {
    const len = loopSeconds(tr);
    need(len >= 60 && len <= 90, `loop length ${len.toFixed(1)}s not in 60~90`);
  }
  return errs;
}

export function makeYielder(budgetMs = 10) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let last = now();
  return () => {
    if (now() - last < budgetMs) return undefined;
    // 탭이 숨겨져도 타이머 스로틀(1초)을 피하려고 MessageChannel 을 우선 사용
    return new Promise((res) => {
      const done = () => { last = now(); res(); };
      if (typeof MessageChannel !== 'undefined') { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); done(); }; ch.port2.postMessage(0); } else setTimeout(done, 0);
    });
  };
}

function voicesFor(ev) {
  const fn = INSTRUMENTS[ev.inst];
  const f = ev.hz ?? midiToHz(ev.midi);
  return fn({ f, dur: ev.dur, vel: ev.vel });
}

/** 트랙 렌더 → { stems:[{L,R}], sr, length, loop, stages } (루프면 이음매 없이 감김) */
export async function renderTrack(tr, { sr = BGM_RATE, yieldFn } = {}) {
  const errs = validateTrack(tr);
  if (errs.length) throw new Error(`${tr.id}: ${errs.join('; ')}`);
  const events = buildEvents(tr);
  const loop = !tr.oneShot;
  const n = Math.ceil(trackSeconds(tr) * sr);
  const nStems = tr.adaptive ? tr.stages : 1;
  const outs = Array.from({ length: nStems }, () => makeOut(n, loop));
  let c = 0;
  for (const ev of events) {
    const out = outs[tr.adaptive ? ev.stage : 0];
    const vs = voicesFor(ev);
    for (const x of vs) renderVoice(out, { ...x, pan: x.pan ?? ev.pan }, sr, { t: ev.t, level: ev.gain, seed: (c % 97) + 1, sd: ev.sd, rv: ev.rv });
    if (++c % 48 === 0 && yieldFn) await yieldFn();
  }
  const beat = 60 / tr.bpm;
  const fx = tr.fx ? { delay: tr.fx.delay && { ...tr.fx.delay, time: (tr.fx.delay.beats ?? 0.75) * beat }, reverb: tr.fx.reverb } : null;
  for (let k = 0; k < nStems; k++) {
    const out = outs[k];
    if (fx) await applyFx(out, fx, sr, yieldFn);
    const w = tr.wobble;
    if (w) tapeWobble(out, { ...w, depth: (tr.stageWobble ? tr.stageWobble[k] : w.depth) }, sr);
    if (tr.tapeStop) tapeStop(out, tr.tapeStop.at, tr.tapeStop.dur, sr);
    else if (!loop) { // 원샷 끝: 0.2초 페이드아웃(꼬리가 버퍼 끝에서 뚝 끊기지 않게)
      const f = Math.min(n, Math.round(0.2 * sr));
      for (let i = 0; i < f; i++) { const g = i / f; out.L[n - 1 - i] *= g; out.R[n - 1 - i] *= g; }
    }
    if (yieldFn) await yieldFn();
  }
  masterStems(outs, tr.adaptive ? { targetRms: tr.rms ?? 0.15, peakCap: 0.9 } : { targetRms: tr.rms ?? 0.16, peakCap: 1.3 });
  return { id: tr.id, stems: outs.map((o) => ({ L: o.L, R: o.R })), sr, length: n, loop, stages: nStems };
}
