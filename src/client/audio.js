// 오디오 엔진: SFX(sfx_defs → dsp 렌더 → AudioBuffer 캐시) + 절차 BGM(bgm.js 렌더 → 스템별 루프 재생·크로스페이드·적응형).
// 사용자 제스처(unlock) 전에는 무음(렌더는 미리 시작). 음량·음소거는 localStorage `tripflip.audio` 에 저장.
// DSP 는 dsp.js 가 브라우저·Node 공용이며, 여기서는 결과 샘플을 Web Audio 에 올리기만 한다.
import { SFX_NAMES, BGM_IDS } from '../shared/constants.js';
import { renderSfx, SFX_RATE } from './sfx_render.js';
import { SFX_DEFS, normalizeSfx } from './sfx_defs.js';
import { renderTrack, makeYielder, BGM_RATE } from './bgm.js';
import { TRACKS } from './bgm_tracks/index.js';

const KEY = 'tripflip.audio';
const DEFAULT_FADE = 1.2;
const BGM_GAIN = 0.55; // 곡은 RMS −16 dBFS 로 마스터링됨 → SFX 가 묻히지 않게 낮춘다
const SFX_GAIN = 1.0;
const MAX_VOICES = 24; // 동시 SFX 상한
const MAX_PER_NAME = 4; // 같은 소리 동시 상한
const PITCH_JITTER = 0.35; // 반음 단위 ±(미세 랜덤 피치)
const BUFFER_CACHE = 3; // 렌더된 BGM 보관 개수(LRU)
const MAX_RAW = 4; // 렌더만 끝나고 아직 재생 안 한 원본 샘플 보관 상한(미리 렌더 제한)
const STAGE_TC = 0.4; // 적응형 스템 게인 시정수(초)

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const semitoneRate = (st) => 2 ** (st / 12);

