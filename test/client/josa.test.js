import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa, josaQ } from '../../src/client/josa.js';
import { faceOddsPct } from '../../src/shared/toss.js';

test('josa: 받침에 따라 을/를·이/가·은/는·과/와·으로/로', () => {
  assert.equal(josa('소멸 별', '을/를'), '소멸 별을');
  assert.equal(josa('소모품', '을/를'), '소모품을');
  assert.equal(josa('시원한 바람', '을/를'), '시원한 바람을');
  assert.equal(josa('코인', '이/가'), '코인이');
  assert.equal(josa('유물', '이/가'), '유물이');
  assert.equal(josa('네온 잽', '은/는'), '네온 잽은');
  assert.equal(josa('주머니', '은/는'), '주머니는');
  assert.equal(josa('칩', '과/와'), '칩과');
  assert.equal(josa('방패', '과/와'), '방패와');
  assert.equal(josa('상점', '으로/로'), '상점으로');
  assert.equal(josa('지도', '으로/로'), '지도로');
  assert.equal(josa('서울', '으로/로'), '서울로');
});

test('josaQ: 따옴표 이름 뒤에도 이름 기준으로 붙는다', () => {
  assert.equal(josaQ('소멸 별', '을/를'), '「소멸 별」을');
  assert.equal(josaQ('네온 잽', '을/를'), '「네온 잽」을');
  assert.equal(josaQ('흔들 코인', '을/를'), '「흔들 코인」을');
  assert.equal(josaQ('바람', '이/가'), '「바람」이');
});

test('faceOddsPct: 합 100, 같은 입력은 같은 값(HW-10)', () => {
  for (let pH = 0; pH <= 100; pH += 1) for (const pE of [0, 2, 5, 17, 50]) {
    const o = faceOddsPct(pH, pE);
    assert.equal(o.H + o.T + o.E, 100, `${pH}/${pE}`);
    assert.ok(o.H >= 0 && o.T >= 0);
  }
  assert.deepEqual(faceOddsPct(65, 2), { H: 64, T: 34, E: 2 });
  assert.deepEqual(faceOddsPct(50, 2), { H: 49, T: 49, E: 2 });
});
