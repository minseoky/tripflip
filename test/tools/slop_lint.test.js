// TXT2b: tools/slop_lint.mjs · tools/lib/corpus.mjs 검증. 규칙집은 data/slop_rules.json(TXT2a), 픽스처는 test/fixtures/slop_cases.json.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { extractCorpus, extractCodeStrings, makeSplitter, endingClass, ROOT } from '../../tools/lib/corpus.mjs';
import { runLint, rowsFromStrings, loadRules, applyBaseline } from '../../tools/slop_lint.mjs';

const rules = loadRules();
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const fixtures = J('test/fixtures/slop_cases.json');
const sev = Object.fromEntries(rules.rules.map((r) => [r.id, r.severity]));

/** 한 문구(또는 화면 묶음)를 단독으로 검사해 걸린 규칙 → 심각도 목록 + 리뷰 큐 규칙 */
function check(c) {
  const rows = rowsFromStrings([c]);
  const res = runLint({ rows, rules });
  return {
    hits: new Set(res.violations.filter((v) => !v.corpus).map((v) => v.rule)),
    errors: res.violations.filter((v) => v.severity === 'error').map((v) => v.rule),
    queue: new Set(res.queue.map((q) => q.rule)),
    res,
  };
}
const caught = (c) => { const r = check(c); return new Set([...r.hits, ...r.queue]); };

