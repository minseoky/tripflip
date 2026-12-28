// FX43: 코인 툴팁·상세에 노란 "앞면(해): …·뒷면(달): …" 풀어쓰기 줄이 없다(전 코인 × 기본/상세 모델).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { coinTooltipModel } from '../../src/client/coininfo.js';
import { coinTipModelBasic, coinTipModel } from '../../src/client/gfx/coins.js';
import * as faces from '../../src/client/gfx/coinfaces.js';

const C = contentV2();
const ids = loadRawV2().coins.coins.map((c) => c.id);
const viewOf = (id) => C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
const BAD = /앞면\(해\)|뒷면\(달\)|앞면 효과 ·|뒷면 효과 ·/;

describe('풀어쓰기 줄 삭제 (FX43)', () => {
  test('모든 코인 × 기본/상세 모델에 앞면(해)/뒷면(달) 문자열 0', () => {
    for (const id of ids) {
      const v = viewOf(id);
      for (const m of [coinTooltipModel(v, { level: 'basic' }), coinTooltipModel(v, { level: 'detail' }), coinTipModelBasic(v, {}), coinTipModel(v, {})]) {
        assert.ok(!BAD.test(JSON.stringify(m)), id);
      }
    }
  });
  test('풀어쓰기 API 는 더 이상 내보내지 않는다', () => {
    for (const k of ['unfoldFace', 'unfoldLines', 'statusGrantLines', 'FACE_NAME']) assert.equal(faces[k], undefined, k);
  });
});
