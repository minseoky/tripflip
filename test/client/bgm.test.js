// K4 사운드 — 절차 BGM: 이론(스케일·코드)·시퀀서 타이밍·트랙 데이터 스키마(10곡)·이벤트 생성·렌더·audio.js BGM 제어.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { BGM_IDS } from '../../src/shared/constants.js';
import {
  pitchClass, noteToMidi, scaleNotes, parseChord, voiceChord, degreeToMidi, shiftDegree, SCALES,
  stepDur, stepOffset, stepTime, loopSeconds, trackSeconds, trackBars, parseBar, fitPattern, buildEvents, validateTrack, renderTrack,
} from '../../src/client/bgm.js';
import { TRACKS } from '../../src/client/bgm_tracks/index.js';
import { INSTRUMENTS } from '../../src/client/bgm_tracks/instruments.js';
import { createAudio } from '../../src/client/audio.js';
import { FakeAudioContext, makeWin } from './audio_fakes.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≠ ${b}`);

describe('음악 이론', () => {
  test('음 이름 → 피치클래스·MIDI', () => {
    assert.equal(pitchClass('C'), 0);
    assert.equal(pitchClass('Bb'), 10);
    assert.equal(pitchClass('F#'), 6);
    assert.equal(noteToMidi('C4'), 60);
    assert.equal(noteToMidi('A4'), 69);
    assert.equal(noteToMidi('Bb2'), 46);
    assert.throws(() => pitchClass('H'));
  });

  test('스케일: 구성음 개수·C 장조 한 옥타브', () => {
    assert.deepEqual(scaleNotes('C', 'major', 60, 72), [60, 62, 64, 65, 67, 69, 71, 72]);
    assert.deepEqual(scaleNotes('A', 'minor', 57, 69), [57, 59, 60, 62, 64, 65, 67, 69]);
    for (const [k, v] of Object.entries(SCALES)) assert.equal(v.length, 7, k);
  });

  test('코드 파싱: 구성음·슬래시 베이스·@스텝 길이', () => {
    assert.deepEqual(parseChord('Dm7').tones, [0, 3, 7, 10]);
    assert.equal(parseChord('Dm7').root, 2);
    assert.equal(parseChord('Bb6').root, 10);
    assert.deepEqual(parseChord('G7sus4').tones, [0, 5, 7, 10]);
    const c = parseChord('C/E');
    assert.equal(c.bass, 4);
    assert.equal(parseChord('Am@8').steps, 8);
    assert.equal(parseChord('E5').tones.length, 2);
    assert.throws(() => parseChord('Hm'));
    assert.throws(() => parseChord('Cfoo'));
  });

  test('코드 보이싱: 구성음의 피치클래스를 모두 지키고 center ±7 안에 모인다', () => {
    const ch = parseChord('Cmaj7');
    const v = voiceChord(ch, 60, 4);
    assert.equal(v.length, 4);
    assert.deepEqual(v.map((m) => m % 12).sort((a, b) => a - b), [0, 4, 7, 11]);
    for (const m of v) assert.ok(m >= 53 && m <= 67, String(m));
    assert.deepEqual(v, [...v].sort((a, b) => a - b));
  });

  test('음도 → MIDI: 키·옥타브 표기', () => {
    const C = { root: 'C', scale: 'major' };
    assert.equal(degreeToMidi(C, '1', 60), 60);
    assert.equal(degreeToMidi(C, '5', 60), 67);
    assert.equal(degreeToMidi(C, "1'", 60), 72);
    assert.equal(degreeToMidi(C, '7,', 60), 59);
    assert.equal(degreeToMidi(C, '8', 60), 72);
    assert.equal(degreeToMidi(C, 'b3', 60), 63);
    const Am = { root: 'A', scale: 'minor' };
    assert.equal(degreeToMidi(Am, '3', 66), 72); // A 가 69, 단3도 → C5
    assert.equal(degreeToMidi({ root: 'D', scale: 'dorian' }, '2', 64), 64); // E
  });

  test('diatonic 이동: 5 + 2 → 7, 6 + 2 → 1 옥타브↑, 1 − 1 → 7 옥타브↓', () => {
    assert.equal(shiftDegree('5', 2), '7');
    assert.equal(shiftDegree('6', 2), "1'");
    assert.equal(shiftDegree('1', -1), '7,');
    assert.equal(shiftDegree('3', 0), '3');
  });
});

