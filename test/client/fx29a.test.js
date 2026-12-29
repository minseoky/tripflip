// FX29a — 전투 정보 전달: 툴팁 단계·억제·위치 회피, 터짐 결과 데이터, 상태 한 줄, 용어 분리.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTipPolicy, MOVE_PX, BUTTON_FREE, coreAvoidRects, coinTipSpots } from '../../src/client/battle/v2/tipmode.js';
import { placePanel, rectsOverlap } from '../../src/client/tooltip.js';
import { bustReportFrom, bustPanelLines, bustPanelLayout, PANEL_HOLD, PANEL_RECT } from '../../src/client/battle/v2/bustresult.js';
import { statusLineV2, isTimedStatusV2, STATUS_ORDER_V2 } from '../../src/client/battle/v2/model.js';
import { tossBustText } from '../../src/client/battle/v2/bustbadge.js';
import { coinTipModelBasic, coinTipModel } from '../../src/client/gfx/coins.js';
import { battleRun, V2, useMeasure } from '../helpers/c1_v2.js';

describe('툴팁 정책: 단계·억제·버튼 횟수', () => {
  test('Shift·롱프레스일 때만 상세, 아무리 오래 머물러도 기본(FX41: 머무름 승격 없음)', () => {
    const p = createTipPolicy();
    assert.equal(p.level(), 'basic');
    assert.equal(p.level({ shift: true }), 'detail');
    assert.equal(p.level({ touchLong: true }), 'detail');
    assert.equal(p.level(), 'basic');
  });

  test('토스 직후 억제: 포인터가 MOVE_PX 이상 움직이기 전까지 막고, 이후엔 허용', () => {
    const p = createTipPolicy();
    p.suppress(592, 286);
    assert.equal(p.suppressed(), true);
    p.move(593, 287); // 1~2px 흔들림은 무시
    assert.equal(p.suppressed(), true);
    p.move(592 + MOVE_PX, 286);
    assert.equal(p.suppressed(), false);
  });

  test('던지기·정산 버튼 툴팁은 첫 BUTTON_FREE 번만 자동, 이후엔 Shift·롱프레스일 때만', () => {
    const p = createTipPolicy();
    for (let i = 0; i < BUTTON_FREE; i++) {
      p.observe(null);
      p.observe('throw');
      assert.equal(p.buttonAllowed('throw'), true, `${i + 1}번째`);
      assert.equal(p.buttonAllowed('throw'), true, '같은 호버 안에서는 계속 보임');
    }
    p.observe(null);
    p.observe('throw');
    assert.equal(p.buttonAllowed('throw'), false, '4번째는 숨김');
    assert.equal(p.buttonAllowed('throw'), false, '시간이 지나도 숨김');
    p.reset();
    assert.equal(p.buttonAllowed('throw', { shift: true }), true, 'Shift 면 보임');
    p.reset();
    assert.equal(p.buttonAllowed('throw', { touchLong: true }), true, '롱프레스면 보임');
    assert.equal(p.buttonAllowed('handCoin'), true, '코인 등 다른 대상은 제한 없음');
    assert.equal(p.shownCount('throw'), BUTTON_FREE);
  });
});

describe('툴팁 위치: 핵심 영역 회피', () => {
  const hot = [
    { kind: 'hp', x: 52, y: 101, w: 96, h: 15 }, { kind: 'player', x: 56, y: 120, w: 80, h: 116 },
    { kind: 'intent', x: 405, y: 85, w: 71, h: 24 }, { kind: 'enemy', x: 400, y: 238, w: 80, h: 13 },
    { kind: 'gauge', x: 156, y: 94, w: 196, h: 51 }, { kind: 'settleLine', x: 156, y: 235, w: 130, h: 20 },
    { kind: 'relic', x: 100, y: 0, w: 30, h: 30 },
  ];
  const handRects = [0, 1, 2, 3, 4].map((i) => ({ x: 224 + i * 40, y: 296, w: 32, h: 32 }));
  const table = { x: 156, y: 146, w: 196, h: 86 };

  test('coreAvoidRects: 체력·플레이어·적 의도/이름·게이지·정산 줄·판·다른 손패를 모은다(유물 등은 제외)', () => {
    const r = coreAvoidRects({ hot, handRects: handRects.slice(1), table });
    assert.ok(r.some((x) => x.x === 52 && x.y === 101));
    assert.ok(r.some((x) => x.x === 156 && x.y === 146));
    assert.ok(!r.some((x) => x.x === 100 && x.y === 0), '유물 칸은 금지 영역이 아니다');
    assert.equal(r.length, 6 + 4 + 1);
  });

  test('손패 코인 일반 툴팁은 어떤 핵심 영역과도 겹치지 않는 자리에 놓인다', () => {
    for (let i = 0; i < handRects.length; i++) {
      const anchor = handRects[i];
      const av = coreAvoidRects({ hot, handRects: handRects.filter((_, k) => k !== i), table });
      const size = { w: 168, h: 98 };
      const pp = placePanel(size, anchor, { avoid: av, spots: coinTipSpots(anchor, size.w), prefer: 'right' });
      assert.equal(pp.side, 'spot', `코인 ${i}`);
      const r = { x: pp.x, y: pp.y, w: size.w, h: size.h };
      for (const b of av) assert.ok(!rectsOverlap(r, b), `코인 ${i}: ${JSON.stringify(b)} 와 겹침`);
      assert.ok(pp.x >= 4 && pp.y >= 4 && pp.x + size.w <= 636 && pp.y + size.h <= 356);
    }
  });

  test('자리가 없으면 spot 이 아니라고 알려 준다(호출부가 축약)', () => {
    const wall = [{ x: 0, y: 0, w: 640, h: 360 }];
    const pp = placePanel({ w: 168, h: 98 }, handRects[0], { avoid: wall, spots: coinTipSpots(handRects[0]) });
    assert.notEqual(pp.side, 'spot');
  });
});

