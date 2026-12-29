// FX25: 층별 배경 단계 · 엘리트/보스 변형 · 열기 진동 · 지도 진행 사다리 · 알파 상한(가독성).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ambienceFor, floorStage, heatVibe, drawAmbience, drawRidge, STAGES, MAX_ALPHA, VIGNETTE_MAX, SKY_BOTTOM } from '../../src/client/battle/v2/ambience.js';
import { ladderModel } from '../../src/client/runscreens/progress.js';

const ctxStub = () => {
  const calls = [];
  return { calls, globalAlpha: 1, fillStyle: '#000', fillRect(x, y, w, h) { calls.push({ x, y, w, h, a: this.globalAlpha, c: this.fillStyle }); } };
};

describe('층 단계', () => {
  test('막 안에서 층이 오를수록 4단계로 올라간다(단조 증가, 마지막 전투 3)', () => {
    const st = [];
    for (let row = 1; row <= 9; row++) st.push(floorStage(row, 10));
    assert.equal(st[0], 0);
    assert.equal(st[st.length - 1], STAGES - 1);
    for (let i = 1; i < st.length; i++) assert.ok(st[i] >= st[i - 1]);
    assert.deepEqual([...new Set(st)], [0, 1, 2, 3]);
  });
  test('단계마다 하늘 틴트·지평선·능선이 달라진다', () => {
    const a = [1, 4, 6, 9].map((row) => ambienceFor({ act: 1, row, rows: 10 }));
    assert.equal(new Set(a.map((x) => `${x.sky.color}|${x.horizon.color}`)).size, 4);
    for (let i = 1; i < a.length; i++) assert.ok(a[i].ridge > a[i - 1].ridge && a[i].horizon.alpha > a[i - 1].horizon.alpha);
  });
  test('3막(실내)은 능선이 없다, 막마다 틴트 팔레트가 다르다', () => {
    assert.equal(ambienceFor({ act: 3, row: 5, rows: 10 }).ridge, 0);
    const skies = [1, 2, 3].map((act) => ambienceFor({ act, row: 1, rows: 10 }).sky.color);
    assert.ok(new Set(skies).size >= 2);
    // UIQ2: 막마다 4단계 하늘 틴트 전체(색 순서)가 모두 다르다
    const sig = [1, 2, 3, 4].map((act) => [1, 4, 6, 9].map((row) => ambienceFor({ act, row, rows: 10 }).sky.color).join(','));
    assert.equal(new Set(sig).size, 4);
  });
});

describe('엘리트·보스·열기', () => {
  test('엘리트 = 붉은 틴트 + 짙은 테두리 어둠', () => {
    const n = ambienceFor({ act: 1, row: 4, rows: 10 });
    const e = ambienceFor({ act: 1, row: 4, rows: 10, kind: 'elite' });
    assert.equal(e.kind, 'elite');
    assert.equal(e.sky.color, 22);
    assert.ok(e.vignette.alpha > n.vignette.alpha * 2);
    assert.ok(e.vignette.glow);
  });
  test('보스 = 막별 고유 오버레이 + 단계 전환마다 팔레트 이동', () => {
    assert.deepEqual([1, 2, 3].map((act) => ambienceFor({ act, row: 10, rows: 10, kind: 'boss' }).pattern), ['spores', 'beams', 'scan']);
    const colors = [0, 1, 2, 3].map((phase) => ambienceFor({ act: 1, row: 10, rows: 10, kind: 'boss', phase }).sky.color);
    assert.equal(new Set(colors).size, 4);
    const b = ambienceFor({ act: 1, row: 10, rows: 10, kind: 'boss' });
    // UIQ2: 보스 비네트는 0.8 → 0.55(far 변형 배경이 보스를 말한다), 그래도 일반 전투보다는 짙다
    assert.equal(b.vignette.alpha, 0.55);
    assert.ok(b.vignette.alpha > ambienceFor({ act: 1, row: 8, rows: 10 }).vignette.alpha);
  });
  test('열기 ≥ 7 마젠타 틴트, ≥ 9 진동 2px, 효과 줄이기는 정적', () => {
    assert.equal(ambienceFor({ heat: 6 }).heat, null);
    assert.equal(ambienceFor({ heat: 7 }).heat.vib, 1);
    assert.equal(ambienceFor({ heat: 9 }).heat.vib, 2);
    const a = ambienceFor({ heat: 9 });
    const xs = new Set();
    for (let t = 0; t < 120; t++) xs.add(heatVibe(a, t, false));
    assert.ok([...xs].every((x) => Math.abs(x) <= 2) && xs.size > 1);
    for (let t = 0; t < 120; t++) assert.equal(heatVibe(a, t, true), 0);
    assert.equal(heatVibe(ambienceFor({ heat: 3 }), 10, false), 0);
  });
  test('진동은 느린 사인(주기 ≥ 0.5초) — 점멸 한도(초당 3회) 안', () => {
    const a = ambienceFor({ heat: 9 });
    let flips = 0;
    let prev = Math.sign(heatVibe(a, 0, false));
    for (let t = 1; t < 600; t++) { const s = Math.sign(heatVibe(a, t, false)); if (s && prev && s !== prev) flips++; if (s) prev = s; }
    assert.ok(flips / 10 / 2 <= 3, `초당 왕복 ${flips / 20}`);
  });
});