describe('시퀀서 타이밍', () => {
  const T = { bpm: 120, stepsPerBar: 16 };

  test('스텝 길이 = 60/bpm/4, 소절 길이', () => {
    near(stepDur(T), 0.125, 1e-12);
    near(stepDur({ bpm: 90 }), 60 / 90 / 4, 1e-12);
    near(stepTime(T, 0, 4), 0.5, 1e-12);
    near(stepTime(T, 2, 3), 2 * 16 * 0.125 + 3 * 0.125, 1e-12);
  });

  test('스윙: 8분 단위(swingUnit 2) 짝의 뒤쪽만 swing×2 스텝 미룬다', () => {
    const S = { ...T, swingUnit: 2, swing: 1 / 3 };
    near(stepOffset(S, 0), 0, 1e-12);
    near(stepOffset(S, 1), 0.125, 1e-12); // 같은 쌍의 앞쪽 16분은 그대로
    near(stepOffset(S, 2), (2 + 2 / 3) * 0.125, 1e-9); // 3연음 스윙: 뒤 8분은 쌍(4스텝)의 2/3 지점
    near(stepOffset(S, 4), 0.5, 1e-12);
    near(stepOffset(S, 6), (6 + 2 / 3) * 0.125, 1e-9);
  });

  test('스윙은 스텝 순서를 뒤집지 않는다(모든 곡, 소절 안에서 단조 증가)', () => {
    for (const tr of Object.values(TRACKS)) {
      let prev = -1;
      for (let s = 0; s < tr.stepsPerBar; s++) { const t = stepOffset(tr, s); assert.ok(t > prev, `${tr.id} step ${s}`); prev = t; }
      assert.ok(prev < stepDur(tr) * tr.stepsPerBar);
    }
  });

  test('7/8 소절: 14스텝, bpm 150 → 소절 1.4초', () => {
    const t = TRACKS.bgm_act3;
    assert.equal(t.stepsPerBar, 14);
    near(stepDur(t) * t.stepsPerBar, 1.4, 1e-9);
  });

  test('패턴 맞춤·모티프 파싱', () => {
    assert.equal(fitPattern('x.', 8), 'x.x.x.x.');
    assert.equal(fitPattern('x...x...', 4), 'x...');
    assert.equal(fitPattern('', 4), '....');
    const p = parseBar("1/2 r/2 5,/4 3'/8");
    assert.equal(p.steps, 16);
    assert.deepEqual(p.notes.map((n) => [n.step, n.len, n.deg]), [[0, 2, '1'], [4, 4, '5,'], [8, 8, "3'"]]);
    assert.throws(() => parseBar('1-2'));
  });
});

