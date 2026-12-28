// FX38: 유물 카드·행·상세의 측정 후 배치 — 유물 전부(저주 포함)에서 칩·본문·대가가 서로 겹치지 않고 패널 안에 들어가며 패널이 화면 안에 있다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentV2, loadRawV2 } from '../helpers/c1_v2.js';
import { autoCardLayout, panelHeightFor, pickRowLayout, detailStack, chipRowWidth, hit, inside } from '../../src/client/runscreens/relic_fit.js';
import { rewardRight, rightRects, rectsOverlap, RIGHT_W } from '../../src/client/runscreens/reward_layout.js';
import { measureText } from '../../src/client/text.js';

const content = contentV2();
const rawRelics = loadRawV2().relics;
const list = (Array.isArray(rawRelics) ? rawRelics : rawRelics.relics).map((r) => content.getRelic(r.id));
const SCREEN = { x: 0, y: 0, w: 640, h: 360 };
const pieces = (L) => [['name', L.name], ['chips', L.chips], ['body', L.body], ['cost', L.cost], ['tag', L.tag]].filter(([, r]) => r && r.w > 0 && r.h > 0);

function noCross(L, label) {
  const ps = pieces(L);
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    assert.ok(!hit(ps[i][1], ps[j][1]), `${label}: ${ps[i][0]} × ${ps[j][0]} 교차 ${JSON.stringify([ps[i][1], ps[j][1]])}`);
  }
}

test('유물 95종 이상을 대상으로 한다', () => assert.ok(list.length >= 95, String(list.length)));

test('보상 자동 카드: 칩·이름·본문·대가가 교차하지 않고 패널 안에 있다', () => {
  for (const rel of list) {
    const L = autoCardLayout(rel, RIGHT_W);
    const panel = { x: 0, y: 0, w: RIGHT_W, h: L.h };
    noCross(L, rel.id);
    for (const [k, r] of pieces(L)) assert.ok(inside(r, panel), `${rel.id}: ${k} 가 패널 밖 ${JSON.stringify(r)} / ${L.h}`);
    assert.equal(panelHeightFor(rel, RIGHT_W), L.h);
  }
});

test('보상 오른쪽 열: 늘어난 카드·버튼·소모품이 화면 안에서 서로 겹치지 않는다', () => {
  for (const rel of list) {
    for (const hasItem of [false, true]) {
      const R = rewardRight({ relicMode: 'auto', relicN: 1, hasItem, hasGold: true, relicH: panelHeightFor(rel, RIGHT_W) });
      const rs = rightRects(R);
      for (const r of rs) assert.ok(inside(r, SCREEN), `${rel.id}: 화면 밖 ${JSON.stringify(r)}`);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) assert.ok(!rectsOverlap(rs[i], rs[j]), `${rel.id}: 우측 사각형 겹침 ${i},${j}`);
      assert.ok(R.relic.h >= panelHeightFor(rel, RIGHT_W) || hasItem, `${rel.id}: 카드가 필요한 높이보다 작다`);
    }
  }
});

test('선택형 행(3·2줄, 태그 유무): 교차 없음·행 안, 접힌 줄은 truncated 로 표시', () => {
  for (const rel of list) {
    for (const h of [63, 52, 44, 36]) {
      for (const tag of [false, true]) {
        const L = pickRowLayout(rel, RIGHT_W, h, { tag });
        const row = { x: 0, y: 0, w: RIGHT_W, h };
        noCross(L, `${rel.id}/${h}/${tag}`);
        for (const [k, r] of pieces(L)) assert.ok(inside(r, row), `${rel.id} h${h} tag${tag}: ${k} 가 행 밖 ${JSON.stringify(r)}`);
        // 이득 본문이 한 줄도 없는데 접힘 표시가 없으면 정보가 사라진다
        if (!L.body.n && L.gainL.lines.length && L.gainL.lines[0]) assert.ok(L.truncated, `${rel.id} h${h}: 본문이 사라졌는데 truncated 아님`);
      }
    }
  }
});

test('63px 행(보스 3택)에서는 최악 유물도 대가 줄이 보인다', () => {
  for (const rel of list) {
    const L = pickRowLayout(rel, RIGHT_W, 63, { tag: false });
    if (L.costL) assert.ok(L.cost && L.cost.n >= 1, `${rel.id}: 대가 줄이 접혔다`);
  }
});

test('상점 상세: 본문·대가가 바닥 안에 쌓이고 교차하지 않는다', () => {
  for (const rel of list) {
    const S = detailStack(rel, 340, { y0: 17, limit: 70 });
    assert.ok(S.body.y + S.body.h <= (S.cost ? S.cost.y : 1e9), `${rel.id}: 본문 × 대가`);
    if (S.cost) assert.ok(S.cost.y + S.cost.h <= 70, `${rel.id}: 대가가 상점 상세 바닥을 넘음 ${S.cost.y + S.cost.h}`);
    else assert.ok(S.body.y + S.body.h <= 70, `${rel.id}: 본문이 바닥을 넘음`);
    if (S.flavor && S.cost) assert.ok(S.flavor.y >= S.cost.y + S.cost.h, `${rel.id}: 설명 × 대가`);
  }
});

test('유물 상세(lg 이름) 머리줄: 이름 + 칩들이 상세 폭(330)을 넘지 않는다', () => {
  for (const rel of list) {
    const end = 100 + measureText(rel.name, 'lg') + chipRowWidth(rel) + 6;
    assert.ok(end <= 96 + 330, `${rel.id}: 머리줄 끝 ${end}`);
  }
});

test('panelHeightFor: 설명이 길수록 같거나 커진다', () => {
  const base = { id: 'x', name: '가', text: '가나다', manual: false, rarity: 'common' };
  const a = panelHeightFor(base, RIGHT_W);
  const b = panelHeightFor({ ...base, text: '가나다라마바사 '.repeat(14) }, RIGHT_W);
  assert.ok(b > a, `${a} → ${b}`);
});
