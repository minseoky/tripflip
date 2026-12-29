// K4 사운드 — SFX 정의 완전성·합성 렌더 품질·audio.js 재생 제어(가짜 AudioContext).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SFX_NAMES } from '../../src/shared/constants.js';
import { SFX_DEFS, normalizeSfx, sfxDuration } from '../../src/client/sfx_defs.js';
import { renderSfx, SFX_RATE } from '../../src/client/sfx_render.js';
import { createAudio, semitoneRate } from '../../src/client/audio.js';
import { FakeAudioContext, makeWin } from './audio_fakes.js';

describe('SFX 정의 완전성', () => {
  test('SFX_DEFS 키 = constants.SFX_NAMES (GDD §10.2 전부, 초과·누락 없음)', () => {
    assert.deepEqual(Object.keys(SFX_DEFS).sort(), [...SFX_NAMES].sort());
    assert.equal(SFX_NAMES.length, 80); // 57 + FX65 타격 사운드 23
  });

  test('보이스 스펙 유효성(파형·주파수·시간·음량)', () => {
    const W = new Set(['sine', 'triangle', 'sawtooth', 'square', 'pulse', 'noise']);
    for (const name of SFX_NAMES) {
      const d = normalizeSfx(SFX_DEFS[name]);
      assert.ok(d.voices.length > 0, name);
      for (const x of d.voices) {
        assert.ok(W.has(x.w), `${name}: wave ${x.w}`);
        assert.ok(x.t >= 0 && x.d > 0 && x.v > 0 && x.v <= 1, `${name}: t/d/v`);
        if (x.w !== 'noise') assert.ok(x.f[0] > 0 && x.f[1] > 0 && x.f[0] < 20000, `${name}: f ${x.f}`);
        if (x.flt) assert.ok(x.flt.f[0] > 0 && x.flt.f[1] > 0, `${name}: flt`);
      }
      assert.ok(sfxDuration(SFX_DEFS[name]) <= 3, `${name} 길이`);
    }
  });

  test('코인 회전은 루프(0.5초), 그 밖은 원샷', () => {
    assert.equal(normalizeSfx(SFX_DEFS.sfx_coin_spin).loop, 0.5);
    for (const n of SFX_NAMES) if (n !== 'sfx_coin_spin') assert.ok(!normalizeSfx(SFX_DEFS[n]).loop, n);
  });
});

describe('SFX 렌더(dsp.js)', () => {
  const rendered = new Map();
  const get = (n) => { if (!rendered.has(n)) rendered.set(n, renderSfx(n, SFX_RATE)); return rendered.get(n); };

  test('55종 전부: 유한값·클리핑 없음·무음 아님·길이 규격', () => {
    for (const n of SFX_NAMES) {
      const r = get(n);
      let peak = 0, e = 0;
      for (let i = 0; i < r.length; i++) {
        assert.ok(Number.isFinite(r.L[i]) && Number.isFinite(r.R[i]), `${n} NaN@${i}`);
        peak = Math.max(peak, Math.abs(r.L[i]), Math.abs(r.R[i]));
        e += r.L[i] * r.L[i] + r.R[i] * r.R[i];
      }
      assert.ok(peak < 0.99, `${n} 피크 ${peak}`);
      assert.ok(peak > 0.2, `${n} 너무 작음 ${peak}`);
      assert.ok(Math.sqrt(e / (2 * r.length)) > 0.005, `${n} 무음`);
      assert.ok(Math.abs(r.length / SFX_RATE - sfxDuration(SFX_DEFS[n])) < 0.001, `${n} 길이`);
    }
  });

  test('결정론: 같은 이름은 같은 샘플', () => {
    const a = renderSfx('sfx_edge', SFX_RATE);
    const b = renderSfx('sfx_edge', SFX_RATE);
    assert.deepEqual(a.L, b.L);
  });

  test('큰 소리(타격·붕괴)가 UI 틱보다 크다(음량 위계)', () => {
    const rms = (r) => Math.sqrt(r.L.reduce((s, x) => s + x * x, 0) / r.length);
    const peak = (n) => get(n).L.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    assert.ok(peak('sfx_hit_heavy') > peak('sfx_ui_hover') * 1.5);
    assert.ok(peak('sfx_boss_phase') > peak('sfx_text_tick') * 1.5);
    assert.ok(rms(get('sfx_bust')) > rms(get('sfx_ui_hover')));
  });

  test('sfx_coin_spin 루프 이음매가 매끈하다(첫·끝 샘플 차 ≪ 진폭)', () => {
    const r = get('sfx_coin_spin');
    let peak = 0;
    for (let i = 0; i < r.length; i++) peak = Math.max(peak, Math.abs(r.L[i]));
    const jump = Math.abs(r.L[0] - r.L[r.length - 1]);
    assert.ok(jump < peak * 0.35, `이음매 ${jump} vs ${peak}`);
  });

  test('공명(sfx_resonance)은 semitones 로 단계별 피치를 올릴 수 있다(재생 속도)', () => {
    assert.ok(Math.abs(semitoneRate(12) - 2) < 1e-12);
    assert.ok(Math.abs(semitoneRate(2) - 2 ** (2 / 12)) < 1e-12);
    assert.equal(semitoneRate(0), 1);
  });
});

