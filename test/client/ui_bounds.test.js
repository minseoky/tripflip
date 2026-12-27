// FX10 회귀: (1) pick 모드 pouchView 의 확정·취소 버튼이 캔버스 안에서 항상 보이고(고르기 전엔 비활성) 서로·다른 위젯과 겹치지 않는다
// (2) 이벤트 결과 효과(run.event.fx)가 저장·복원(restoreRun)을 거쳐 결과 칩으로 재구성된다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { createRun, dispatchRun, restoreRun } from '../../src/shared/run.js';
import { createPouchViewScene } from '../../src/client/scenes/pouchview.js';
import { pickSpecFor } from '../../src/client/runscreens/pending.js';
import { summarizeEvents } from '../../src/client/runscreens/model.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);

const CANVAS = { x: 0, y: 0, w: 640, h: 360 };
const inside = (w) => w.x >= CANVAS.x && w.y >= CANVAS.y && w.x + w.w <= CANVAS.w && w.y + w.h <= CANVAS.h;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function openEventPending(id, choice, seed = 7) {
  let { run } = createRun(content, { seed, speciesId: 'SP_glim', dose: 0 });
  run = { ...run, gold: 200, screen: 'event', event: { id, chosen: null, result: null, success: null, toss: null } };
  const res = dispatchRun(content, run, { type: 'eventChoice', index: choice });
  return res;
}

function openPick(run, spec) {
  const ctx = {
    content, state: { run }, touch: false, debug: true, cycle: { reduceFx: false, clock: { rainbow: 0 } },
    audio: { playSfx() {} }, ui: { toast() {} }, scenes: { push() {}, pop() {} }, now: () => 0,
  };
  const scene = createPouchViewScene(ctx);
  scene.enter(ctx, { mode: 'pick', pick: spec });
  const widgets = () => [...ctx.debugUis].flatMap((u) => u.widgets()).filter((w) => !w.hidden);
  return { scene, widgets };
}

const COMMIT = /^(앞면|뒷면|제거|강화|합성|변환|교환|선택|리포지)(?!만)/; // '강화만'(필터)은 확정 버튼이 아니다

test('면의 대장간 pick: 고르기 전에도 확정 버튼(앞면/뒷면 강화)이 캔버스 안에 비활성으로 보인다', () => {
  const res = openEventPending('EV_forge_of_faces', 0);
  assert.equal(res.run.pending.kind, 'upgradeFace');
  const spec = pickSpecFor(res.run.pending);
  const { widgets } = openPick(res.run, spec);
  const commit = widgets().filter((w) => w.type === 'button' && COMMIT.test(w.label || ''));
  assert.ok(commit.length >= 2, `확정 버튼 ${commit.map((w) => w.label)}`);
  assert.ok(commit.every((w) => w.disabled), '고르기 전엔 비활성');
  for (const w of widgets()) assert.ok(inside(w) || w.type === 'list', `${w.type}:${w.label} 가 캔버스 밖`);
  const btns = widgets().filter((w) => w.type === 'button');
  for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) assert.equal(overlap(btns[i], btns[j]), 0, `${btns[i].label}↔${btns[j].label} 겹침`);
});

