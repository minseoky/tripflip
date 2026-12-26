// BGM 렌더 단계별 시간(ms) 프로파일: node tools/profile_bgm.mjs bgm_title [sr]
import { buildEvents, BGM_RATE, trackSeconds } from '../src/client/bgm.js';
import { TRACKS } from '../src/client/bgm_tracks/index.js';
import { INSTRUMENTS } from '../src/client/bgm_tracks/instruments.js';
import { makeOut, renderVoice, applyFxSync, tapeWobble, masterStems, midiToHz } from '../src/client/dsp.js';

const id = process.argv[2] || 'bgm_title';
const sr = Number(process.argv[3]) || BGM_RATE;
const tr = TRACKS[id];
const n = Math.ceil(trackSeconds(tr) * sr);
let t = performance.now();
const lap = (name) => { const now = performance.now(); console.log(name.padEnd(10), Math.round(now - t), 'ms'); t = now; };
const ev = buildEvents(tr);
lap(`events ${ev.length}`);
const nStems = tr.adaptive ? tr.stages : 1;
const outs = Array.from({ length: nStems }, () => makeOut(n, true));
let voices = 0;
const byInst = {};
for (const e of ev) {
  const t0 = performance.now();
  for (const x of INSTRUMENTS[e.inst]({ f: e.hz ?? midiToHz(e.midi), dur: e.dur, vel: e.vel })) { renderVoice(outs[tr.adaptive ? e.stage : 0], { ...x, pan: e.pan }, sr, { t: e.t, level: e.gain, sd: e.sd, rv: e.rv }); voices++; }
  byInst[e.inst] = (byInst[e.inst] || 0) + performance.now() - t0;
}
lap(`voices ${voices}`);
console.log(Object.entries(byInst).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}:${Math.round(v)}`).join(' '));
const fx = { delay: { ...tr.fx.delay, time: tr.fx.delay.beats * 60 / tr.bpm }, reverb: tr.fx.reverb };
for (const o of outs) applyFxSync(o, fx, sr);
lap('fx');
for (const o of outs) tapeWobble(o, { ...tr.wobble }, sr);
lap('wobble');
masterStems(outs, {});
lap('master');
