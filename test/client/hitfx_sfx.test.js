// FX65: 타격 사운드 17+6종 — 등록 가드·합성 파형 분석(길이·피크·스펙트럼 대역). 에이전트 환경엔 오디오 출력이 없어 파형 분석이 청취를 대신한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SFX_NAMES } from '../../src/shared/constants.js';
import { SFX_DEFS, normalizeSfx, sfxDuration } from '../../src/client/sfx_defs.js';
import { SFX_HIT_NAMES, SFX_HIT_DEFS } from '../../src/client/battle/v2/hitfx/sfx_hit_defs.js';
import { renderSfx, SFX_RATE } from '../../src/client/sfx_render.js';

const BASE17 = ['slash', 'pierce', 'blunt', 'burst', 'fire', 'shock', 'spore', 'spike', 'sonic', 'echo', 'mirror', 'star', 'jackpot', 'hex', 'shadow', 'chaos', 'pick'].map((n) => `sfx_hit_${n}`);

// 의존성 0 FFT(radix-2) — 대역별 에너지 비율
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k); const wi = Math.sin(ang * k);
        const a = i + k; const b = i + k + len / 2;
        const xr = re[b] * wr - im[b] * wi; const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}
function bandRatio(r, loHz, hiHz) {
  let n = 1;
  while (n < r.length) n <<= 1;
  const re = new Float64Array(n); const im = new Float64Array(n);
  for (let i = 0; i < r.length; i++) re[i] = (r.L[i] + r.R[i]) / 2;
  fft(re, im);
  let tot = 0; let part = 0;
  for (let k = 1; k < n / 2; k++) {
    const f = (k * SFX_RATE) / n;
    const e = re[k] * re[k] + im[k] * im[k];
    tot += e;
    if (f >= loHz && f < hiHz) part += e;
  }
  return part / (tot || 1);
}

describe('FX65 타격 사운드 등록', () => {
  test('기획서 17 id 가 SFX_NAMES·SFX_DEFS 양쪽에 있고 변형 6개를 더해 총 23(≤ 23)', () => {
    for (const n of BASE17) { assert.ok(SFX_NAMES.includes(n), `SFX_NAMES ${n}`); assert.ok(SFX_DEFS[n], `SFX_DEFS ${n}`); }
    assert.equal(SFX_HIT_NAMES.length, 23);
    assert.deepEqual([...SFX_HIT_NAMES].sort(), Object.keys(SFX_HIT_DEFS).sort(), 'defs 키 = names');
    for (const n of SFX_HIT_NAMES) { assert.ok(SFX_NAMES.includes(n), n); assert.equal(SFX_DEFS[n], SFX_HIT_DEFS[n]); }
  });
  test('기존 sfx id 는 그대로(이름 변경 금지)', () => {
    for (const n of ['sfx_hit_light', 'sfx_hit_heavy', 'sfx_block', 'sfx_player_hurt', 'sfx_enemy_die', 'sfx_coin_pick']) assert.ok(SFX_NAMES.includes(n), n);
  });
});

describe('FX65 타격 사운드 파형', () => {
  const R = new Map();
  const get = (n) => { if (!R.has(n)) R.set(n, renderSfx(n, SFX_RATE)); return R.get(n); };

  test('길이 ≤ 0.35 s · gain ≤ 1.0 · 피크 ≤ 0.8 · 유한값 · 무음 아님 · 원샷', () => {
    for (const n of SFX_HIT_NAMES) {
      const def = normalizeSfx(SFX_DEFS[n]);
      assert.ok(sfxDuration(SFX_DEFS[n]) <= 0.35 + 1e-9, `${n} 길이 ${sfxDuration(SFX_DEFS[n])}`);
      assert.ok((def.gain || 1) <= 1.0, `${n} gain`);
      assert.ok(!def.loop && !def.fx, `${n} 원샷·잔향 없음(길이 상한)`);
      const r = get(n);
      let peak = 0; let e = 0;
      for (let i = 0; i < r.length; i++) {
        assert.ok(Number.isFinite(r.L[i]) && Number.isFinite(r.R[i]), `${n} NaN`);
        peak = Math.max(peak, Math.abs(r.L[i]), Math.abs(r.R[i]));
        e += r.L[i] * r.L[i];
      }
      assert.ok(peak <= 0.8 + 1e-6, `${n} 피크 ${peak}`);
      assert.ok(peak > 0.1 && e > 0, `${n} 무음`);
      assert.ok(r.length / SFX_RATE <= 0.35 + 0.002, `${n} 샘플 길이`);
    }
  });
  test('끝이 잘려 딱 소리(클릭)가 나지 않는다: 마지막 5 ms 진폭 ≤ 피크의 10%', () => {
    for (const n of SFX_HIT_NAMES) {
      const r = get(n);
      let peak = 0; for (let i = 0; i < r.length; i++) peak = Math.max(peak, Math.abs(r.L[i]));
      const tail = Math.floor(0.005 * SFX_RATE);
      let tp = 0; for (let i = r.length - tail; i < r.length; i++) tp = Math.max(tp, Math.abs(r.L[i]));
      assert.ok(tp <= peak * 0.1, `${n} 끝 ${tp.toFixed(3)} / ${peak.toFixed(3)}`);
    }
  });
  test('스펙트럼 대역: shock 은 2 kHz 이상 에너지 > 40%, blunt 는 300 Hz 이하 > 50%', () => {
    assert.ok(bandRatio(get('sfx_hit_shock'), 2000, 22050) > 0.4, `shock hi ${bandRatio(get('sfx_hit_shock'), 2000, 22050)}`);
    assert.ok(bandRatio(get('sfx_hit_blunt'), 0, 300) > 0.5, `blunt lo ${bandRatio(get('sfx_hit_blunt'), 0, 300)}`);
  });
  test('질감 구분: slash·pierce·mirror 는 고역, burst·hex·shadow 는 저역 우세(원형끼리 소리가 달라야 한다)', () => {
    for (const n of ['slash', 'pierce', 'mirror']) assert.ok(bandRatio(get(`sfx_hit_${n}`), 1500, 22050) > 0.35, `${n} 고역 ${bandRatio(get(`sfx_hit_${n}`), 1500, 22050)}`);
    for (const n of ['burst', 'hex', 'shadow']) assert.ok(bandRatio(get(`sfx_hit_${n}`), 0, 400) > 0.35, `${n} 저역 ${bandRatio(get(`sfx_hit_${n}`), 0, 400)}`);
  });
  test('원형 음끼리 파형이 다르다(복붙 방지): 기본 17종의 에너지 지문은 모두 다르다', () => {
    const fp = new Set();
    for (const n of BASE17) {
      const r = get(n);
      fp.add([r.length, bandRatio(r, 0, 300).toFixed(2), bandRatio(r, 300, 1500).toFixed(2), bandRatio(r, 1500, 22050).toFixed(2)].join('|'));
    }
    assert.equal(fp.size, BASE17.length);
  });
});
