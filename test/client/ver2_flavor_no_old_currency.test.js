// VER2: v2 화면에 나오는 flavor 풀(상점 딜러 대사·허브 세계관 팁)에 재화 옛 이름 「별빛 조각」이 남지 않는다(CUR1 이 놓친 data/flavor.json 2곳).
// flavor.tips(v1 규칙 전용 팁)는 v1 동결이라 대상이 아니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const flavor = JSON.parse(readFileSync(new URL('../../data/flavor.json', import.meta.url), 'utf8'));

test('상점 딜러 대사·허브 세계관 팁에 「별빛 조각」 없음', () => {
  const pools = [...Object.values(flavor.shop || {}).flat(), ...(flavor.loreTips || [])].filter((s) => typeof s === 'string');
  assert.ok(pools.length > 20);
  assert.deepEqual(pools.filter((s) => s.includes('별빛 조각')), []);
});