test('pick 모드 pouchView: 코인을 고르면 확정 버튼이 활성화된다(모든 pick 종류)', () => {
  for (const [id, choice] of [['EV_forge_of_faces', 0], ['EV_forge_of_faces', 1], ['EV_mirror_booth', 0], ['EV_glitch_altar', 0], ['EV_coin_collector', 0]]) {
    const res = openEventPending(id, choice);
    const spec = res.run.pending ? pickSpecFor(res.run.pending) : null;
    if (!spec) continue;
    const { scene, widgets } = openPick(res.run, spec);
    const cell = scene.debugCells().find((c) => c.cand);
    assert.ok(cell, `${id} c${choice}: 후보 칸이 있어야 함`);
    const tap = (c) => { for (const t of ['pointermove', 'pointerdown', 'pointerup']) scene.onInput({ type: t, x: c.x, y: c.y, button: 0, pointerType: 'mouse' }); };
    tap(cell);
    if (spec.mode === 'merge') { // 합성은 두 장 — 둘째를 고르기 전엔 비활성
      assert.ok(widgets().filter((w) => w.label === '합성').every((w) => w.disabled));
      tap(scene.debugCells().find((c) => c.cand && c.inst !== cell.inst));
    }
    const commit = widgets().filter((w) => w.type === 'button' && COMMIT.test(w.label || '') && !w.disabled);
    assert.ok(commit.length >= 1, `${id} c${choice}: 선택 뒤 활성 확정 버튼 없음`);
    for (const w of widgets()) assert.ok(inside(w) || w.type === 'list', `${w.label} 캔버스 밖`);
  }
});

test('필수 pick(required)에는 닫기가 없고, 선택형(required:false)에는 닫기가 있다', () => {
  const res = openEventPending('EV_forge_of_faces', 0);
  const req = openPick(res.run, pickSpecFor(res.run.pending));
  assert.ok(!req.widgets().some((w) => w.label === '닫기'));
  const opt = openPick(res.run, { ...pickSpecFor(res.run.pending), required: false });
  assert.ok(opt.widgets().some((w) => w.label === '닫기' && !w.disabled));
});

test('이벤트 결과 효과는 run.event.fx 에 쌓이고 JSON 저장·복원 뒤에도 칩으로 재구성된다(면의 대장간)', () => {
  const res = openEventPending('EV_forge_of_faces', 0);
  const opt = res.run.pending.options[0];
  const done = dispatchRun(content, res.run, { type: 'choose', inst: opt.inst, face: opt.face });
  assert.equal(done.run.pending, null);
  assert.ok(done.run.event.fx && done.run.event.fx.some((e) => e.t === 'coinUpgraded'));
  const restored = restoreRun(content, JSON.parse(JSON.stringify(done.run)));
  const chips = summarizeEvents(restored.event.fx, content);
  assert.ok(chips.length >= 1 && /강화/.test(chips[0].text), JSON.stringify(chips));
});

test('모든 이벤트 선택지: 선택 뒤 효과가 있었다면 fx 가 비어 있지 않다(저장 복원 후 동일)', () => {
  for (const ev of raw.events.events) {
    ev.choices.forEach((_, i) => {
      let res;
      try { res = openEventPending(ev.id, i); } catch { return; }
      if (res.events[0] && res.events[0].t === 'rejected') return;
      let run = res.run;
      for (let k = 0; k < 6 && run.pending; k++) {
        const p = run.pending;
        const a = p.kind === 'upgradeFace' ? { type: 'choose', inst: p.options[0].inst, face: p.options[0].face }
          : p.kind === 'merge' ? { type: 'choose', a: p.options[0].insts[0], b: p.options[0].insts[1] }
            : p.kind === 'coinChoice' || p.kind === 'relicChoice' ? { type: 'choose', index: 0 }
              : p.kind === 'itemReplace' ? { type: 'choose', skip: true }
                : p.kind === 'loseRelic' ? { type: 'choose', relicId: p.options[0] }
                  : { type: 'choose', inst: p.options[0] };
        const r = dispatchRun(content, run, a);
        if (r.events[0] && r.events[0].t === 'rejected') break;
        run = r.run;
      }
      if (!run.event || run.pending) return;
      const expected = summarizeEvents(res.events.filter((e) => !['shopOpened', 'choiceOpened', 'rewardReady'].includes(e.t)), content).length;
      assert.ok((run.event.fx || []).length >= expected, `${ev.id} c${i}: fx ${(run.event.fx || []).length} < 요약 ${expected}`);
      const back = restoreRun(content, JSON.parse(JSON.stringify(run)));
      assert.deepEqual(back.event.fx || [], run.event.fx || []);
    });
  }
});