describe('일반 툴팁 모델', () => {
  const { content } = battleRun();
  const view = (id) => content.coinView({ id, inst: 'k1', up: { H: 0, T: 0 } });
  useMeasure();

  test('기본 = 이름·확률·앞/뒤 효과 한 줄씩 + "이번 토스 터짐 N%", 상세보다 훨씬 짧다', () => {
    const v = view('BAS_jab');
    const n = coinTipModelBasic(v, { bust: { text: tossBustText({ pct: 4, approx: false }), kind: 'risk' } });
    const d = coinTipModel(v, { odds: { pH: 69, pJ: 2 }, bust: { kind: 'risk', lines: ['이번 토스 터짐 4%', '앞면이면 5% · 뒷면이면 2%'] } });
    assert.ok(n.h < d.h - 30, `기본 ${n.h} < 상세 ${d.h}`);
    const kinds = n.rows.map((r) => r.kind);
    assert.equal(kinds.filter((k) => k === 'face').length, 2);
    assert.ok(kinds.includes('bust') && kinds.includes('oddsText'));
    assert.equal(n.rows.find((r) => r.kind === 'bust').text, '이번 토스 터짐 4%');
    assert.ok(!kinds.includes('strat') && !kinds.includes('sub') && !kinds.includes('hint'), '전략 태그·등급 줄·안내 문구는 상세로');
  });

  test('mini(축약)는 이름과 터짐 한 줄뿐', () => {
    const m = coinTipModelBasic(view('BAS_jab'), { bust: { text: '이번 토스 터짐 4%', kind: 'mid' }, mini: true });
    assert.deepEqual(m.rows.map((r) => r.kind), ['title', 'bust']);
  });

  test('판 위 코인은 나온 면 하나와 정산 한 줄', () => {
    const m = coinTipModelBasic(view('BAS_jab'), { face: 'H', extra: '지금 정산하면 피해 6' });
    assert.equal(m.rows.filter((r) => r.kind === 'face').length, 1);
    assert.ok(m.rows.some((r) => r.kind === 'note'));
  });

  test('용어: 토스 쪽은 "이번 토스 터짐", 게이지 쪽 문구와 다르다', () => {
    assert.equal(tossBustText({ pct: 12, approx: false }), '이번 토스 터짐 12%');
    assert.equal(tossBustText({ pct: 12, approx: true }), '이번 토스 터짐 약 12%');
  });
});

