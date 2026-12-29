// FX62: 소모품 카드(보상·칸 교체)의 태그 칩이 이름·설명을 가리지 않는다 — 태그·이름·설명 사각형이 서로 교차하지 않고 카드 안에 든다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { itemRowLayout, ITEM_TAGS, ITEM_FULL_NOTE } from '../../src/client/runscreens/item_row.js';
import { rewardRight, RIGHT_W } from '../../src/client/runscreens/reward_layout.js';
import { measureText } from '../../src/client/text.js';

const items = JSON.parse(readFileSync('data/v2/items.json', 'utf8')).items;
const hit = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inCard = (r, w, h) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

// 카드 크기: 보상(폭 192, 높이는 rewardRight 가 정한 36~64 전부) · 칸 교체 선택(400×70)
const rewardHs = new Set();
for (const relicMode of ['none', 'auto', 'pick']) for (const relicN of [0, 1, 2, 3]) for (const itemNote of [false, true]) rewardHs.add(rewardRight({ relicMode, relicN, hasItem: true, itemNote }).rowH);
const SIZES = [...rewardHs].map((h) => [RIGHT_W, h]).concat([[400, 70]]);
const TAGS = ['', ITEM_TAGS.replace, ITEM_TAGS.slot(1), ITEM_TAGS.slot(3), ITEM_TAGS.plain];
const LONG = [{ id: 'LONG', name: '아주아주 긴 소모품 이름이에요', text: '판 위의 마지막 코인을 복제해요.' }];

test('태그 있음/없음 × 모든 소모품·긴 이름 × 모든 카드 크기: 영역이 겹치지 않는다', () => {
  for (const [w, h] of SIZES) for (const tag of TAGS) for (const it of [...items, ...LONG]) {
    const L = itemRowLayout(it, w, h, { tag });
    const where = `${it.id} ${w}x${h} tag=${tag}`;
    const boxes = [['tag', L.tag], ['name', L.name], ['body', L.body.n ? L.body : null]];
    for (const [n, b] of boxes) if (b) assert.ok(inCard(b, w, h), `${where}: ${n} 가 카드 밖 ${JSON.stringify(b)}`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!hit(boxes[i][1], boxes[j][1]), `${where}: ${boxes[i][0]}×${boxes[j][0]} 겹침`);
    assert.ok(L.name.lines.length >= 1 && L.name.lines.length <= 2, `${where}: 이름 줄 수`);
    assert.equal(!!L.tag, !!tag, `${where}: 태그 유무`);
  }
});

test('실제 소모품 15종 설명은 모든 카드 크기에서 줄 끊김 없이 전부 보인다', () => {
  for (const [w, h] of SIZES) for (const tag of TAGS) for (const it of items) {
    const L = itemRowLayout(it, w, h, { tag });
    assert.ok(!L.truncated, `${it.id} ${w}x${h} tag=${tag}: 설명이 잘림(줄 ${L.body.n}/${L.body.kl.lines.length})`);
  }
});

test('태그 칩은 이름 영역을 침범하지 않으며 짧다(교체)', () => {
  assert.ok(measureText(ITEM_TAGS.replace, 'sm') <= 30, '칩이 짧아야 한다');
  assert.ok(!ITEM_TAGS.replace.includes('받기'), '긴 문구는 카드 밖 안내줄로');
  const L = itemRowLayout(items[0], RIGHT_W, 64, { tag: ITEM_TAGS.replace });
  assert.ok(L.name.x + L.name.w <= L.tag.x, '이름 오른쪽 끝이 태그 왼쪽 끝 안쪽');
});

test('정적 가드: reward·pending 은 태그 문구를 item_row 상수에서만 쓴다', () => {
  const rw = readFileSync('src/client/scenes/reward.js', 'utf8');
  const pd = readFileSync('src/client/runscreens/pending.js', 'utf8');
  assert.ok(!/교체해서 받기/.test(rw + pd), '「교체해서 받기」 하드코딩 금지');
  assert.ok(!/번 칸 교체`/.test(pd), '`n번 칸 교체` 하드코딩 금지');
  assert.match(rw, /ITEM_TAGS/);
  assert.match(pd, /ITEM_TAGS/);
});

test('안내줄 자리: 카드 바로 아래·버튼 줄 위, 다른 오른쪽 영역과 겹치지 않는다', () => {
  for (const relicMode of ['none', 'auto', 'pick']) for (const relicN of [0, 1, 2, 3]) {
    if (relicMode !== 'none' && !relicN) continue;
    const R = rewardRight({ relicMode, relicN, hasItem: true, itemNote: true });
    assert.ok(R.itemNote && R.itemNote.y >= R.item.y + R.item.h && R.itemNote.y + R.itemNote.h <= R.skip.y, `${relicMode}${relicN}`);
    for (const k of ['gold', 'relic', 'relicSkip', 'item', 'skip', 'go']) assert.ok(!hit(R.itemNote, R[k]), `${relicMode}${relicN}: itemNote×${k}`);
    assert.ok(measureText(ITEM_FULL_NOTE, 'sm') <= R.itemNote.w, `안내줄 한 줄 폭 ${measureText(ITEM_FULL_NOTE, 'sm')} > ${R.itemNote.w}`);
  }
});
