// 오프라인 오디오 렌더·분석(Node, 의존성 0). 브라우저와 같은 DSP(src/client/dsp.js)로 SFX·BGM 을 렌더해 WAV 로 쓰고 통계를 출력한다.
// 사용: node tools/audio_render.mjs [--sfx] [--bgm] [--only name1,name2] [--out out/k4] [--json]
// 검사: 클리핑 0·무음 아님·길이 규격(SFX = 정의 길이, BGM 루프 60~90초, 원샷 6~9초)·내부 무음 구간·루프 이음매. 실패 시 종료 코드 1.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SFX_NAMES, BGM_IDS } from '../src/shared/constants.js';
import { renderSfx, SFX_RATE } from '../src/client/sfx_render.js';
import { SFX_DEFS, sfxDuration } from '../src/client/sfx_defs.js';
import { renderTrack, BGM_RATE, trackSeconds } from '../src/client/bgm.js';
import { TRACKS } from '../src/client/bgm_tracks/index.js';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const outDir = opt('--out', 'out/k4');
const only = opt('--only', '') ? opt('--only', '').split(',') : null;
const doSfx = flag('--sfx') || !flag('--bgm');
const doBgm = flag('--bgm') || !flag('--sfx');
mkdirSync(outDir, { recursive: true });

export function wavBytes(L, R, sr) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  return buf;
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = i + k + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

const BANDS = [['sub', 20, 100], ['bass', 100, 300], ['lowmid', 300, 1000], ['mid', 1000, 3000], ['hi', 3000, 8000], ['air', 8000, 22000]];
function bandEnergy(mono, sr) {
  const N = 2048;
  const acc = new Float64Array(N / 2);
  const win = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const hop = Math.max(N, Math.floor(mono.length / 400));
  let frames = 0;
  for (let s = 0; s + N <= mono.length; s += hop) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = mono[s + i] * win[i];
    fft(re, im);
    for (let k = 0; k < N / 2; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  if (!frames) return Object.fromEntries(BANDS.map(([n]) => [n, 0]));
  const tot = acc.reduce((a, b) => a + b, 0) || 1;
  const res = {};
  for (const [name, lo, hi] of BANDS) {
    let e = 0;
    for (let k = 0; k < N / 2; k++) { const f = k * sr / N; if (f >= lo && f < hi) e += acc[k]; }
    res[name] = Math.round(1000 * e / tot) / 10; // % 에너지
  }
  return res;
}

export function analyze(L, R, sr, { loop = false, ignoreTail = 0 } = {}) {
  const n = L.length;
  let peak = 0, clipped = 0, sum = 0;
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += L[i] * L[i] + R[i] * R[i];
    mono[i] = (L[i] + R[i]) / 2;
  }
  const rms = Math.sqrt(sum / (2 * n));
  // 50ms 창 RMS 로 무음 구간 탐색(−60 dBFS 미만)
  const w = Math.round(0.05 * sr);
  const quiet = [];
  let first = -1, last = -1;
  const endScan = n - Math.round(ignoreTail * sr);
  for (let s = 0; s + w <= n; s += w) {
    let e = 0;
    for (let i = s; i < s + w; i++) e += mono[i] * mono[i];
    const q = Math.sqrt(e / w) < 0.001;
    quiet.push(q);
    if (!q) { if (first < 0) first = quiet.length - 1; if (s < endScan) last = quiet.length - 1; }
  }
  let run = 0, maxRun = 0;
  for (let i = Math.max(0, first); i <= last; i++) { if (quiet[i]) { run++; maxRun = Math.max(maxRun, run); } else run = 0; }
  const rmsProfile = [];
  const sec = Math.round(sr);
  for (let s = 0; s < n; s += sec * 5) {
    let e = 0, c = 0;
    for (let i = s; i < Math.min(n, s + sec * 5); i++) { e += mono[i] * mono[i]; c++; }
    rmsProfile.push(Math.round(20 * Math.log10(Math.sqrt(e / c) + 1e-9)));
  }
  let seam = null;
  if (loop) {
    let d = 0;
    for (let i = 1; i < 2000; i++) d += Math.abs(mono[i] - mono[i - 1]);
    seam = +(Math.abs(mono[0] - mono[n - 1]) / (d / 1999 + 1e-9)).toFixed(2);
  }
  return {
    seconds: +(n / sr).toFixed(2), peak: +peak.toFixed(3), clipped, rmsDb: +(20 * Math.log10(rms + 1e-9)).toFixed(1),
    maxSilentSec: +(maxRun * 0.05).toFixed(2), bands: bandEnergy(mono, sr), rmsProfile, seam,
  };
}

const results = [];
const fails = [];
const check = (id, cond, msg) => { if (!cond) fails.push(`${id}: ${msg}`); };

