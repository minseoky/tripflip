// FX4(DY-05): 보스 대사 컷인 — overlay.say 수명(틱·탭 넘기기·clear)과 Director.bossSay 가 bosses.json 의 lines 를 읽는지.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealRaw } from '../helpers/index.js';
import { createOverlay } from '../../src/client/battle/overlay.js';
import { Director } from '../../src/client/battle/director.js';

const raw = loadRealRaw();

test('overlay.say: 지정한 틱만 떠 있고 endSpeech/clear 로 즉시 끝난다(입력 차단 플래그 speaking)', () => {
  const o = createOverlay({ reduceFx: () => false });
  assert.equal(o.speaking, false);
  o.say({ name: '하우스', portrait: 'portrait_the_house', text: '새 판.' }, 5);
  assert.equal(o.speaking, true);
  for (let i = 0; i < 4; i++) o.update();
  assert.equal(o.speaking, true);
  o.update();
  assert.equal(o.speaking, false);
  o.say({ name: 'x', text: 'y' }, 100);
  o.endSpeech();
  assert.equal(o.speaking, false);
  o.say({ name: 'x', text: 'y' }, 100);
  o.clear(); // 연출 건너뛰기(afterSkip)도 컷인을 지운다
  assert.equal(o.speaking, false);
  o.intro('이름', '서술', 80);
  o.endSpeech(); // 탭 한 번에 이름 띠도 같이 넘긴다
  assert.equal(o.isIdle(), true);
});

function makeDirector(withRaw) {
  const said = [];
  const E = {
    ctx: { raw: withRaw ? raw : undefined, fx: {}, audio: {} },
    overlay: { say: (o, ticks) => said.push({ ...o, ticks }) },
  };
  return { dir: new Director(E), said };
}

test('Director.bossSay: 페이즈·격파 대사를 대표 보스의 lines 에서 읽고, 일반 적·없는 키는 false', () => {
  const { dir, said } = makeDirector(true);
  assert.equal(dir.bossSay('BOSS_the_house', 'phase2'), true);
  assert.equal(said[0].text, '새 판. 규칙은 내가 정해.');
  assert.equal(said[0].portrait, 'portrait_the_house');
  assert.equal(dir.bossSay('BOSS_choir_static_alto', 'ally', 90), true); // 개체 ID → 대표
  assert.equal(said[1].name, '정전기 성가대');
  assert.equal(said[1].ticks, 90);
  assert.equal(dir.bossSay('BOSS_slime_croupier', 'death'), true);
  assert.equal(dir.bossSay('EN_slime_slot', 'death'), false);
  assert.equal(dir.bossSay('BOSS_slime_croupier', 'phase9'), false);
  assert.equal(said.length, 3);
});

test('Director.bossSay: 데이터가 없는 환경(튜토리얼 샌드박스·구 세이브)에서도 예외 없이 false', () => {
  const { dir, said } = makeDirector(false);
  assert.equal(dir.bossSay('BOSS_the_house', 'phase2'), false);
  assert.equal(said.length, 0);
});