describe('터짐 결과 데이터', () => {
  const { content, battle } = battleRun({ species: 'SP_moog' });
  useMeasure();
  const species = content.getSpecies('SP_moog');
  const pv = V2.cashoutPreview(content, { ...battle, table: [] });
  const bustEvents = [
    { t: 'toss', inst: 'k1', face: 'H' },
    { t: 'bustCheck', inst: 'k1', heat: 9, safeHeat: 1, pBust: 70, r: 3, bust: true },
    { t: 'bust', inst: 'k1', lost: 2, insts: ['k2', 'k1'], selfDamage: 0 },
  ];

  test('터짐 이벤트가 없으면 null', () => {
    assert.equal(bustReportFrom({ events: [{ t: 'toss' }], preview: pv, species, content }), null);
  });

  test('소실 피해·방어는 토스 직전 정산 예상, 열기 변화와 확률', () => {
    const preview = { total: { damage: 14.4, block: 6, heal: 0 } };
    const r = bustReportFrom({ events: bustEvents, preview, species, content });
    assert.equal(r.lost, 2);
    assert.equal(r.lostDamage, 14);
    assert.equal(r.lostBlock, 6);
    assert.equal(r.selfDamage, 0);
    assert.equal(r.heatBefore, 9);
    assert.equal(r.heatAfter, 0);
    assert.equal(r.pBust, 70);
  });

  test('무그: 시작 유물 포자 갓의 bustDamagePct 0 이라 자해 0 이면 유물 작동 줄이 붙는다(FX70)', () => {
    const r = bustReportFrom({ events: bustEvents, preview: pv, species, content });
    assert.equal(r.passives[0].kind, 'relic');
    assert.equal(r.passives[0].id, 'REL_spore_cap');
    assert.ok(bustPanelLines(r).some((l) => l.text.includes('포자 갓') && l.text.includes('자해 피해 없음')));
  });

  test('작동한 유물이 없으면 "일반 규칙" 한 줄', () => {
    const glim = content.getSpecies('SP_glim');
    const r = bustReportFrom({ events: bustEvents.map((e) => (e.t === 'bust' ? { ...e, selfDamage: 2 } : e)), preview: pv, species: glim, content });
    assert.equal(r.passives.length, 0);
    const lines = bustPanelLines(r).map((l) => l.text);
    assert.ok(lines.some((t) => t.startsWith('일반 규칙')));
    assert.ok(lines.includes('열기 9 → 0'));
    assert.ok(lines.some((t) => t.includes('자해 2')));
  });

  test('유물 trigger(beforeBust/afterBust)가 있으면 유물 이름을 쓴다', () => {
    const evs = [...bustEvents.slice(0, 2), { t: 'trigger', owner: 'player', source: 'relic', id: 'REL_insurance', on: 'afterBust' }, bustEvents[2]];
    const r = bustReportFrom({ events: evs, preview: pv, species: content.getSpecies('SP_glim'), content });
    assert.equal(r.passives[0].kind, 'relic');
    assert.ok(bustPanelLines(r).some((l) => l.text.includes('터짐 보험 증서')));
  });

  test('BUST1: 터짐은 예외 없이 쌓인 피해·방어를 전부 잃은 것으로 표시', () => {
    const r = bustReportFrom({ events: bustEvents, preview: { total: { damage: 20, block: 5, heal: 0 } }, species, content });
    assert.equal(r.lostDamage, 20);
    assert.equal(r.lostBlock, 5);
    assert.ok(!bustPanelLines(r).some((l) => l.text.includes('먼저 정산')));
  });

  test('패널은 3초 이상(180틱) 유지되고 화면 안·핵심 영역 밖에 선다', () => {
    assert.ok(PANEL_HOLD >= 180);
    const r = bustReportFrom({ events: bustEvents, preview: pv, species, content });
    const lay = bustPanelLayout(r);
    const rect = { x: PANEL_RECT.x, y: PANEL_RECT.y, w: lay.w, h: lay.h };
    assert.ok(rect.x + rect.w < 396 && rect.y >= 146 && rect.y + rect.h <= 252, JSON.stringify(rect)); // 적(x≥396)·열기 띠(y<146)·손 위 안내 줄(y≥257) 밖. 터진 뒤 판은 비어 정산 알약이 가려져도 잃는 정보가 없다(UIQ1)
    assert.ok(rect.x >= 136, '플레이어(x<136) 밖');
  });
});

describe('상태 한 줄 설명', () => {
  test('8종 모두 이름·수치·효과가 있고, 지속형은 남은 턴이 숫자로 나온다', () => {
    for (const k of STATUS_ORDER_V2) {
      const t = statusLineV2(k, 3);
      assert.ok(t.startsWith(`${{ strength: '힘', weak: '약화', vulnerable: '취약', melt: '용해', spikes: '가시', blessed: '축복', jinx: '징크스', ember: '불씨' }[k]} 3`), t);
      if (isTimedStatusV2(k)) assert.match(t, /3턴 남음/);
      else assert.match(t, /사라지지 않아요/);
    }
  });

  test('수치에 따른 효과 숫자(축복 +10%p/겹, 용해 n→n−1)', () => {
    assert.match(statusLineV2('blessed', 2), /\+20%p/);
    assert.match(statusLineV2('jinx', 2), /−20%p/);
    assert.match(statusLineV2('melt', 3), /−3, 그 뒤 2/);
  });
});
