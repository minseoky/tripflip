// FX49 / P2-SV-9: 설정 UI 의 모든 항목 × 모든 선택지가 저장→검증→복원 왕복에서 보존된다(서버 validateSave·repairSave, 클라 setSettings).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSave, validateSave, repairSave, migrateSave, setSettings, ANIM_SPEEDS, SETTING_SCALES, SETTING_TIP_SIZES } from '../../src/shared/save.js';
import { SPEEDS, SCALES, TIP_SIZES } from '../../src/client/scenes/settings.js';

const CHOICES = {
  animSpeed: SPEEDS.map(([v]) => v),
  scale: SCALES.map(([v]) => v),
  tipSize: TIP_SIZES.map(([v]) => v),
  bgm: [0, 0.25, 1], sfx: [0, 0.5, 1],
  fastAnim: [true, false], reduceFx: [true, false], fullscreen: [true, false], colorAssist: [true, false], showProb: [true, false],
  tutorialHints: [true, false], diagLog: [true, false], rulesVersion: [1, 2], tutorialDone: [true, false], tutorialV2Seen: [true, false],
};

test('UI 선택지 == 검증 허용값(한 곳에서 정의)', () => {
  assert.deepEqual(CHOICES.animSpeed, [...ANIM_SPEEDS]);
  assert.deepEqual(CHOICES.scale, [...SETTING_SCALES]);
  assert.deepEqual(CHOICES.tipSize, [...SETTING_TIP_SIZES]);
  assert.ok(ANIM_SPEEDS.includes(3), '즉시(3)');
});

test('모든 설정 항목 × 모든 선택지: setSettings → validateSave 통과 → JSON 왕복 → repairSave 가 아무것도 버리지 않음', () => {
  for (const [k, vals] of Object.entries(CHOICES)) {
    for (const v of vals) {
      const saved = setSettings(createSave({ nick: 'a', now: 1 }), { [k]: v }, 2);
      const v1 = validateSave(saved);
      assert.ok(v1.ok, `${k}=${v}: ${JSON.stringify(v1.errors)}`);
      const back = JSON.parse(JSON.stringify(saved));
      assert.equal(back.settings[k], v);
      const rep = repairSave(back, 3);
      assert.deepEqual(rep.dropped, [], `${k}=${v} 가 repair 에서 버려짐`);
      assert.equal(rep.save.settings[k], v);
    }
  }
});

test('연출 속도 즉시: fastAnim 과 함께 저장해도 보존(설정 화면 onChange 와 같은 패치)', () => {
  const s = setSettings(createSave({ nick: 'a', now: 1 }), { animSpeed: 3, fastAnim: true }, 2);
  assert.ok(validateSave(s).ok);
  assert.equal(repairSave(JSON.parse(JSON.stringify(s)), 3).save.settings.animSpeed, 3);
});

test('옛 세이브 호환: animSpeed 없음 → 1, 옛 값 1·1.5·2 는 그대로, 엉뚱한 값은 거부', () => {
  const old = createSave({ nick: 'a', now: 1 });
  delete old.settings.animSpeed;
  assert.equal(migrateSave(old).settings.animSpeed, 1);
  for (const v of [1, 1.5, 2]) assert.ok(validateSave(setSettings(createSave({ nick: 'a', now: 1 }), { animSpeed: v }, 2)).ok);
  const bad = setSettings(createSave({ nick: 'a', now: 1 }), { animSpeed: 7 }, 2);
  assert.ok(!validateSave(bad).ok);
});