describe('말뭉치 추출기(corpus.mjs)', () => {
  const { rows, dataFiles, codeFiles } = extractCorpus();
  const v2 = rows.filter((r) => r.scope === 'v2');

  test('출처 태그: 모든 행이 src·key·kind·screen·scope·text 를 가진다', () => {
    for (const r of rows) {
      assert.ok(r.src && r.key && r.kind && r.screen && r.text, JSON.stringify(r));
      assert.ok(['v2', 'v1-frozen'].includes(r.scope));
      assert.match(r.text, /[가-힣]/u);
    }
  });

  test('데이터 문자열 수가 JSON 원본과 일치한다(코인 플레이버·유물 text·이벤트 본문·선택지)', () => {
    const coins = J('data/v2/coins.json').coins;
    assert.equal(v2.filter((r) => r.kind === 'flavor:coin').length, coins.filter((c) => /[가-힣]/u.test(c.flavor || '')).length);
    assert.equal(v2.filter((r) => r.kind === 'system:face').length, coins.reduce((a, c) => a + ['H', 'T'].filter((f) => /[가-힣]/u.test(c.faces[f].text || '')).length, 0));
    const relics = J('data/v2/relics.json').relics;
    assert.equal(v2.filter((r) => r.kind === 'system:relic').length, relics.filter((x) => /[가-힣]/u.test(x.text || '')).length);
    const events = J('data/v2/events.json').events;
    assert.equal(v2.filter((r) => r.kind === 'event:body').length, events.reduce((a, e) => a + (e.text || []).length, 0));
    assert.equal(v2.filter((r) => r.kind === 'event:choice').length, events.reduce((a, e) => a + e.choices.filter((c) => /[가-힣]/u.test(c.label || '')).length, 0));
    const shop = J('data/flavor.json').shop;
    assert.equal(v2.filter((r) => r.kind === 'dialogue:shop').length, Object.values(shop).filter(Array.isArray).reduce((a, x) => a + x.length, 0));
  });

  test('알려진 파일 경로가 모두 들어 있다', () => {
    for (const f of ['data/v2/coins.json', 'data/v2/relics.json', 'data/v2/events.json', 'data/v2/keywords.json', 'data/flavor.json', 'data/lore.json']) assert.ok(dataFiles.includes(f), f);
    for (const f of ['src/client/runscreens/pending.js', 'src/client/explain/concepts_v2.js', 'src/client/scenes/shop.js']) assert.ok(codeFiles.includes(f), f);
    assert.ok(codeFiles.some((f) => f.startsWith('src/shared/')));
  });

  test('코드 문자열은 줄 번호가 실제 파일 줄과 맞는다', () => {
    const code = rows.filter((r) => r.line && !r.text.includes('${') && !r.text.includes('⏎'));
    assert.ok(code.length > 500);
    const cache = new Map();
    const lines = (f) => { if (!cache.has(f)) cache.set(f, fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n')); return cache.get(f); };
    for (const r of code.filter((_, i) => i % 7 === 0)) assert.ok(lines(r.src)[r.line - 1].includes(r.text.replace(/\\/gu, '').slice(0, 8)) || lines(r.src)[r.line - 1].includes(r.text.slice(0, 8)), `${r.src}:${r.line} ${r.text}`);
    const pending = rows.find((r) => r.src === 'src/client/runscreens/pending.js' && r.text === '이 선택은 되돌릴 수 없어요');
    assert.ok(pending && pending.kind === 'ui:scene' && pending.scope === 'v2');
  });

  test('v1 전용 데이터·코드는 scope v1-frozen, 기본 검사에서 제외된다', () => {
    assert.ok(rows.some((r) => r.src === 'data/coins.json' && r.scope === 'v1-frozen'));
    assert.ok(rows.some((r) => r.src === 'data/events.json' && r.scope === 'v1-frozen'));
    assert.ok(rows.some((r) => r.src === 'src/client/scenes/battle.js' && r.scope === 'v1-frozen'));
    assert.ok(!v2.some((r) => r.src === 'data/coins.json'));
    const def = runLint({ rules });
    const all = runLint({ rules, includeV1: true });
    assert.equal(def.rows, v2.length);
    assert.equal(all.rows, rows.length);
    assert.ok(all.rows > def.rows);
  });

  test('src/shared 문자열은 ui:engine 으로만 태그되고 린트되지 않는다', () => {
    const shared = rows.filter((r) => r.src.startsWith('src/shared/'));
    assert.ok(shared.length > 0 && shared.every((r) => r.kind === 'ui:engine'));
  });

  test('코드 토크나이저: 주석·에러 줄 제외, 템플릿 유지, 줄 번호', () => {
    const src = ["// 주석 '한글'", "const a = '안녕하세요';", "throw new Error('에러 문구');", '/* 블록 "블록문구"', " 계속 '문구2' */", 'const b = `값 ${x} 입니다`; // 끝 주석 "무시"', 'const c = "코인";'].join('\n');
    assert.deepEqual(extractCodeStrings(src), [{ line: 2, text: '안녕하세요' }, { line: 6, text: '값 ${x} 입니다' }, { line: 7, text: '코인' }]);
  });

  test('문장 분리·종결 분류', () => {
    const sp = makeSplitter(rules);
    assert.deepEqual(sp.sentences('한 번에 하나씩. 환불 없음. 익사도 소원으로 칩니다.'), ['한 번에 하나씩.', '환불 없음.', '익사도 소원으로 칩니다.']);
    assert.equal(sp.sentences('“정화, 변환, 공양. 하나만.” 승려가 말한다.').length, 3);
    assert.equal(sp.unquote('말했다. “좋은 선택이야.” 끝.').includes('좋은'), false);
    const cls = [['코인을 고르세요', '합쇼'], ['턴이 끝나요.', '해요'], ['던진다.', '다'], ['판 위의 코인이 사라진 일이야.', '반말'], ['모든 적 피해', '명사'], ['턴마다 방어', '명사'], ['앞면이 아니다.', '다'], ['꼭 필요', '명사']];
    for (const [s, e] of cls) assert.equal(endingClass(s), e, s);
  });
});

describe('픽스처(slop_cases.json)', () => {
  const bad = fixtures.cases.filter((c) => c.label === 'bad');
  const good = fixtures.cases.filter((c) => c.label === 'good');

  for (const c of bad) {
    test(`${c.id} 나쁜 예는 라벨된 규칙(${c.rules.join('·')}) 중 하나로 잡힌다`, () => {
      const got = caught(c);
      assert.ok(c.rules.some((r) => got.has(r)), `기대 ${c.rules} / 실제 ${[...got]}`);
    });
  }
  for (const c of bad.filter((x) => !['S05', 'S07', 'S14', 'S01', 'S02', 'S03'].includes(x.primary))) {
    test(`${c.id} 주 규칙 ${c.primary} 가 기계 판정으로 잡힌다`, () => {
      assert.ok(check(c).hits.has(c.primary), `실제 ${[...check(c).hits]}`);
    });
  }
  for (const c of good) {
    test(`${c.id} 모범은 error 0`, () => {
      const r = check(c);
      assert.deepEqual(r.errors, [], `${c.text} → ${r.errors}`);
    });
  }
  test('보존 목록 6건은 error 0 이고 규칙집 preserve 와 같다', () => {
    assert.equal(rules.preserve.length, 6);
    for (const p of rules.preserve) {
      const kind = /items\.json/u.test(p.where) ? 'flavor:item' : /shop/u.test(p.where) ? 'dialogue:shop' : /events/u.test(p.where) ? 'event:body' : 'flavor:narr';
      assert.deepEqual(check({ text: p.text, kind }).errors, [], p.text);
    }
  });
  test('보존 목록은 현재 데이터에 원문 그대로 있다(TXT3: 응급 젤리는 2차 리뷰 문구로 교체됨)', () => {
    const items = J('data/v2/items.json').items;
    assert.equal(items.find((i) => i.id === 'ITM_heal_jelly').flavor, '딸기 맛 응급약. 포장지에 사용기한이 없다.');
    const fl = J('data/flavor.json');
    assert.ok(fl.rest.enter.includes('여기서는 코인을 던지지 않아도 된다. 손이 가끔 혼자 움직인다.'));
    assert.ok(fl.shop.greet.some((s) => s.includes('팔이 여덟이라 여덟 명까지는 동시에 응대해')));
  });
  test('S13 은 context 가 조건 이상이면 통과한다', () => {
    assert.ok(!check({ text: '안전!', kind: 'ui:battle', context: { pBust: 30 } }).hits.has('S13'));
    assert.ok(!check({ text: '대박!', kind: 'ui:battle', context: { mult: 2.5 } }).hits.has('S13'));
    assert.ok(!check({ text: '대박!', kind: 'ui:battle', context: { kill: true } }).hits.has('S13'));
    assert.deepEqual(check({ text: '안전!', kind: 'ui:battle' }).errors, []);
  });
});

describe('규칙별 단위 테스트(양성·음성)', () => {
  // [규칙, kind, 걸려야 하는 문구, 안 걸려야 하는 문구(같은 규칙), (옵션) 추가 필드]
  const T = [
    ['S01', 'flavor:screen', '코인은 이때가 제일 좋다.', '코인은 앞면이 셋이다.'],
    ['S02', 'flavor:screen', '환율은 네가 정한다.', '별빛 조각 5로 바꾼다.'],
    ['S03', 'flavor:screen', '앞면도 보고. 그리고 보지 말고 골라.', '앞면을 보고 골라.'],
    ['S04', 'flavor:screen', '고르면 가능성을 얻는다.', '고르면 코인을 얻는다.'],
    ['S06', 'event:body', '검수했다는 말이 가장 무섭다.', '다섯 번째가 제일 아프다.'],
    ['S08', 'flavor:screen', '목록에서 슬쩍 빠져 있다.', '목록에서 하나 빠진다.'],
    ['S09', 'flavor:coin', '거대한 가챠 기계. 캡슐 안에 코인이 들어 있다. 캡슐 안에서 코인이 네 쪽을 본다.', '납 조각 하나가 있다. 무겁다. 박힌 채로 정산된다. 이름은 없다.'],
    ['S10', 'ui:explain', '방금 발생한 건 이벤트야.', '코인을 위로 끌어 올려 놓아요.'],
    ['S11', 'ui:scene', '건너뛰어도 괜찮아요', '건너뛰면 별빛 조각 5를 받아요'],
    ['S12', 'ui:scene', '코인을 고르세요', '코인을 골라요'],
    ['S12', 'flavor:screen', '코인을 골라요. 이건 내 거야.', '코인이 떨어진다. 하나가 남는다.'],
    ['S13', 'ui:battle', '안전!', '터짐!'],
    ['S15', 'flavor:screen', '달 위에 버섯이 녹는다.', '달 위에 코인이 녹는다.'],
    ['S22', 'system:relic', '턴마다 코인이 속삭여 뽑기 1.', '턴마다 뽑기 1.'],
    ['S23', 'system:relic', '앞면이 나오면 뽑기.', '턴마다 첫 앞면이 나오면 뽑기 1.'],
    ['S24', 'system:tip', '열기가 올라가면 터질 확률이 높아지고 그 확률은 판에 있는 코인 수에 따라 다시 바뀌어서 계산이 어려워요.', '열기가 오르면 터질 확률도 올라요.'],
    ['S25', 'system:relic', '턴마다 트립 안전선 +1.', '턴마다 열기 +1.'],
    ['S26', 'ui:explain', '이긴 보상으로 코인 3장 중 1장을 고르는 화면이야.', '코인을 위로 끌어 올려 놓아요.'],
    ['S27', 'ui:scene', '잘했어요', '최고 점수'],
    ['S28', 'ui:explain', '열기가 올라요!', '터짐!'],
    ['S29', 'flavor:screen', '소리가 난 것 같다.', '소리가 났다.'],
    ['S30', 'flavor:screen', '정화, 변환, 공양.', '정화와 공양.'],
    ['S31', 'flavor:screen', '영원히 안 떨어진다.', '오래 안 떨어진다.'],
    ['S32', 'flavor:screen', '문이 있다. 아무도 모른다.', '삼키는 젤리다. 딸기 맛이라 아무도 안 묻는다.'],
    ['S33', 'flavor:screen', '앞면이 아니다. 뒷면이다.', '앞면이다. 뒷면이다.'],
    ['S05', 'flavor:screen', '촛불이 일렁인다. 거울이 웃고 있다. 새벽이 늦는다.', '코인이 떨어진다. 코인이 구른다. 코인이 멈춘다.'],
    ['S07', 'flavor:relic', '다이얼이 돈다.', '바닥이 문제다.', { name: '다이얼 장갑' }],
    ['S14', 'flavor:relic', '문이 닫힌다. 바람이 분다.', '문이 닫힌다. 피해가 줄어든다.', { name: '철문 방패' }],
    // TXT3(2차 리뷰) 추가 규칙
    ['S34', 'flavor:screen', '멀리서 소리가 들린다. 룰렛. 환호. 한숨. 여기까지는 안 온다.', '똑. 똑. 똑. 세 번째는 메아리다.'],
    ['S34', 'flavor:narr', '검은 벨벳. 네온 룰렛. 별이 쌓인 테이블.', '치직. 치지직. 치지지직. 지지는 박자라고 부른다.'],
    ['S35', 'flavor:act', '느리게 녹는 보라색 밤', '거울 모래 위의 여섯 겹 태양'],
    ['S35', 'flavor:narr', '눈을 뜨니 보라색 버섯이 녹아내리는 달 위다.', '눈을 떴다. 캔디 봉지는 아직 손에 있다.'],
    ['S36', 'event:body', '투입구가 눈을 깜빡이는, 자판기처럼 생긴 외계인.', '동전 투입구가 눈처럼 깜빡인다.'],
    ['S36', 'event:body', '모래시계 모양의 스핑크스가 모래로 문장을 쓴다.', '둘 다 그 쪽이 마음에 드는 모양이다.'],
    ['S37', 'flavor:item', '삼키는 젤리다. 상처에는 안 닿는데 낫는다. 딸기 맛이라 아무도 안 묻는다.', '재채기 한 번에 앞면 확률이 떨어진다. 본인은 꽃가루 탓이라 믿는다.', { name: '응급 젤리' }],
    ['S38', 'flavor:screen', '코인에 작은 ▲가 새겨졌다. 손톱으로 긁어도 안 지워진다.', '문을 닫자 룰렛 소리가 희미해졌다.', { key: 'rest.upgrade[2]' }],
    // FX68
    ['S42', 'flavor:lore', '배드 바이브는 하우스가 고용한 직원이다. 근무표는 막마다 바뀐다.', '배드 바이브는 하우스가 고용한 직원이다. 월급은 별빛 조각으로 나온다.'],
    ['S42', 'flavor:lore', '장부는 두껍다. 규칙은 밤마다 달라진다.', '장부는 두껍다. 잉크는 석 달에 한 번 간다.'],
    // SLOP3(검수관) 규칙 S43~S52 — 다중 문구가 필요한 S46·S47·S53 은 아래 별도 describe
    ['S43', 'flavor:screen', '가격표가 붙어 있다. 그게 규칙이다.', '가격표가 붙어 있다. 값은 7이다.'],
    ['S43', 'flavor:screen', '바통을 넘긴다. 심판이 항의했지만 기록은 인정됐다.', '대장장이가 일한다. 대장장이는 눈이 하나뿐이다.'],
    ['S44', 'flavor:screen', '코인이 떨어진다. 운은 확률이 아니라 태도야.', '코인이 떨어진다. 돈은 내가 줘.'],
    ['S44', 'dialogue:species', '졌어. 인생은 원래 그런 법이다.', '졌어. 다음엔 내가 던질게.'],
    ['S44', 'flavor:screen', '코인이 떨어진다. 소금통은 항상 가득하다.', '코인이 떨어진다. 소금통이 가득 차 있다.'],
    ['S45', 'flavor:screen', '앞면이 나온다. 대신 종지기가 운다.', '앞면이 나온다. 종지기가 대신 운다.'],
    ['S45', 'flavor:screen', '직원은 덜 맞는다. 오히려 비싸다.', '직원은 덜 맞는다. 식당은 못 쓴다.'],
    ['S48', 'flavor:screen', '금고가 있다. 안에 뭐가 있다고 한다.', '소문이 있다. 출처는 하우스 홍보팀이다.'],
    ['S49', 'flavor:screen', '두려움과 설렘이 뒤섞인 눈빛이다.', '앞면과 뒷면이 바뀌었다.'],
    ['S49', 'event:body', '나는 그림자이자 빛이다.', '나는 그림자 속에 선다.'],
    ['S51', 'flavor:screen', '손님은 하우스에 의해 접수된다.', '손님은 하우스가 접수한다.'],
    ['S51', 'flavor:screen', '모래가 흐른다. 그리고 그것은 멈추지 않는다.', '모래가 흐른다. 멈추지 않는다.'],
    ['S52', 'flavor:screen', '앞면이 나온다. 뒷면이 나온다. 가장자리가 나온다.', '앞면이 나온다. 뒷면. 가장자리는 모서리에 서서 한참 흔들리다 쓰러졌다.'],
    // TERM1(용어집) 규칙 — 패턴은 data/v2/glossary.json forbidden
    ['S39', 'system:relic', '턴마다 첫 저주가 던져지면 그 앞 코인을 복제해요.', '턴마다 첫 저주가 던져지면 그 직전 코인을 복제해요.'],
    ['S39', 'ui:scene', '내 덱 방향이에요. 조금 더 자주 나와요', '내 주머니 방향이에요. 조금 더 자주 나와요'],
    ['S39', 'ui:battle', '피해에만 열기 배수가 곱해져요.', '피해에만 배수가 곱해져요. 정산 배수 +0.3.'],
    ['S40', 'system:face', '🔥1 피해 2+판 코인 수×2', '🔥1 피해 2+판 위 코인 수×2'],
    ['S40', 'system:face', '🔥2 손 코인 1장 소멸', '🔥2 손에서 코인 1장 소멸'],
    ['S40', 'system:keyword', '정산 피해에 곱해지는 수', '정산 때 피해에 곱해지는 수'],
    ['S41', 'ui:scene', '이번 판 해금', '이번 런 해금'],
    ['S41', 'flavor:narr', '아직 너를 못 본다. 판을 이기면 보기 시작할 것이다.', '아직 너를 못 본다. 전투를 이기면 보기 시작할 것이다.'],
    ['S41', 'system:mechanic', '한 판에 두 번 터지면 판돈 회수.', '터진 다음 턴에 판돈 회수 20. 판 위의 코인이 전부 사라진다.'],
  ];
  for (const [rule, kind, pos, neg, extra] of T) {
    test(`${rule} ${kind} 양성: ${pos.slice(0, 20)}`, () => assert.ok(caught({ text: pos, kind, ...extra }).has(rule), `${[...caught({ text: pos, kind, ...extra })]}`));
    // 음성 쪽은 S38 처럼 키로 거는 규칙의 key 를 빼고 검사한다(같은 문구라도 결과 화면 키가 아니면 통과)
    const negExtra = rule === 'S38' ? { ...extra, key: 'rest.enter[0]' } : extra;
    test(`${rule} ${kind} 음성: ${neg.slice(0, 20)}`, () => assert.ok(!caught({ text: neg, kind, ...negExtra }).has(rule), `${[...caught({ text: neg, kind, ...negExtra })]}`));
  }
  test('SLOP3: 규칙 정보 문장·수사+뿐이다는 S43·S44 에서 면제', () => {
    for (const t of ['앞면이 뒤집힌다. 확률은 그대로다.', '조각을 넣는다. 모든 코인의 앞뒤가 바뀐다. 확률은 그대로다.']) {
      const h = check({ text: t, kind: 'event:result' }).hits;
      assert.ok(!h.has('S43') && !h.has('S44'), t);
    }
  });
  test('SLOP3: S49 는 error 이고 S50 은 숫자만 있고 효과어 없는 문구를 리뷰 큐에 올린다', () => {
    assert.equal(sev.S49, 'error');
    assert.deepEqual(check({ text: '두려움과 설렘이 뒤섞인 눈빛이다.', kind: 'flavor:screen' }).errors, ['S49']);
    assert.ok(check({ text: '까마귀 세 마리가 앉아 있다. 아무도 묻지 않았다.', kind: 'flavor:screen' }).queue.has('S50'));
    assert.ok(!check({ text: '피해 7을 준다.', kind: 'flavor:screen' }).queue.has('S50'));
  });
  test('SLOP3: S51 은 캐릭터 대사를 제외한다(패러디)', () => {
    assert.ok(!check({ text: '이 페이지는 존재하지 않는다. 에 의해 삭제됨.', kind: 'dialogue:boss' }).hits.has('S51'));
  });
  test('SLOP3: S45 는 대사에서 캐릭터당 첫 한 번을 허용한다', () => {
    const rows = rowsFromStrings([
      { text: '이겼다. 아니, 졌다.', kind: 'dialogue:species', id: 'SP_a' },
      { text: '이겼다. 아니, 졌다.', kind: 'dialogue:species', id: 'SP_a' },
      { text: '이겼다. 아니, 졌다.', kind: 'dialogue:species', id: 'SP_b' },
    ]);
    const hits = runLint({ rows, rules }).violations.filter((v) => v.rule === 'S45');
    assert.equal(hits.length, 1);
  });
  test('SLOP3: S46 은 이미지별 상한을 넘은 문구부터 warn 한다', () => {
    const mk = (t) => ({ text: t, kind: 'flavor:coin', id: t });
    const rows = rowsFromStrings([mk('모래시계가 너를 끝까지 바라본다.'), mk('투입구가 너를 끝까지 본다.'), mk('캡슐이 이쪽을 본다.'), mk('컵이 이쪽을 본다.'), mk('반 박자 늦게 온다.'), mk('다리가 반 박자 쉰다.')]);
    const v = runLint({ rows, rules }).violations.filter((x) => x.rule === 'S46');
    assert.deepEqual(v.map((x) => [x.evidence.image, x.evidence.count]), [['stare', 3], ['stare', 4], ['half_beat', 2]]);
    assert.ok(v.every((x) => x.severity === 'warn'));
  });
  test('SLOP3: S47 은 한 항목 안 반복구가 둘 이상 종족에 나오면 warn, 한 종족뿐이면 통과', () => {
    const one = rowsFromStrings([{ text: '한 번 더? 한 번 더.', kind: 'dialogue:species', id: 'SP_moog' }, { text: '입버릇은 같은 거 또, 같은 거 또.', kind: 'flavor:lore', id: 'SP_zizi' }]);
    assert.equal(runLint({ rows: one, rules }).violations.filter((x) => x.rule === 'S47').length, 0);
    const two = rowsFromStrings([{ text: '한 번 더? 한 번 더.', kind: 'dialogue:species', id: 'SP_moog' }, { text: '입버릇은 한 번 더, 한 번 더.', kind: 'flavor:lore', id: 'SP_zizi' }]);
    const v = runLint({ rows: two, rules }).violations.filter((x) => x.rule === 'S47');
    assert.deepEqual(v.map((x) => x.id).sort(), ['SP_moog', 'SP_zizi']);
  });
  test('SLOP3: S53 은 떠나기 결과의 "다음에/또 봐" 가 상한(2)을 넘으면 초과분 warn', () => {
    const ev = (id, t) => ({ text: t, kind: 'event:result', id, key: 'choices[2].resultText' });
    const rows = rowsFromStrings([ev('EV_a', '“다음에.” 하고 돌아선다.'), ev('EV_b', '“또 봐.”'), ev('EV_c', '“다음 막에 뵙겠습니다” 하고 접힌다.'), ev('EV_d', '뒤에서 모래 흘러내리는 소리가 난다.')]);
    const v = runLint({ rows, rules }).violations.filter((x) => x.rule === 'S53');
    assert.deepEqual(v.map((x) => x.id), ['EV_c']);
  });
  test('SLOP3: 현재 코퍼스에서 신규 규칙(S43~S53)의 error 는 0', () => {
    const res = runLint({ rules });
    assert.deepEqual(res.violations.filter((v) => /^S(4[3-9]|5[0-3])$/u.test(v.rule) && v.severity === 'error'), []);
  });
  test('S37 은 인과+불특정 행위자일 때만 warn, 새 주어의 3문장 끝문장은 리뷰 큐', () => {
    const r = check({ text: '삼키는 젤리다. 상처에는 안 닿는데 낫는다. 딸기 맛이라 아무도 안 묻는다.', kind: 'flavor:item', name: '응급 젤리' });
    assert.ok(r.hits.has('S37') && r.res.violations.find((v) => v.rule === 'S37').severity === 'warn');
    assert.ok(!check({ text: '고양이용이었다. 외계인도 똑같이 반응한다.', kind: 'flavor:relic', name: '레이저 포인터' }).hits.has('S37'));
    assert.ok(!check({ text: '여기서는 코인을 던지지 않아도 된다. 손이 가끔 혼자 움직인다.', kind: 'flavor:screen' }).hits.has('S37'));
    assert.ok(check({ text: '퓨즈가 나갔다. 지지는 퓨즈를 갈지 않고 손가락을 꽂았다. 불은 들어왔다.', kind: 'flavor:coin', name: '퓨즈' }).queue.has('S37'));
  });
  test('S34 는 같은 낱말 반복·의성어 변주·물음표 대사를 단어 나열로 보지 않는다', () => {
    for (const t of ['반사. 반사. 반사.', '삐빅. 삐빅. 삐빅.', '파일 손상… 복구… 복구… 복구…', '“누가 이겼게?” “나.” “나.” 이번엔 둘 다 맞다.', '한 번에 하나씩. 환불 없음. 익사도 소원으로 칩니다.']) assert.ok(!caught({ text: t, kind: 'flavor:screen' }).has('S34'), t);
  });
  test('S36 은 그림이 있는 대상에서만 본다', () => {
    assert.ok(!caught({ text: '자판기처럼 생긴 외계인이 있다.', kind: 'flavor:screen' }).has('S36'));
    assert.ok(caught({ text: '자판기처럼 생긴 외계인이 있다.', kind: 'flavor:enemy', name: '자판기' }).has('S36'));
  });
  test('S12 화면 묶음(texts)', () => {
    const r = check({ kind: 'ui:scene', texts: ['방금 발생한 건 상점이야.', '코인을 하나 고르세요.'] });
    assert.ok(r.hits.has('S12'));
    assert.deepEqual(check({ kind: 'ui:scene', texts: ['코인을 골라요.', '상점이에요.'] }).errors, []);
  });
  test('S12 인용·『』 안 합쇼체는 예외', () => {
    assert.deepEqual(check({ kind: 'event:body', text: '표지판: 『환불 없음. 익사도 소원으로 칩니다.』' }).errors, []);
  });
  test('S16 이벤트 한 화면에 키워드 2종', () => {
    const rows = [
      { src: 't', key: 'text[0]', id: 'EV_x', name: 'x', kind: 'event:body', screen: 'event:EV_x', scope: 'v2', text: '버섯 갓 아래 찻집이다.' },
      { src: 't', key: 'choices[0].resultText', id: 'EV_x', name: 'x', kind: 'event:result', screen: 'event:EV_x', scope: 'v2', text: '네온 간판이 켜진다.' },
    ];
    assert.ok(runLint({ rows, rules }).violations.some((v) => v.rule === 'S16'));
    rows[1].text = '간판이 켜진다.';
    assert.ok(!runLint({ rows, rules }).violations.some((v) => v.rule === 'S16'));
  });
  test('S18·S19·S20·S21 연속 규칙: 3연속부터 warn, 2연속은 통과', () => {
    const mk = (texts, kind = 'flavor:coin') => texts.map((text, i) => ({ src: 't.json', key: 'flavor', id: `C${i}`, name: `이름${i}`, kind, screen: `c${i}`, scope: 'v2', text }));
    const same = mk(['첫째가 온다. 둘째도 온다.', '셋째가 간다. 넷째도 간다.', '다섯째가 선다. 여섯째도 선다.']);
    const r3 = runLint({ rows: same, rules }).violations;
    assert.ok(r3.some((v) => v.rule === 'S19'), 'S19');
    assert.ok(r3.some((v) => v.rule === 'S18'), 'S18');
    const two = runLint({ rows: same.slice(0, 2), rules }).violations;
    assert.ok(!two.some((v) => v.rule === 'S18' || v.rule === 'S19'));
    const first = mk(['한 곳에 코인이 있다.', '한 곳에 유물이 있다.', '한 곳에 상자가 있다.']);
    assert.ok(runLint({ rows: first, rules }).violations.some((v) => v.rule === 'S20'));
    const ev = ['EV_a', 'EV_b', 'EV_c'].map((id) => ({ src: 'e.json', key: 'text[0]', id, name: id, kind: 'event:body', screen: `event:${id}`, scope: 'v2', text: '비 오는 골목이다. 무언가 있다.' }));
    assert.ok(runLint({ rows: ev, rules }).violations.some((v) => v.rule === 'S21' && !v.corpus));
  });
  test('S17 말뭉치 키워드 총량은 info 로만 나간다', () => {
    const res = runLint({ rules });
    for (const v of res.violations.filter((x) => x.rule === 'S17')) assert.equal(v.severity, 'info');
    assert.ok(res.stats.world_keyword_total > 0);
  });
  test('규칙집의 모든 규칙 ID 에 단위 테스트가 있다', () => {
    const tested = new Set(T.map((t) => t[0]).concat(['S16', 'S17', 'S18', 'S19', 'S20', 'S21', 'S46', 'S47', 'S50', 'S53'])); // S46·S47·S50·S53 은 위 SLOP3 다중 문구 테스트
    for (const r of rules.rules) assert.ok(tested.has(r.id), `${r.id} 단위 테스트 없음`);
  });
});

describe('옵션·출력', () => {
  test('--only 는 해당 규칙만, manual 규칙은 위반이 아니라 리뷰 큐로만 나간다', () => {
    const rows = rowsFromStrings([{ text: '코인은 이때가 제일 좋다. 환율은 네가 정한다.', kind: 'flavor:screen' }]);
    const all = runLint({ rows, rules });
    assert.ok(all.queue.some((q) => q.rule === 'S01' && q.question));
    assert.ok(!all.violations.some((v) => ['S01', 'S02', 'S03', 'S05', 'S07', 'S14'].includes(v.rule)));
    const only = runLint({ rows, rules, only: ['S06'] });
    assert.ok(only.violations.every((v) => v.rule === 'S06'));
    assert.equal(only.queue.length, 0);
  });
  test('baseline: 사유 필수, 허용된 위반은 active 에서 빠진다', () => {
    const v = [{ rule: 'S25', src: 'a.js', text: '트립', severity: 'error' }];
    assert.throws(() => applyBaseline(v, { allow: [{ rule: 'S25', src: 'a.js', text: '트립' }] }), /사유/u);
    const b = applyBaseline(v, { allow: [{ rule: 'S25', src: 'a.js', text: '트립', reason: '테스트' }, { rule: 'S01', src: 'x', text: 'y', reason: '낡음' }] });
    assert.equal(b.active.length, 0);
    assert.equal(b.allowed.length, 1);
    assert.equal(b.stale.length, 1);
  });
  test('CLI: --strings 로 검사하고 --fail-on error 면 exit 1, 산출물이 쓰인다', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slop-'));
    const input = path.join(dir, 'in.json');
    fs.writeFileSync(input, JSON.stringify([{ text: '코인을 고르세요', kind: 'ui:scene' }, { text: '코인을 골라요', kind: 'ui:scene' }]));
    const outJson = path.join(dir, 'out.json');
    const queue = path.join(dir, 'q.json');
    const run = (...extra) => spawnSync('node', [path.join(ROOT, 'tools/slop_lint.mjs'), '--strings', input, '--out', outJson, '--queue', queue, ...extra], { encoding: 'utf8' });
    const r1 = run('--fail-on', 'error');
    assert.equal(r1.status, 1, r1.stderr + r1.stdout);
    const out = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    assert.equal(out.rows, 2);
    assert.deepEqual(out.violations.map((v) => [v.rule, v.severity]), [['S12', 'error']]);
    assert.ok(Array.isArray(JSON.parse(fs.readFileSync(queue, 'utf8')).queue));
    fs.writeFileSync(input, JSON.stringify(['코인을 골라요']));
    const r2 = run('--fail-on', 'error', '--summary');
    assert.equal(r2.status, 0, r2.stderr);
    assert.match(r2.stdout, /규칙별 건수/u);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  test('규칙집 정규식은 전부 컴파일되고 어휘 목록은 비어 있지 않다', () => {
    for (const [k, v] of Object.entries(rules.lexicons)) {
      if (k.endsWith('_regex') || k === 'abstract_as_object') for (const p of Array.isArray(v) ? v : typeof v === 'string' ? [v] : Object.values(v)) assert.ok(new RegExp(p, 'u'), k);
    }
    assert.equal(rules.rules.length, 53); // TXT2a 33 + TXT3(2차 리뷰) S34~S38 + TERM1(용어집) S39~S41 + FX68 S42 + SLOP3(검수관) S43~S53
    assert.ok(Object.keys(sev).every((id) => ['error', 'warn', 'info'].includes(sev[id])));
  });
});
