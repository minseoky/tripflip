// K6 세이브 스키마 확장: settings.tutorialDone / tutorialHints / tutorialSeen(모두 선택 키 — 옛 세이브·서버 호환).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSave, validateSave, setSettings, migrateSave, repairSave, mergeSaves } from '../../src/shared/save.js';

const fresh = () => createSave({ nick: 'Tut_1', now: 1000, ageConfirmed: true });
const withSettings = (patch) => { const s = fresh(); s.settings = { ...s.settings, ...patch }; return s; };

test('새 세이브와 옛 세이브(선택 키 없음)는 그대로 유효하고 기본 설정 키는 늘지 않는다', () => {
  const s = fresh();
  assert.equal(validateSave(s).ok, true);
  assert.equal('tutorialDone' in s.settings, false);
  assert.equal('tutorialSeen' in s.settings, false);
  assert.equal(validateSave(migrateSave(s)).ok, true);
});

test('tutorialDone·tutorialHints 는 불리언만', () => {
  assert.equal(validateSave(withSettings({ tutorialDone: true, tutorialHints: false })).ok, true);
  for (const k of ['tutorialDone', 'tutorialHints']) {
    for (const bad of ['yes', 1, null]) {
      const r = validateSave(withSettings({ [k]: bad }));
      assert.equal(r.ok, false, `${k}=${bad}`);
      assert.ok(r.errors.some((e) => e.path === `settings.${k}`));
    }
  }
});

test('tutorialSeen: { 화면키: true } 만 허용(값 true·키 형식·64개 이하)', () => {
  assert.equal(validateSave(withSettings({ tutorialSeen: {} })).ok, true);
  assert.equal(validateSave(withSettings({ tutorialSeen: { map: true, coinDetail: true, bust: true, stWeak: true } })).ok, true, '화면 키(옛 세이브)와 개념 ID 가 함께 있어도 유효');
  for (const bad of [{ map: false }, { map: 1 }, { '1map': true }, { 'a-b': true }, { map: true, x: 'y' }, [], 'map', null]) {
    const r = validateSave(withSettings({ tutorialSeen: bad }));
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.errors.some((e) => e.path === 'settings.tutorialSeen'));
  }
  const many = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`k${i}`, true]));
  assert.equal(validateSave(withSettings({ tutorialSeen: many })).ok, false, '65개');
  assert.equal(validateSave(withSettings({ tutorialSeen: Object.fromEntries(Object.entries(many).slice(0, 64)) })).ok, true, '64개(개념 ID 한도)');
});

test('알 수 없는 설정 키는 여전히 거부', () => {
  const r = validateSave(withSettings({ tutorialWhat: true }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.path === 'settings.tutorialWhat' && e.code === 'UNKNOWN_KEY'));
});

test('setSettings: 세 키를 받는다(잘못된 tutorialSeen 은 BAD_ARG), 나머지 설정은 보존', () => {
  const s = fresh();
  const a = setSettings(s, { tutorialDone: true, tutorialHints: false, tutorialSeen: { map: true } }, 2000);
  assert.deepEqual([a.settings.tutorialDone, a.settings.tutorialHints, a.settings.tutorialSeen], [true, false, { map: true }]);
  assert.equal(a.settings.bgm, s.settings.bgm);
  assert.equal(a.updatedAt, 2000);
  assert.equal(validateSave(a).ok, true);
  assert.throws(() => setSettings(s, { tutorialSeen: { map: 'x' } }, 1), (e) => e.code === 'BAD_ARG');
  assert.throws(() => setSettings(s, { tutorialNope: 1 }, 1), (e) => e.code === 'BAD_ARG');
  assert.deepEqual(s.settings, fresh().settings, '원본 불변');
});

test('repairSave: 깨진 tutorialSeen 만 버리고 나머지 설정·세이브는 살린다', () => {
  const s = withSettings({ bgm: 0.3, tutorialDone: true, tutorialSeen: { map: 'bad' } });
  const r = repairSave(s, 5);
  assert.ok(r);
  assert.equal(validateSave(r.save).ok, true);
  assert.equal(r.save.settings.tutorialDone, true, '다른 선택 키는 유지');
  assert.equal('tutorialSeen' in r.save.settings, false);
  assert.equal(r.save.settings.bgm, 0.3);
});

test('mergeSaves: 더 최근 쪽 설정(튜토리얼 기록 포함)을 따른다', () => {
  const a = withSettings({ tutorialDone: true, tutorialSeen: { map: true } });
  a.updatedAt = 3000;
  const b = withSettings({});
  b.updatedAt = 2000;
  assert.deepEqual(mergeSaves(a, b).settings.tutorialSeen, { map: true });
  assert.equal(validateSave(mergeSaves(a, b)).ok, true);
  assert.equal(validateSave(mergeSaves(b, a)).ok, true);
});