if (doSfx) {
  const t0 = Date.now();
  for (const name of SFX_NAMES) {
    if (only && !only.includes(name)) continue;
    const r = renderSfx(name, SFX_RATE);
    writeFileSync(join(outDir, `${name}.wav`), wavBytes(r.L, r.R, SFX_RATE));
    const a = analyze(r.L, r.R, SFX_RATE, { loop: r.loop });
    results.push({ kind: 'sfx', id: name, ...a });
    check(name, a.clipped === 0 && a.peak < 0.99, `clipping peak=${a.peak}`);
    check(name, a.rmsDb > -45, `too quiet ${a.rmsDb} dB`);
    check(name, a.maxSilentSec < 0.4, `internal silence ${a.maxSilentSec}s`);
    check(name, Math.abs(a.seconds - sfxDuration(SFX_DEFS[name])) < 0.02, `length ${a.seconds}s ≠ def ${sfxDuration(SFX_DEFS[name]).toFixed(2)}s`);
    check(name, a.seconds <= 3, `too long ${a.seconds}s`);
  }
  console.log(`SFX ${results.length}개 렌더 ${Date.now() - t0}ms`);
}

if (doBgm) {
  for (const id of BGM_IDS) {
    if (only && !only.includes(id)) continue;
    const tr = TRACKS[id];
    const t0 = Date.now();
    const r = await renderTrack(tr, { sr: BGM_RATE });
    const ms = Date.now() - t0;
    const n = r.length;
    // 스템 합산(적응형은 전 스템 켠 상태 + 스템 0만)
    const L = new Float32Array(n), R = new Float32Array(n);
    for (const s of r.stems) for (let i = 0; i < n; i++) { L[i] += s.L[i]; R[i] += s.R[i]; }
    writeFileSync(join(outDir, `${id}.wav`), wavBytes(L, R, r.sr));
    const a = analyze(L, R, r.sr, { loop: r.loop, ignoreTail: tr.tapeStop ? 2.2 : 0 });
    const entry = { kind: 'bgm', id, renderMs: ms, stages: r.stages, ...a };
    if (r.stages > 1) {
      entry.stems = r.stems.map((s, k) => {
        const acc = analyze(s.L, s.R, r.sr);
        writeFileSync(join(outDir, `${id}_stage${k}.wav`), wavBytes(s.L, s.R, r.sr));
        return { stage: k, rmsDb: acc.rmsDb, peak: acc.peak };
      });
      // 스테이지 누적 스펙트로그램용(0..k 합)
      for (let k = 0; k < r.stages - 1; k++) {
        const Lk = new Float32Array(n), Rk = new Float32Array(n);
        for (let q = 0; q <= k; q++) for (let i = 0; i < n; i++) { Lk[i] += r.stems[q].L[i]; Rk[i] += r.stems[q].R[i]; }
        writeFileSync(join(outDir, `${id}_upto${k}.wav`), wavBytes(Lk, Rk, r.sr));
        entry.stems[k].cumPeak = analyze(Lk, Rk, r.sr).peak;
      }
    }
    results.push(entry);
    check(id, a.clipped === 0 && a.peak < 0.999, `clipping peak=${a.peak}`);
    check(id, a.rmsDb > -26 && a.rmsDb < -10, `rms ${a.rmsDb} dB out of range`);
    check(id, a.maxSilentSec < 1.2, `silent run ${a.maxSilentSec}s`);
    check(id, Math.abs(a.seconds - trackSeconds(tr)) < 0.01, `length ${a.seconds} ≠ ${trackSeconds(tr)}`);
    if (!tr.oneShot) check(id, a.seconds >= 60 && a.seconds <= 90, `loop ${a.seconds}s not 60~90`);
    else check(id, a.seconds >= 5.5 && a.seconds <= 9, `oneshot ${a.seconds}s`);
    if (r.stages > 1) check(id, r.stems.every((s) => analyze(s.L, s.R, r.sr).rmsDb > -50), 'a stem is silent');
  }
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(results, null, 1));
if (flag('--json')) console.log(JSON.stringify(results));
else {
  for (const r of results.filter((x) => x.kind === 'bgm')) {
    console.log(`${r.id.padEnd(12)} ${String(r.seconds).padStart(6)}s  render ${String(r.renderMs).padStart(5)}ms  peak ${r.peak}  rms ${r.rmsDb}dB  clip ${r.clipped}  silent≤${r.maxSilentSec}s  seam×${r.seam}`);
    console.log(`   bands% ${Object.entries(r.bands).map(([k, v]) => `${k}:${v}`).join(' ')}  | rms/5s ${r.rmsProfile.join(',')}`);
    if (r.stems) console.log(`   stems ${r.stems.map((s) => `s${s.stage}:${s.rmsDb}dB`).join(' ')}`);
  }
  const sf = results.filter((x) => x.kind === 'sfx');
  if (sf.length) {
    console.log(`SFX ${sf.length}개: 피크 ${Math.min(...sf.map((x) => x.peak))}~${Math.max(...sf.map((x) => x.peak))}, 길이 ${Math.min(...sf.map((x) => x.seconds))}~${Math.max(...sf.map((x) => x.seconds))}s, RMS ${Math.min(...sf.map((x) => x.rmsDb))}~${Math.max(...sf.map((x) => x.rmsDb))}dB`);
  }
}
if (fails.length) { console.error(`\n검사 실패 ${fails.length}건:\n - ${fails.join('\n - ')}`); process.exit(1); }
console.log('\n모든 검사 통과');