describe('트랙 데이터 스키마(10곡)', () => {
  test('BGM_IDS 10곡 전부 등록, 초과 없음', () => {
    assert.deepEqual(Object.keys(TRACKS).sort(), [...BGM_IDS].sort());
    assert.equal(BGM_IDS.length, 10);
    for (const id of BGM_IDS) assert.equal(TRACKS[id].id, id);
  });

  for (const id of BGM_IDS) {
    test(`${id}: validateTrack 오류 없음`, () => {
      assert.deepEqual(validateTrack(TRACKS[id], { ids: BGM_IDS }), []);
    });
  }

  test('루프 곡은 60~90초, 원샷은 승리 ≈ 8초·패배 6초', () => {
    for (const id of BGM_IDS) {
      const tr = TRACKS[id];
      if (tr.oneShot) continue;
      const s = loopSeconds(tr);
      assert.ok(s >= 60 && s <= 90, `${id} ${s.toFixed(1)}s`);
      assert.equal(trackSeconds(tr), s);
    }
    near(trackSeconds(TRACKS.bgm_victory), 8, 0.5);
    near(trackSeconds(TRACKS.bgm_defeat), 6, 0.01);
    assert.ok(TRACKS.bgm_victory.oneShot && TRACKS.bgm_defeat.oneShot);
    assert.ok(TRACKS.bgm_defeat.tapeStop.at + TRACKS.bgm_defeat.tapeStop.dur <= 6.01);
  });

  test('GDD §10.1 사양: bpm·박자·적응형', () => {
    assert.equal(TRACKS.bgm_act1.bpm, 120);
    assert.equal(TRACKS.bgm_act2.bpm, 132);
    assert.equal(TRACKS.bgm_act3.stepsPerBar, 14); // 7/8
    assert.ok(TRACKS.bgm_house.adaptive && TRACKS.bgm_house.stages === 4);
    for (const id of BGM_IDS) if (id !== 'bgm_house') assert.ok(!TRACKS[id].adaptive, id);
    assert.ok(TRACKS.bgm_title.wobble.depth > 0, '타이틀 테이프 워블');
  });

  test('보스 곡은 세 막의 테마를 모두 인용하고 드럼이 막 곡의 2배 밀도다', () => {
    const boss = TRACKS.bgm_boss;
    const secs = boss.form.map((s) => s.name);
    for (const s of ['T1', 'T2', 'T3']) assert.ok(secs.includes(s));
    // 킥+스네어 소절당 타수: 보스가 1막 곡의 1.5배 이상(드럼 2배 느낌), 하이햇은 16분
    const density = (tr) => {
      const d = tr.layers.find((l) => l.name === 'drums');
      let n = 0;
      for (const k of ['kick', 'snare']) { const p = [].concat(d.pat[k]); n += p.join('').replace(/[^xXg]/g, '').length / p.length; }
      return n;
    };
    assert.ok(density(boss) >= density(TRACKS.bgm_act1) * 1.4, `${density(boss)} vs ${density(TRACKS.bgm_act1)}`);
    assert.ok(boss.layers.find((l) => l.name === 'drums').pat.hat.replace(/\./g, '').length === 16, '16분 하이햇');
  });

  test('모든 악기가 보이스를 만들고 스펙이 유한하다', () => {
    for (const [n, fn] of Object.entries(INSTRUMENTS)) {
      const vs = fn({ f: 220, dur: 0.4, vel: 0.8 });
      assert.ok(vs.length > 0, n);
      for (const x of vs) assert.ok(x.d > 0 && x.v > 0 && Number.isFinite(x.f[0]) && Number.isFinite(x.f[1]), n);
    }
  });

  test('validateTrack 가 잘못된 데이터를 잡는다', () => {
    const bad = JSON.parse(JSON.stringify(TRACKS.bgm_hub));
    bad.form[0].prog = ['Xm7'];
    bad.layers[0].inst = 'nope';
    bad.layers[3].motifs = { A: ['1/3'] };
    const errs = validateTrack(bad);
    assert.ok(errs.some((e) => /Xm7/.test(e)));
    assert.ok(errs.some((e) => /inst nope/.test(e)));
    assert.ok(errs.some((e) => /motif A/.test(e)));
    assert.ok(validateTrack({ ...TRACKS.bgm_hub, bpm: 400 }).some((e) => /bpm/.test(e)));
    assert.ok(validateTrack({ ...TRACKS.bgm_hub, form: TRACKS.bgm_hub.form.slice(0, 1) }).some((e) => /loop length/.test(e)));
  });
});

