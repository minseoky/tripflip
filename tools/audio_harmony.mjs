// 리드 음과 코드의 협화 점검: 박 머리(4스텝 배수)·길이 ≥2스텝 음이 코드 구성음/9·13도이면 OK, 코드 구성음과 반음으로 부딪히면 CLASH.
// 사용: node tools/audio_harmony.mjs  (트랙별 비율 출력)
import { buildEvents } from '../src/client/bgm.js';
import { TRACKS } from '../src/client/bgm_tracks/index.js';

let worst = 0;
for (const [id, tr] of Object.entries(TRACKS)) {
  const ev = buildEvents(tr).filter((e) => e.chord && e.step % 4 === 0 && e.dur > 0.05);
  let ok = 0, clash = 0, other = 0;
  const bad = [];
  for (const e of ev) {
    const pc = ((e.midi % 12) + 12) % 12;
    const tones = e.chord.tones.map((i) => (e.chord.root + i) % 12);
    const colors = [(e.chord.root + 2) % 12, (e.chord.root + 9) % 12, (e.chord.root + 5) % 12];
    if (tones.includes(pc)) ok++;
    else if (tones.some((t) => Math.abs(((pc - t + 18) % 12) - 6) === 5) && !colors.includes(pc)) { clash++; bad.push(`${e.layer}@${e.t.toFixed(1)}s ${e.chord.sym} midi${e.midi}`); } else other++;
  }
  const n = ev.length || 1;
  worst = Math.max(worst, clash / n);
  console.log(`${id.padEnd(12)} 박머리 음 ${String(ev.length).padStart(4)}  협화 ${(100 * ok / n).toFixed(0)}%  색채음 ${(100 * other / n).toFixed(0)}%  충돌 ${(100 * clash / n).toFixed(0)}%${bad.length ? '  예) ' + bad.slice(0, 3).join(' | ') : ''}`);
}