describe('가독성: 오버레이는 지면 띠 위쪽만, 알파 상한', () => {
  const kinds = [{}, { kind: 'elite' }, { kind: 'boss', phase: 3 }, { kind: 'boss', act: 3 }, { heat: 10 }];
  test('모든 변형에서 그리기 사각형은 y ∈ [52, 240], 한 겹 알파 ≤ 0.3(틴트)·0.85(비네트)', () => {
    for (const k of kinds) {
      const a = ambienceFor({ act: 1, row: 8, rows: 10, ...k });
      for (const reduceFx of [false, true]) {
        const g = ctxStub();
        drawAmbience(g, a, 77, { reduceFx });
        drawRidge(g, a, 77, { reduceFx });
        for (const c of g.calls) {
          assert.ok(c.y >= 52 - 1 && c.y + c.h <= SKY_BOTTOM + 1, `y ${c.y}+${c.h} (${JSON.stringify(k)})`);
          assert.ok(c.a <= VIGNETTE_MAX + 1e-9);
        }
      }
    }
    assert.ok(MAX_ALPHA <= 0.3);
  });
  test('효과 줄이기는 프레임마다 같은 그림(정적)', () => {
    const a = ambienceFor({ act: 1, row: 10, rows: 10, kind: 'boss', phase: 1, heat: 9 });
    const g1 = ctxStub();
    const g2 = ctxStub();
    drawAmbience(g1, a, 3, { reduceFx: true });
    drawAmbience(g2, a, 500, { reduceFx: true });
    assert.deepEqual(g1.calls, g2.calls);
  });
});

describe('지도 진행 사다리', () => {
  const map = { rows: 5, nodes: [
    { id: 'r1c0', row: 1 }, { id: 'r1c1', row: 1 }, { id: 'r2c0', row: 2 }, { id: 'r3c0', row: 3 }, { id: 'r4c0', row: 4 }, { id: 'boss', row: 5 },
  ] };
  const pos = { r1c0: { x: 0, y: 300 }, r1c1: { x: 0, y: 304 }, r2c0: { x: 0, y: 240 }, r3c0: { x: 0, y: 180 }, r4c0: { x: 0, y: 120 }, boss: { x: 0, y: 60 } };
  test('출발 전: 현재 0, 남은 층 = 전체', () => {
    const m = ladderModel(map, pos, null, []);
    assert.equal(m.current, 0);
    assert.equal(m.remaining, 5);
    assert.deepEqual(m.rows.map((r) => r.state), ['next', 'next', 'next', 'next', 'boss']);
    assert.equal(m.rows[0].y, 302);
  });
  test('3층에 서 있으면 1·2 지나옴, 3 지금, 4 남음, 5 보스', () => {
    const m = ladderModel(map, pos, 'r3c0', ['r1c0', 'r2c0', 'r3c0']);
    assert.deepEqual(m.rows.map((r) => r.state), ['done', 'done', 'current', 'next', 'boss']);
    assert.equal(m.current, 3);
    assert.equal(m.remaining, 2);
  });
  test('눈금 y 는 위로 갈수록 작아진다(지도 층 y 와 같다)', () => {
    const m = ladderModel(map, pos, 'r2c0', ['r1c0', 'r2c0']);
    for (let i = 1; i < m.rows.length; i++) assert.ok(m.rows[i].y < m.rows[i - 1].y);
  });
});