export function createAudio({ win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null,
  storage = null, random = Math.random, useWorker = true, autoPreload = ['bgm_title', 'bgm_hub'] } = {}) {
  let store = storage;
  try { if (!store && win) store = win.localStorage; } catch { store = null; }

  const vol = { bgm: 0.6, sfx: 0.8, mute: false };
  try {
    const s = JSON.parse((store && store.getItem(KEY)) || 'null');
    if (s && typeof s === 'object') {
      if (typeof s.bgm === 'number') vol.bgm = clamp01(s.bgm);
      if (typeof s.sfx === 'number') vol.sfx = clamp01(s.sfx);
      vol.mute = !!s.mute;
    }
  } catch { /* 손상된 저장값은 무시 */ }

  let ac = null;
  let master = null;
  let bgmBus = null;
  let sfxBus = null;
  let unlocked = false;
  const warned = new Set();
  const sfxBuffers = new Map(); // name → AudioBuffer
  const active = []; // { name, src, gain, t }
  let sfxPrewarmed = false;

  // BGM 상태
  const raws = new Map(); // id → Promise<render result>
  const built = new Map(); // id → { buffers:[AudioBuffer], loop, stages, used }
  let renderChain = Promise.resolve();
  let cur = null; // { id, group, stems:[GainNode], sources:[], loop, ended }
  let want = null; // { id, fade }
  let stage = 0;
  let useTick = 0;

  const persist = () => { try { if (store) store.setItem(KEY, JSON.stringify(vol)); } catch { /* 저장 불가 */ } };
  const warnOnce = (kind, name) => {
    const k = kind + name;
    if (warned.has(k)) return;
    warned.add(k);
    if (typeof console !== 'undefined') console.warn(`[audio] unknown ${kind}: ${name}`);
  };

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
    // 마스터: 컴프레서(동시 발음 피크 보호) → 출력
    master = ac.createDynamicsCompressor();
    if (master.threshold) {
      master.threshold.value = -14; master.knee.value = 18; master.ratio.value = 5; master.attack.value = 0.004; master.release.value = 0.22;
    }
    master.connect(ac.destination);
    bgmBus = ac.createGain();
    sfxBus = ac.createGain();
    bgmBus.connect(master);
    sfxBus.connect(master);
    applyGains();
    return ac;
  }

  // ───────────── SFX ─────────────
  function toAudioBuffer(r) {
    const b = ac.createBuffer(2, r.length, SFX_RATE);
    b.getChannelData(0).set(r.L);
    b.getChannelData(1).set(r.R);
    return b;
  }
  function sfxBuffer(name) {
    let b = sfxBuffers.get(name);
    if (!b) { b = toAudioBuffer(renderSfx(name, SFX_RATE)); sfxBuffers.set(name, b); }
    return b;
  }
  async function prewarmSfx() {
    if (sfxPrewarmed || !ac) return;
    sfxPrewarmed = true;
    const y = makeYielder(6);
    for (const n of SFX_NAMES) {
      if (!sfxBuffers.has(n)) sfxBuffers.set(n, toAudioBuffer(renderSfx(n, SFX_RATE)));
      await y();
    }
  }

  const LOOP_MAX_SEC = 2.5; // 루프 SFX 의 최대 지속(coin_spin 은 0.3~0.6초면 충분)

  function releaseVoice(v, t) {
    const i = active.indexOf(v);
    if (i >= 0) active.splice(i, 1);
    try { v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(v.gain.gain.value, t); v.gain.gain.linearRampToValueAtTime(0, t + 0.015); v.src.stop(t + 0.02); } catch { /* 이미 종료 */ }
  }

  function playSfx(name, opts = {}) {
    if (!SFX_NAMES.includes(name)) { warnOnce('sfx', name); return null; }
    if (!unlocked || !ac || vol.mute || ac.state !== 'running') return null;
    const now = ac.currentTime;
    const t = Math.max(now + 0.003, typeof opts.at === 'number' ? opts.at : now);
    const sameCount = active.filter((v) => v.name === name).length;
    if (sameCount >= MAX_PER_NAME) releaseVoice(active.find((v) => v.name === name), t);
    if (active.length >= MAX_VOICES) releaseVoice(active[0], t);
    const buf = sfxBuffer(name);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const def = normalizeSfx(SFX_DEFS[name]);
    const jitter = opts.noJitter || def.loop ? 0 : (random() - 0.5) * 2 * PITCH_JITTER;
    src.playbackRate.value = semitoneRate((opts.semitones || 0) + jitter);
    if (def.loop) src.loop = true;
    const gain = ac.createGain();
    gain.gain.value = typeof opts.vol === 'number' ? opts.vol : 1;
    src.connect(gain);
    gain.connect(sfxBus);
    const v = { name, src, gain, t };
    active.push(v);
    src.onended = () => { const i = active.indexOf(v); if (i >= 0) active.splice(i, 1); };
    src.start(t);
    // 안전장치: 루프음은 호출자가 끄는 걸 잊어도 최대 LOOP_MAX_SEC 초 뒤에 반드시 멈춘다("띠띠띠" 무한 재생 방지).
    if (def.loop) { try { src.stop(t + (typeof opts.maxSec === 'number' ? opts.maxSec : LOOP_MAX_SEC)); } catch { /* 무시 */ } }
    return {
      /** 루프(sfx_coin_spin)·긴 소리를 at(AudioContext 시각, 기본 지금) 에 끈다. */
      stop(at) { releaseVoice(v, Math.max(ac.currentTime, typeof at === 'number' ? at : 0)); },
    };
  }

  // ───────────── BGM ─────────────
  // 렌더는 웹 워커(가능하면, 최대 2개 동시)에서 하고, 워커가 없거나 실패하면 메인 스레드에서 8ms 조각으로 한다.
  const workerOk = !!(win && win.Worker && useWorker);
  let workerBroken = false;
  let running = 0;
  const waiting = [];

  function renderInWorker(id) {
    return new Promise((resolve, reject) => {
      let w;
      try { w = new win.Worker(new URL('./bgm_worker.js', import.meta.url), { type: 'module' }); } catch (e) { reject(e); return; }
      const done = () => { try { w.terminate(); } catch { /* 이미 종료 */ } };
      w.onmessage = (ev) => { done(); if (ev.data.ok) resolve(ev.data.result); else reject(new Error(ev.data.error)); };
      w.onerror = (ev) => { done(); reject(new Error(ev && ev.message ? ev.message : 'worker error')); };
      w.postMessage({ id });
    });
  }

  function renderMain(id) {
    renderChain = renderChain.then(() => renderTrack(TRACKS[id], { sr: BGM_RATE, yieldFn: makeYielder(8) }));
    return renderChain;
  }

  function pump() {
    while (running < 2 && waiting.length) {
      const job = waiting.shift();
      running++;
      const run = workerOk && !workerBroken
        ? renderInWorker(job.id).catch(() => { workerBroken = true; return renderMain(job.id); })
        : renderMain(job.id);
      run.then(job.resolve, job.reject).finally(() => { running--; pump(); });
    }
  }

  function renderRaw(id) {
    let p = raws.get(id);
    if (p) return p;
    p = new Promise((resolve, reject) => { waiting.push({ id, resolve, reject }); pump(); });
    raws.set(id, p);
    return p;
  }

  async function buildBuffers(id) {
    let b = built.get(id);
    if (b) { b.used = ++useTick; return b; }
    const r = await renderRaw(id);
    if (!ac) return null;
    b = {
      loop: r.loop, stages: r.stages, used: ++useTick,
      buffers: r.stems.map((s) => {
        const buf = ac.createBuffer(2, r.length, r.sr);
        buf.getChannelData(0).set(s.L);
        buf.getChannelData(1).set(s.R);
        return buf;
      }),
    };
    built.set(id, b);
    raws.delete(id); // 원본 샘플은 버린다(AudioBuffer 가 보관)
    if (built.size > BUFFER_CACHE) {
      const victim = [...built.entries()].filter(([k]) => !(cur && cur.id === k) && !(want && want.id === k)).sort((x, y) => x[1].used - y[1].used)[0];
      if (victim) built.delete(victim[0]);
    }
    return b;
  }

  const stemTarget = (k) => (k <= stage ? 1 : 0);

  function retire(old, t, fade) {
    old.retired = true;
    old.group.gain.cancelScheduledValues(t);
    old.group.gain.setValueAtTime(old.group.gain.value, t);
    old.group.gain.linearRampToValueAtTime(0, t + fade);
    for (const s of old.sources) { try { s.stop(t + fade + 0.05); } catch { /* 이미 종료 */ } }
  }

  async function startWanted() {
    const w = want;
    if (!w || !ac || !unlocked) return;
    if (cur && cur.id === w.id && !cur.ended && !cur.retired) return;
    const b = await buildBuffers(w.id);
    if (!b || want !== w || !ac) return;
    if (cur && cur.id === w.id && !cur.ended && !cur.retired) return;
    const t = ac.currentTime + 0.02;
    const group = ac.createGain();
    group.gain.setValueAtTime(0.0001, t);
    group.gain.linearRampToValueAtTime(1, t + w.fade);
    group.connect(bgmBus);
    const stems = [];
    const sources = [];
    b.buffers.forEach((buf, k) => {
      const g = ac.createGain();
      g.gain.value = stemTarget(k);
      g.connect(group);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = b.loop;
      src.connect(g);
      src.start(t);
      stems.push(g);
      sources.push(src);
    });
    const next = { id: w.id, group, stems, sources, loop: b.loop, ended: false, retired: false };
    if (!b.loop) sources[0].onended = () => { next.ended = true; if (cur === next) cur = null; };
    const prev = cur;
    cur = next;
    if (prev) retire(prev, t, w.fade);
  }

  function setStemGains() {
    if (!cur || !ac) return;
    cur.stems.forEach((g, k) => g.gain.setTargetAtTime(stemTarget(k), ac.currentTime, STAGE_TC));
  }

  const api = {
    unlock() {
      if (unlocked) return;
      if (!ensureCtx()) return;
      unlocked = true;
      if (ac.state === 'suspended') ac.resume();
      prewarmSfx();
      startWanted();
    },
    playSfx,
    /** 던지기 연출 큐용: 현재 AudioContext 시각(미생성이면 0). */
    now: () => (ac ? ac.currentTime : 0),
    stopSfx(name, at) { for (const v of active.filter((x) => x.name === name)) releaseVoice(v, Math.max(ac.currentTime, at || 0)); },
    /** BGM 전환. fade(초) 동안 크로스페이드. 같은 곡이 이미 재생·대기 중이면 무시(단 stage 옵션은 반영). */
    playBgm(id, { fade = DEFAULT_FADE, stage: st } = {}) {
      if (!BGM_IDS.includes(id) || !TRACKS[id]) { warnOnce('bgm', id); return; }
      if (typeof st === 'number') { stage = st; setStemGains(); }
      if (want && want.id === id && (cur ? !cur.ended : true)) return;
      want = { id, fade: Math.max(0.05, fade) };
      renderRaw(id); // 제스처 전에도 렌더를 시작해 둔다
      startWanted();
    },
    /** 미리 렌더(예: 타이틀 재생 중 허브 곡). */
    preloadBgm(ids) {
      for (const id of [].concat(ids)) {
        if (!BGM_IDS.includes(id) || !TRACKS[id] || built.has(id) || raws.has(id)) continue;
        if (raws.size >= MAX_RAW) break; // 원본 샘플(곡당 ~18MB)이 쌓이지 않게 상한
        renderRaw(id);
      }
    },
    stopBgm({ fade = DEFAULT_FADE } = {}) {
      want = null;
      if (cur && ac) { retire(cur, ac.currentTime, fade); cur = null; }
    },
    /** 적응형 곡(bgm_house) 전투 단계 0~3: n 이하 스템만 켠다. */
    setBgmStage(n) { stage = Math.max(0, Math.floor(n) || 0); setStemGains(); },
    setVolume({ bgm, sfx } = {}) {
      if (typeof bgm === 'number') vol.bgm = clamp01(bgm);
      if (typeof sfx === 'number') vol.sfx = clamp01(sfx);
      persist();
      applyGains();
    },
    mute(b) { vol.mute = !!b; persist(); applyGains(); },
    isMuted: () => vol.mute,
    getVolume: () => ({ bgm: vol.bgm, sfx: vol.sfx, mute: vol.mute }),
    isUnlocked: () => unlocked,
    currentBgm: () => (cur ? cur.id : want ? want.id : null),
    getState: () => ({ unlocked, bgm: cur ? cur.id : null, want: want ? want.id : null, stage, voices: active.length, cached: [...built.keys()] }),
  };

  // 제스처 전에도 타이틀 곡을 미리 렌더(워커가 있을 때만 — 메인 스레드 렌더는 첫 playBgm 시점까지 미룬다)
  if (workerOk) for (const id of autoPreload) renderRaw(id);

  if (doc && doc.addEventListener) {
    doc.addEventListener('visibilitychange', () => {
      if (!ac || !unlocked) return;
      if (doc.hidden) ac.suspend();
      else ac.resume();
    });
  }
  return api;
}