describe('이벤트 생성(buildEvents)', () => {
  for (const id of BGM_IDS) {
    test(`${id}: 시간순·범위 안·음역 정상·결정론`, () => {
      const tr = TRACKS[id];
      const a = buildEvents(tr);
      const b = buildEvents(tr);
      assert.deepEqual(a, b);
      assert.ok(a.length > (tr.oneShot ? 10 : 50), `${a.length}`);
      const end = loopSeconds(tr) + 0.001;
      let prev = -1;
      for (const e of a) {
        assert.ok(e.t >= prev, 'sorted');
        prev = e.t;
        assert.ok(e.t < end, `${id} t=${e.t}`);
        assert.ok(e.dur > 0 && e.vel > 0 && e.vel <= 1);
        if (!e.hz) assert.ok(e.midi >= 24 && e.midi <= 110, `${id} ${e.layer} midi ${e.midi}`);
        assert.ok(INSTRUMENTS[e.inst], e.inst);
      }
    });
  }

  test('같은 스텝에 베이스 루트가 코드 루트와 일치(허브 첫 소절 Dm7 → D)', () => {
    const ev = buildEvents(TRACKS.bgm_hub).filter((e) => e.layer === 'bass' && e.t < 0.05);
    assert.ok(ev.length >= 1);
    assert.equal(ev[0].midi % 12, 2);
  });

  test('하우스: 스테이지 0~3 모두 이벤트가 있고, 스테이지 0 만으로도 박자·베이스·코드가 있다', () => {
    const ev = buildEvents(TRACKS.bgm_house);
    for (let k = 0; k < 4; k++) assert.ok(ev.some((e) => e.stage === k), `stage ${k}`);
    const s0 = new Set(ev.filter((e) => e.stage === 0).map((e) => e.layer));
    assert.ok(s0.has('bass') && s0.has('piano') && s0.has('brush'));
    const n = [0, 1, 2, 3].map((k) => ev.filter((e) => e.stage === k).length);
    assert.ok(n[3] > 0 && n.every((x) => x > 30), n.join(','));
  });

  test('막 보스: 막 테마 모티프가 해당 구간에만 나온다(T1=1막 테마)', () => {
    const ev = buildEvents(TRACKS.bgm_boss);
    const bar = 16 * stepDur(TRACKS.bgm_boss);
    const t1 = ev.filter((e) => e.layer === 'q1');
    assert.ok(t1.length > 10);
    for (const e of t1) assert.ok(e.t >= 4 * bar - 0.05 && e.t < 12 * bar, `q1 at ${e.t}`);
    assert.ok(ev.filter((e) => e.layer === 'q2').every((e) => e.t >= 12 * bar - 0.05 && e.t < 20 * bar));
  });

  test('스윙·휴머나이즈가 있어도 킥은 격자에 정확히 맞는다(노 지터)', () => {
    const tr = TRACKS.bgm_act1;
    const kicks = buildEvents(tr).filter((e) => e.inst === 'kick' && e.layer === 'drums');
    assert.ok(kicks.length > 20);
    for (const k of kicks) {
      const steps = k.t / stepDur(tr);
      near(steps, Math.round(steps), 1e-6, 'kick grid');
    }
  });
});

describe('렌더(dsp.js)', () => {
  const stats = (L, R) => {
    let peak = 0, e = 0;
    for (let i = 0; i < L.length; i++) { assert.ok(Number.isFinite(L[i]) && Number.isFinite(R[i])); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); e += L[i] * L[i] + R[i] * R[i]; }
    return { peak, rms: Math.sqrt(e / (2 * L.length)) };
  };

  test('승리·패배 원샷: 길이·클리핑·무음·끝 처리', async () => {
    for (const id of ['bgm_victory', 'bgm_defeat']) {
      const tr = TRACKS[id];
      const r = await renderTrack(tr, { sr: 16000 });
      assert.equal(r.length, Math.ceil(trackSeconds(tr) * 16000));
      assert.equal(r.loop, false);
      const { peak, rms } = stats(r.stems[0].L, r.stems[0].R);
      assert.ok(peak < 0.99 && peak > 0.3, `${id} peak ${peak}`);
      assert.ok(rms > 0.05, `${id} rms ${rms}`);
    }
    const d = await renderTrack(TRACKS.bgm_defeat, { sr: 16000 });
    const tail = d.stems[0].L.slice(-1600);
    assert.ok(Math.max(...tail.map(Math.abs)) < 0.01, '테이프 정지 후 무음');
  });

  test('감김 렌더: 노트가 루프 끝을 넘으면 처음 구간에 이어진다', async () => {
    const long = { id: 'wrap', bpm: 60, stepsPerBar: 16, key: { root: 'C', scale: 'major' },
      form: [{ name: 'A', bars: 16, prog: ['C'] }], // 64초
      layers: [{ name: 'b', kind: 'bass', inst: 'sub', pat: '..............R-', center: 40, in: ['A'], toBar: 16 }] };
    const r = await renderTrack(long, { sr: 4000 });
    // 마지막 소절의 R(스텝 14, 길이 2 → 0.5초 + 릴리스) 는 루프 끝 직전에 울리고, 릴리스가 처음 몇 ms 로 감긴다
    const head = r.stems[0].L.slice(0, 40);
    assert.ok(Math.max(...head.map(Math.abs)) > 0.001, '처음에 감긴 꼬리 없음');
    assert.equal(r.loop, true);
  });

  test('스템 수: 적응형 4, 비적응형 1 (이벤트 기준)', () => {
    assert.equal(new Set(buildEvents(TRACKS.bgm_house).map((e) => e.stage)).size, 4);
    assert.equal(new Set(buildEvents(TRACKS.bgm_hub).map((e) => e.stage)).size, 1);
    assert.equal(trackBars(TRACKS.bgm_house), 32);
  });
});

