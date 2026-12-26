// SFX 정의 → 샘플. 브라우저(AudioBuffer 로 변환)와 Node(WAV) 공용.
import { makeOut, renderVoice, applyFxSync, peakOf, softLimit } from './dsp.js';
import { SFX_DEFS, normalizeSfx, sfxDuration } from './sfx_defs.js';

export const SFX_RATE = 44100;
const TARGET_PEAK = 0.8;

/** → { L, R, length, loop } (피크를 TARGET_PEAK×gain 으로 정규화 → 클리핑 없음, 음량 일관) */
export function renderSfx(name, sr = SFX_RATE) {
  const raw = SFX_DEFS[name];
  if (!raw) throw new Error(`unknown sfx ${name}`);
  const def = normalizeSfx(raw);
  const secs = sfxDuration(raw);
  const n = Math.ceil(secs * sr);
  const loop = !!def.loop;
  const out = makeOut(n, loop);
  def.voices.forEach((x, i) => renderVoice(out, { ...x, seed: x.seed ?? i + 1 }, sr, { sd: def.sd || 0, rv: def.rv || 0 }));
  if (def.fx) applyFxSync(out, def.fx, sr);
  const peak = peakOf(out.L, out.R) || 1e-9;
  // 작은 소리(호버·틱)는 작게, 큰 소리는 TARGET_PEAK 까지: 제작 음량을 2.2배로 끌어올리되 [0.25, 0.8] 로 제한
  const target = Math.min(TARGET_PEAK, Math.max(0.25, peak * 2.2)) * (def.gain || 1);
  const g = target / peak;
  for (let i = 0; i < n; i++) { out.L[i] = softLimit(out.L[i] * g, 0.95); out.R[i] = softLimit(out.R[i] * g, 0.95); }
  return { L: out.L, R: out.R, length: n, loop };
}
