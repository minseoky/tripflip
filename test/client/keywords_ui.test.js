// 키워드 UI(K8): 패널 배치(화면 안·앵커 비가림)·패널 모델·상태 아이콘 설명·용어 사전 목록·강조 줄 분할.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeBeside, panelModel, rectsOverlap, keywordLines, PANEL_W } from '../../src/client/keywords/layout.js';
import { statusNowLine } from '../../src/client/keywords/status_tip.js';
import { glossaryRows, chipRects, FILTERS, GL } from '../../src/client/keywords/glossary_tab.js';
import { createKeywordIndex } from '../../src/shared/keywords.js';
import { STATUS_INFO } from '../../src/client/battle/model.js';
import { wrapText } from '../../src/client/text.js';
import { kwW } from '../../src/client/gfx/tipfont.js';

const raw = JSON.parse(readFileSync(new URL('../../data/keywords.json', import.meta.url), 'utf8'));
const kw = createKeywordIndex(raw);
const SCREEN = { w: 640, h: 360 };
const inside = (r, m = 4) => r.x >= m && r.y >= m && r.x + r.w <= SCREEN.w - m && r.y + r.h <= SCREEN.h - m;

test('placeBeside: 화면 안·툴팁과 앵커를 가리지 않는다(여러 위치 격자)', () => {
  const size = { w: PANEL_W, h: 74 };
  let clear = 0;
  let total = 0;
  for (let ax = 8; ax < 600; ax += 52) {
    for (let ay = 8; ay < 330; ay += 46) {
      const anchor = { x: ax, y: ay, w: 40, h: 56 };
      // 코인 툴팁과 같은 규칙: 앵커 오른쪽(안 들어가면 왼쪽), 세로 클램프
      let mx = ax + anchor.w + 6;
      if (mx + 168 > 636) mx = ax - 6 - 168;
      const main = { x: Math.max(4, mx), y: Math.max(4, Math.min(356 - 120, ay)), w: 168, h: 120 };
      const p = placeBeside(size, main, anchor);
      const r = { x: p.x, y: p.y, w: size.w, h: size.h };
      total++;
      assert.ok(inside(r), `화면 밖 ${JSON.stringify({ anchor, p })}`);
      if (p.clear) {
        clear++;
        assert.ok(!rectsOverlap(r, main) && !rectsOverlap(r, anchor), `겹침 ${JSON.stringify({ anchor, main, p })}`);
      }
    }
  }
  assert.ok(clear / total > 0.9, `겹치지 않는 자리를 찾은 비율 ${clear}/${total}`);
});

test('placeBeside: 오른쪽이 비면 메인 오른쪽, 막히면 아래/위/왼쪽', () => {
  const size = { w: 100, h: 40 };
  assert.equal(placeBeside(size, { x: 20, y: 20, w: 100, h: 60 }, { x: 4, y: 20, w: 12, h: 12 }).side, 'right');
  assert.equal(placeBeside(size, { x: 500, y: 20, w: 100, h: 60 }, { x: 480, y: 20, w: 12, h: 12 }).side, 'below');
  assert.equal(placeBeside(size, { x: 500, y: 300, w: 100, h: 52 }, { x: 480, y: 300, w: 12, h: 12 }).side, 'above');
  const avoidAbove = placeBeside(size, { x: 500, y: 300, w: 100, h: 52 }, { x: 480, y: 300, w: 12, h: 12 }, { avoid: [{ x: 480, y: 250, w: 140, h: 46 }] });
  assert.equal(avoidAbove.side, 'left');
});

test('panelModel: 압축 < 상세 높이, 항목마다 행, 줄이 폭 안에 든다', () => {
  const ents = ['vulnerable', 'melt', 'foresight', 'bust'].map((id) => kw.get(id));
  const c = panelModel(ents, { detail: false });
  const d = panelModel(ents, { detail: true });
  assert.equal(c.rows.length, 4);
  assert.ok(d.h > c.h);
  assert.equal(c.w, kwW());
  assert.ok(c.h <= 5 * 36 + 8, `압축 높이 ${c.h}`);
  for (const r of c.rows) assert.ok(r.lines[0].startsWith(r.k.name), r.k.id);
  assert.ok(panelModel(ents.concat([kw.get('streak')]), { detail: true }).h < SCREEN.h - 8, '상세 5개도 화면 높이 안');
});

test('모든 키워드 패널 행이 상세 모드에서도 화면(360)에 들어간다', () => {
  for (const k of kw.list) assert.ok(panelModel([k], { detail: true }).h < 120, k.id);
});

test('statusNowLine: 모든 상태에 현재 스택 효과 한 줄(수치 포함)', () => {
  for (const key of Object.keys(STATUS_INFO)) assert.ok(statusNowLine(key, 3), key);
  assert.equal(statusNowLine('blessed', 3), '지금: 앞면 확률 +15%p. 앞으로 3턴 더 이어져요.');
  assert.equal(statusNowLine('jinx', 2), '지금: 앞면 확률 −10%p. 앞으로 2턴 더 이어져요.');
  assert.match(statusNowLine('melt', 4), /체력 −4.*3/);
  assert.match(statusNowLine('vulnerable', 2), /×1\.5/);
  assert.match(statusNowLine('hype', 3), /\+30%/);
  assert.equal(statusNowLine('nope', 1), null);
});

test('용어 사전 탭: 필터·칩 배치', () => {
  assert.equal(glossaryRows(kw.list, 'all').length, kw.list.length);
  assert.equal(glossaryRows(kw.list, 'status').length, kw.list.filter((k) => k.category === 'status').length);
  assert.ok(glossaryRows(kw.list, 'status').every((k) => k.category === 'status'));
  const chips = chipRects();
  assert.equal(chips.length, FILTERS.length);
  for (const c of chips) assert.ok(c.x + c.w <= GL.panel.x + GL.panel.w && c.h >= 16);
  for (let i = 1; i < chips.length; i++) assert.ok(chips[i].x >= chips[i - 1].x + chips[i - 1].w);
});

test('keywordLines: 줄바꿈 결과가 wrapText 와 같고 강조 구간이 캐시된다', () => {
  const spansOf = (t) => kw.spans(t);
  const text = '적에게 취약 2 와 용해 1 을 건다. 예지 2 로 다음 굴림을 본다.';
  const a = keywordLines(text, 120, 'sm', spansOf);
  assert.deepEqual(a.lines, wrapText(text, 120, 'sm'));
  assert.equal(a.n, 3);
  assert.equal(keywordLines(text, 120, 'sm', spansOf), a);
  assert.equal(keywordLines('피해 6', 120, 'sm', spansOf).n, 0);
});