describe('audio.js SFX 재생', () => {
  function setup(opts = {}) {
    const win = makeWin();
    const audio = createAudio({ win, doc: win.document, storage: win.localStorage, random: opts.random || (() => 0.5) });
    const ac = () => FakeAudioContext.last;
    return { win, audio, ac };
  }

  test('unlock 전·음소거·알 수 없는 이름은 재생하지 않는다(알 수 없는 이름은 1회만 경고)', () => {
    const { audio } = setup();
    assert.equal(audio.playSfx('sfx_ui_click'), null);
    audio.unlock();
    assert.ok(audio.playSfx('sfx_ui_click'));
    audio.mute(true);
    assert.equal(audio.playSfx('sfx_ui_click'), null);
    audio.mute(false);
    const warns = [];
    const orig = console.warn;
    console.warn = (m) => warns.push(m);
    try { assert.equal(audio.playSfx('sfx_nope'), null); audio.playSfx('sfx_nope'); } finally { console.warn = orig; }
    assert.equal(warns.length, 1);
  });

  test('at(예약 시각)·semitones(피치)·vol 이 반영된다', () => {
    const { audio, ac } = setup();
    audio.unlock();
    FakeAudioContext.last.currentTime = 1;
    audio.playSfx('sfx_coin_land', { at: 3.5, semitones: 2, noJitter: true, vol: 0.5 });
    const src = ac().sources.at(-1);
    assert.equal(src.startedAt, 3.5);
    assert.ok(Math.abs(src.playbackRate.value - 2 ** (2 / 12)) < 1e-9);
    assert.equal(src.outGain.gain.value, 0.5);
    audio.playSfx('sfx_coin_land', { at: 0.2, noJitter: true });
    assert.ok(ac().sources.at(-1).startedAt >= 1, '과거 시각은 지금으로 당긴다');
  });

  test('같은 소리 반복 시 미세 랜덤 피치(±0.35 반음 이내)', () => {
    const rates = new Set();
    let k = 0;
    const { audio, ac } = setup({ random: () => [0.1, 0.9, 0.5, 0.3][k++ % 4] });
    audio.unlock();
    for (let i = 0; i < 4; i++) { audio.playSfx('sfx_ui_click'); rates.add(ac().sources.at(-1).playbackRate.value.toFixed(5)); }
    assert.ok(rates.size >= 3);
    for (const r of rates) assert.ok(Math.abs(12 * Math.log2(Number(r))) <= 0.351);
  });

  test('동시 발음 제한: 같은 소리 4개 초과 시 가장 오래된 것을 끈다, 전체 24개', () => {
    const { audio, ac } = setup();
    audio.unlock();
    for (let i = 0; i < 7; i++) audio.playSfx('sfx_hit_light', { noJitter: true });
    const buf = ac().sources.at(-1).buffer;
    const same = ac().sources.filter((s) => s.buffer === buf);
    assert.equal(same.length, 7);
    assert.equal(same.filter((s) => s.stopped == null).length, 4);
    for (let i = 0; i < 30; i++) audio.playSfx(i % 2 ? 'sfx_gold' : 'sfx_heal', { noJitter: true });
    assert.ok(audio.getState().voices <= 24);
  });

  test('루프 SFX(sfx_coin_spin)는 핸들로 끈다', () => {
    const { audio, ac } = setup();
    audio.unlock();
    const h = audio.playSfx('sfx_coin_spin');
    const src = ac().sources.at(-1);
    assert.equal(src.loop, true);
    h.stop(2);
    assert.ok(src.stopped != null);
  });

  test('루프 SFX 는 호출자가 끄지 않아도 안전장치로 자동 정지(무한 "띠띠띠" 방지)', () => {
    const { audio, ac } = setup();
    audio.unlock();
    audio.playSfx('sfx_coin_spin');
    const src = ac().sources.at(-1);
    assert.equal(src.loop, true);
    assert.ok(src.stopped != null, '루프 소스에 예약된 stop 시각이 있어야 한다');
    assert.ok(src.stopped > 0 && src.stopped <= ac().currentTime + 3.1, `stop 시각 ${src.stopped}`);
  });

  test('음량 설정이 버스 게인·저장소에 반영되고, 마스터 컴프레서가 연결된다', () => {
    const { audio, ac, win } = setup();
    audio.unlock();
    audio.setVolume({ sfx: 0.25, bgm: 0.4 });
    assert.deepEqual(audio.getVolume(), { bgm: 0.4, sfx: 0.25, mute: false });
    const saved = JSON.parse(win.localStorage.getItem('tripflip.audio'));
    assert.equal(saved.sfx, 0.25);
    assert.ok(ac().compressors.length === 1);
    const again = createAudio({ win: makeWin(), storage: win.localStorage });
    assert.equal(again.getVolume().sfx, 0.25);
  });

  test('탭이 숨겨지면 컨텍스트를 멈추고 돌아오면 재개한다', () => {
    const { audio, ac, win } = setup();
    audio.unlock();
    win.document.hidden = true;
    win.document.fire('visibilitychange');
    assert.equal(ac().state, 'suspended');
    win.document.hidden = false;
    win.document.fire('visibilitychange');
    assert.equal(ac().state, 'running');
    assert.equal(audio.playSfx('sfx_ui_click') !== null, true);
  });
});
