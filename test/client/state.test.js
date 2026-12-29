// state.js(세이브 보관·설정 적용·런 저장) + nav.js(런 화면↔씬) + logo 글리치 규칙.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../../src/client/state.js';
import { sceneForRunScreen, SCENE_FOR_SCREEN, runSummaryLine } from '../../src/client/nav.js';
import { logoGlitchAt } from '../../src/client/scenes/logo.js';
import { createSave } from '../../src/shared/save.js';
import { createSaveSync } from '../../src/client/savesync.js';

function mkState() {
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  let now = 1000;
  const api = { putSave: async () => ({ ok: true, status: 200, data: {} }), getSave: async () => ({ ok: false, status: 401 }) };
  const timers = { setTimeout: () => 0, clearTimeout: () => {} };
  const saveSync = createSaveSync({ api, storage, now: () => now, timers });
  saveSync.setGuest(true);
  const applied = [];
  const state = createState({ saveSync, now: () => now, onSettings: (s) => applied.push(s) });
  return { state, store, applied, tick: () => { now += 10; } };
}

test('loadSave: 없으면 새 세이브, 설정을 적용 훅으로 알린다', () => {
  const { state, applied } = mkState();
  const s = state.loadSave();
  assert.equal(s.version, 1);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].bgm, 0.6);
});

test('patchSettings: 저장·적용, 알 수 없는 키는 throw', () => {
  const { state, applied, store } = mkState();
  state.loadSave();
  state.patchSettings({ bgm: 0.25, reduceFx: true });
  assert.equal(state.settings.bgm, 0.25);
  assert.equal(applied.at(-1).reduceFx, true);
  assert.equal(JSON.parse(store.get('tripflip.save')).settings.reduceFx, true);
  assert.throws(() => state.patchSettings({ nope: 1 }), /BAD_ARG|알 수 없는/);
});

test('commitRun: pending(선택 대기)도 세이브에 저장(SV1), endRun 은 비움', () => {
  const { state, store } = mkState();
  state.loadSave();
  const run = { v: 1, seed: '1', speciesId: 'SP_glim', screen: 'map', pending: null, hp: 10, maxHp: 10 };
  assert.equal(state.commitRun(run), true);
  assert.equal(state.run, run);
  assert.equal(JSON.parse(store.get('tripflip.save')).run.speciesId, 'SP_glim');
  assert.equal(state.savedRun().screen, 'map');
  const pending = { ...run, screen: 'event', pending: { kind: 'coinChoice' } };
  assert.equal(state.commitRun(pending), true);
  assert.equal(state.savedRun().screen, 'event'); // SV1: 선택 창이 열린 상태 그대로 저장
  assert.equal(state.savedRun().pending.kind, 'coinChoice');
  state.endRun();
  assert.equal(state.run, null);
  assert.equal(state.savedRun(), null);
});

test('codex: 합집합 추가', () => {
  const { state } = mkState();
  state.loadSave();
  state.codex({ species: ['SP_glim'] });
  state.codex({ species: ['SP_glim', 'SP_moog'] });
  assert.deepEqual(state.save.codex.species, ['SP_glim', 'SP_moog']);
});

test('setSave: 정규화된 세이브를 돌려준다', () => {
  const { state } = mkState();
  state.loadSave();
  const s = state.setSave({ ...createSave({ now: 5 }), profile: { ...createSave().profile, nick: '플리퍼' } });
  assert.equal(s.profile.nick, '플리퍼');
});

test('nav: 런 화면 → 씬 ID 는 계약 §18.1 씬과 1:1', () => {
  assert.deepEqual(Object.keys(SCENE_FOR_SCREEN), ['map', 'battle', 'reward', 'shop', 'rest', 'event', 'over']);
  assert.equal(sceneForRunScreen('map'), 'runMap');
  assert.equal(sceneForRunScreen('over'), 'result');
  assert.equal(sceneForRunScreen('???'), 'hub');
  assert.equal(runSummaryLine(null), null);
  assert.equal(runSummaryLine({ outcome: 'defeat' }), null);
  assert.deepEqual(runSummaryLine({ speciesId: 'SP_glim', act: 2, hp: 30, maxHp: 70, gold: 9, dose: 1, stats: { floors: 12 } }), { speciesId: 'SP_glim', act: 2, floors: 12, actFloor: 0, hp: 30, maxHp: 70, gold: 9, dose: 1 });
});

test('logoGlitchAt: 120틱마다 6틱, 첫 주기는 건너뜀(초당 1회 이하)', () => {
  const on = [];
  for (let t = 0; t < 600; t++) if (logoGlitchAt(t)) on.push(t);
  assert.deepEqual(on.slice(0, 7), [120, 121, 122, 123, 124, 125, 240]);
  assert.equal(on.length, 24);
  assert.equal(logoGlitchAt(0), null);
});
