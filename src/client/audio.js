// 오디오: BGM(mp3 → decodeAudioData → 루프 재생, 1.2초 크로스페이드) + SFX(Web Audio 합성, sfx_defs.js).
// 사용자 제스처(unlock) 전에는 무음. 볼륨·음소거는 localStorage `dsr.audio` 에 저장.
import { SFX_NAMES, BGM_IDS } from '../shared/constants.js';
import { SFX_DEFS } from './sfx_defs.js';

const KEY = 'dsr.audio';
const FADE = 1.2;
const NON_LOOP = new Set(['bgm_victory', 'bgm_defeat']);
const MAP_RE = /^bgm_map_ch[1-5]$/;
const SFX_GAIN = 1.4; // 합성음이 작아서 보정
const BGM_GAIN = 0.8; // 곡 파일 자체 음량 보정

export function resolveBgmFile(id, chapter) {
  if (id === 'bgm_map') return `bgm_map_ch${Math.min(5, Math.max(1, Number(chapter) || 1))}`;
  return id;
}

export function createAudio({ win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null,
  fetchFn = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null, storage = null, baseUrl = '/' } = {}) {
  let store = storage;
  try { if (!store && win) store = win.localStorage; } catch { store = null; }

  let vol = { bgm: 0.6, sfx: 0.8, mute: false };
  try {
    const s = JSON.parse((store && store.getItem(KEY)) || 'null');
    if (s && typeof s === 'object') {
      if (typeof s.bgm === 'number') vol.bgm = Math.min(1, Math.max(0, s.bgm));
      if (typeof s.sfx === 'number') vol.sfx = Math.min(1, Math.max(0, s.sfx));
      vol.mute = !!s.mute;
    }
  } catch { /* 손상된 저장값은 무시 */ }

  let ac = null;
  let master = null;
  let bgmBus = null;
  let sfxBus = null;
  let unlocked = false;
  const warned = new Set();
  const buffers = new Map(); // file → Promise<AudioBuffer|null>
  let cur = null; // { id, file, src, gain }
  let want = null; // { id, file, loop }

  function persist() {
    try { if (store) store.setItem(KEY, JSON.stringify(vol)); } catch { /* 저장 불가 */ }
  }

  function applyGains() {
    if (!ac) return;
    const t = ac.currentTime;
    const m = vol.mute ? 0 : 1;
    bgmBus.gain.setTargetAtTime(vol.bgm * BGM_GAIN * m, t, 0.03);
    sfxBus.gain.setTargetAtTime(vol.sfx * SFX_GAIN * m, t, 0.03);
  }

  function ensureCtx() {
    if (ac || !win) return ac;
    const AC = win.AudioContext || win.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 1;
    master.connect(ac.destination);
    bgmBus = ac.createGain();
    sfxBus = ac.createGain();
    bgmBus.connect(master);
    sfxBus.connect(master);
    applyGains();
    return ac;
  }

  const noiseBufs = new WeakMap();
  function noiseFor(c) {
    let b = noiseBufs.get(c);
    if (b) return b;
    const len = c.sampleRate;
    b = c.createBuffer(1, len, c.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < len; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648) - 1; }
    noiseBufs.set(c, b);
    return b;
  }

  /** 합성 보이스 1개를 dest 에 예약한다. (OfflineAudioContext 에도 사용 가능) */
  function scheduleVoice(c, dest, x, t0, rate, level) {
    const start = t0 + x.t / rate;
    const dur = x.d / rate;
    const end = start + dur;
    const g = c.createGain();
    const peak = Math.max(0.0002, x.v * level);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + (x.a || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let node;
    if (x.w === 'noise') {
      node = c.createBufferSource();
      node.buffer = noiseFor(c);
      node.loop = true;
    } else {
      node = c.createOscillator();
      node.type = x.w;
      node.frequency.setValueAtTime(x.f[0] * rate, start);
      if (x.f[1] !== x.f[0]) node.frequency.exponentialRampToValueAtTime(Math.max(1, x.f[1] * rate), end);
      if (x.detune) node.detune.value = x.detune;
      if (x.vib) {
        const lfo = c.createOscillator();
        const lg = c.createGain();
        lfo.frequency.value = x.vib.hz;
        lg.gain.value = x.vib.depth;
        lfo.connect(lg);
        lg.connect(node.frequency);
        lfo.start(start);
        lfo.stop(end + 0.05);
      }
    }
    let out = node;
    if (x.flt) {
      const f = c.createBiquadFilter();
      f.type = x.flt.type;
      f.Q.value = x.flt.q || 1;
      f.frequency.setValueAtTime(x.flt.f[0], start);
      if (x.flt.f[1] !== x.flt.f[0]) f.frequency.exponentialRampToValueAtTime(Math.max(20, x.flt.f[1]), end);
      node.connect(f);
      out = f;
    }
    out.connect(g);
    g.connect(dest);
    node.start(start);
    node.stop(end + 0.05);
  }

  function scheduleSfx(c, dest, name, t0 = 0, { rate = 1, vol: level = 1 } = {}) {
    for (const x of SFX_DEFS[name]) scheduleVoice(c, dest, x, t0, rate, level);
  }

  function loadBuffer(file) {
    let p = buffers.get(file);
    if (p) return p;
    p = (async () => {
      if (!fetchFn || !ac) return null;
      try {
        const res = await fetchFn(`${baseUrl}assets/audio/bgm/${file}.mp3`);
        if (!res.ok) return null;
        return await ac.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null; // 파일이 없거나 디코드 실패 → 조용히
      }
    })();
    buffers.set(file, p);
    return p;
  }

  async function startWanted() {
    const w = want;
    if (!w || !ac || !unlocked) return;
    if (cur && cur.file === w.file) return;
    const buf = await loadBuffer(w.file);
    if (!buf || want !== w) return;
    if (cur && cur.file === w.file) return;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = w.loop;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(1, t + FADE);
    src.connect(gain);
    gain.connect(bgmBus);
    src.start(t);
    const prev = cur;
    cur = { id: w.id, file: w.file, src, gain };
    if (prev) retire(prev, t);
  }

  function retire(old, t) {
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0.0001, t + FADE);
    try { old.src.stop(t + FADE + 0.05); } catch { /* 이미 종료 */ }
  }

  function warnOnce(kind, name) {
    const k = kind + name;
    if (warned.has(k)) return;
    warned.add(k);
    if (typeof console !== 'undefined') console.warn(`[audio] unknown ${kind}: ${name}`);
  }

  const api = {
    unlock() {
      if (unlocked) return;
      if (!ensureCtx()) return;
      unlocked = true;
      if (ac.state === 'suspended') ac.resume();
      startWanted();
    },
    playSfx(name, opts) {
      if (!SFX_NAMES.includes(name)) { warnOnce('sfx', name); return; }
      if (!unlocked || !ac || vol.mute || ac.state !== 'running') return;
      scheduleSfx(ac, sfxBus, name, ac.currentTime + 0.005, opts);
    },
    playBgm(id, { loop, chapter } = {}) {
      const file = resolveBgmFile(id, chapter);
      if (!BGM_IDS.includes(id) && !MAP_RE.test(id)) { warnOnce('bgm', id); return; }
      if (want && want.file === file) return;
      want = { id, file, loop: loop === undefined ? !NON_LOOP.has(id) : !!loop };
      startWanted();
    },
    stopBgm() {
      want = null;
      if (cur && ac) { retire(cur, ac.currentTime); cur = null; }
    },
    setVolume({ bgm, sfx } = {}) {
      if (typeof bgm === 'number') vol.bgm = Math.min(1, Math.max(0, bgm));
      if (typeof sfx === 'number') vol.sfx = Math.min(1, Math.max(0, sfx));
      persist();
      applyGains();
    },
    mute(b) {
      vol.mute = !!b;
      persist();
      applyGains();
    },
    isMuted: () => vol.mute,
    getVolume: () => ({ bgm: vol.bgm, sfx: vol.sfx, mute: vol.mute }),
    isUnlocked: () => unlocked,
    currentBgm: () => (cur ? cur.id : want ? want.id : null),
    /** 테스트용: 임의 BaseAudioContext(OfflineAudioContext) 에 SFX 를 예약 */
    _scheduleSfx: scheduleSfx,
  };

  if (doc && doc.addEventListener) {
    doc.addEventListener('visibilitychange', () => {
      if (!ac || !unlocked) return;
      if (doc.hidden) ac.suspend();
      else ac.resume();
    });
  }
  return api;
}