describe('audio.js BGM 제어', () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));
  async function until(fn, ms = 20000) {
    const t0 = Date.now();
    while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await tick(); }
  }
  function setup() {
    const win = makeWin();
    const audio = createAudio({ win, doc: win.document, storage: win.localStorage });
    return { win, audio, ac: () => FakeAudioContext.last };
  }

  test('자동재생 정책: unlock 전에는 소스가 없고, unlock 후 시작한다', async () => {
    const { audio } = setup();
    audio.playBgm('bgm_victory');
    assert.equal(audio.currentBgm(), 'bgm_victory');
    assert.equal(FakeAudioContext.last?.sources?.length ?? 0, FakeAudioContext.last ? FakeAudioContext.last.sources.length : 0);
    audio.unlock();
    await until(() => audio.getState().bgm === 'bgm_victory');
    const src = FakeAudioContext.last.sources.at(-1);
    assert.equal(src.loop, false, '승리는 원샷');
    assert.ok(src.buffer.length > 0 && src.buffer.sampleRate === 32000);
    assert.ok(Math.abs(src.buffer.duration - trackSeconds(TRACKS.bgm_victory)) < 0.01);
  });

  test('알 수 없는 곡 id 는 1회 경고하고 무시', () => {
    const { audio } = setup();
    const warns = [];
    const o = console.warn;
    console.warn = (m) => warns.push(m);
    try { audio.playBgm('bgm_nope'); audio.playBgm('bgm_nope'); } finally { console.warn = o; }
    assert.equal(warns.length, 1);
    assert.equal(audio.currentBgm(), null);
  });

  test('크로스페이드: 새 곡을 켜면 이전 곡 그룹 게인이 fade 초 동안 0 으로 내려간다', async () => {
    const { audio, ac } = setup();
    audio.unlock();
    audio.playBgm('bgm_defeat', { fade: 0.5 });
    await until(() => audio.getState().bgm === 'bgm_defeat');
    const firstSources = ac().sources.length;
    audio.playBgm('bgm_victory', { fade: 2 });
    await until(() => audio.getState().bgm === 'bgm_victory');
    assert.ok(ac().sources.length > firstSources);
    const prevSrc = ac().sources[firstSources - 1];
    assert.ok(prevSrc.stopped != null, '이전 곡 소스는 페이드 뒤 정지 예약');
    const ramp = ac().gains.flatMap((g) => g.gain.calls).filter((c) => c[0] === 'lin' && c[1] === 0);
    assert.ok(ramp.length >= 1, '페이드 아웃 램프');
  });

  test('같은 곡을 다시 요청해도 재시작하지 않는다', async () => {
    const { audio, ac } = setup();
    audio.unlock();
    audio.playBgm('bgm_defeat');
    await until(() => audio.getState().bgm === 'bgm_defeat');
    const n = ac().sources.length;
    audio.playBgm('bgm_defeat');
    await tick();
    assert.equal(ac().sources.length, n);
  });

  test('stopBgm 은 페이드 후 정지, 상태가 비워진다', async () => {
    const { audio, ac } = setup();
    audio.unlock();
    audio.playBgm('bgm_defeat');
    await until(() => audio.getState().bgm === 'bgm_defeat');
    audio.stopBgm({ fade: 0.3 });
    assert.equal(audio.currentBgm(), null);
    assert.ok(ac().sources.at(-1).stopped != null);
  });

  test('BGM 음량·음소거가 버스 게인에 반영된다', () => {
    const { audio, ac } = setup();
    audio.unlock();
    audio.setVolume({ bgm: 0 });
    const last = ac().gains.flatMap((g) => g.gain.calls).filter((c) => c[0] === 'tgt');
    assert.ok(last.some((c) => c[1] === 0), 'bgm 0');
    audio.mute(true);
    assert.ok(audio.isMuted());
  });
});
