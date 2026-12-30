// 키워드 사전(K8): 탐지 규칙, 사전 무결성(RULES 상태 표 1:1·수치), 실제 게임 텍스트 전수 스캔(누락 0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createKeywordIndex, findKeywordSpans, findKeywords, rankKeywords, segmentLine, PANEL_MAX } from '../../src/shared/keywords.js';
import { collectGameTexts } from '../../src/shared/keywords_corpus.js';
import { STATUS_INFO } from '../../src/client/battle/model.js';
import { wrapText } from '../../src/client/text.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const kw = createKeywordIndex(load('keywords.json'));
const constants = load('constants.json');
const rulesMd = readFileSync(new URL('../../docs/RULES.md', import.meta.url), 'utf8');
const names = (text) => findKeywords(text, kw.list).map((h) => h.id);

// ───────── 탐지 ─────────
test('조사·어미 허용', () => {
  assert.deepEqual(names('적에게 취약을 2 건다'), ['vulnerable']);
  assert.deepEqual(names('앞 코인을 복제한다'), ['clone']);
  assert.deepEqual(names('다음 굴림을 예지한다'), ['foresight']);
  assert.deepEqual(names('용해가 걸린 적'), ['melt']);
  assert.deepEqual(names('트립이 5 이상이면'), ['trip']);
  assert.deepEqual(names('공명×3'), ['streak']);
});

test('다른 단어 오탐 방지', () => {
  assert.deepEqual(names('취약점을 노린다'), []);
  assert.deepEqual(names('용해제가 필요하다'), []);
  assert.deepEqual(names('예지몽을 꾼다'), []);
  assert.deepEqual(names('복제품'), []);
  assert.deepEqual(names('힘든 하루'), []);
  assert.deepEqual(names('저주받은 자'), []);
});

test('최장 일치: 배드 트립 > 트립, 트립 배수 > 트립', () => {
  assert.deepEqual(names('배드 트립이 터지면'), ['bust']);
  assert.deepEqual(names('트립 배수 분자 +1'), ['tripmult']);
  assert.deepEqual(names('안전선을 넘으면 배드 트립'), ['safeline', 'bust']);
});

test('별칭: 스트릭=공명, 뒤집기=플립, 에지=가장자리, #태그', () => {
  assert.deepEqual(names('공명(스트릭) 5 를 만든다'), ['streak']);
  assert.equal(kw.spans('공명(스트릭)').length, 2);
  assert.deepEqual(names('앞 코인 뒤집기'), ['flip']);
  assert.deepEqual(names('에지 확률'), ['edge']);
  assert.deepEqual(names('#타격 #행운'), ['tag_strike', 'tag_luck']);
});

test('scan:false 항목(피해·방어도·앞면)은 본문에서 찾지 않는다', () => {
  assert.deepEqual(names('피해 6, 방어 3, 앞면 뒷면'), []);
  assert.ok(kw.get('damage') && kw.get('block'));
});

test('span 위치·같은 id 중복·캐시', () => {
  const t = '취약 2, 취약 1';
  const s = findKeywordSpans(t, kw.list);
  assert.deepEqual(s.map((x) => [x.start, x.end]), [[0, 2], [6, 8]]);
  assert.equal(findKeywordSpans(t, kw.list), s, '같은 텍스트는 캐시된 같은 배열');
  assert.equal(names(t).length, 1);
  assert.deepEqual(findKeywordSpans('', kw.list), []);
  assert.deepEqual(findKeywordSpans(null, kw.list), []);
});

test('rank: 상태 > 용어 > 태그, 최대 5개', () => {
  const t = '#타격 콜 정산 행운 트립 취약 모조 용해';
  const r = rankKeywords(findKeywords(t, kw.list), kw.list);
  assert.equal(r.length, PANEL_MAX);
  assert.deepEqual(r.slice(0, 2).map((k) => k.id), ['vulnerable', 'melt']);
  assert.ok(r.slice(2).every((k) => k.category === 'term'));
  assert.equal(kw.find(['취약', '용해', '예지']).length, 3);
});

test('segmentLine: 줄바꿈 후에도 강조 구간이 맞는다', () => {
  const text = '적에게 취약 2 와 용해 1 을 건다';
  const lines = wrapText(text, 40, 'sm');
  const segs = segmentLine(lines, text, kw.spans(text));
  const hi = segs.flat().filter((s) => s[1]).map((s) => s[0]).join('|');
  assert.equal(hi, '취약|용해');
  assert.equal(segs.map((l) => l.map((s) => s[0]).join('')).join(' ').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
});

// ───────── 사전 무결성 ─────────
test('항목 필수 필드·short ≤ 24자·id 유일·이름/별칭 충돌 없음', () => {
  assert.ok(kw.list.length >= 40, `항목 수 ${kw.list.length}`);
  const ids = new Set();
  const words = new Map();
  for (const k of kw.list) {
    assert.ok(!ids.has(k.id), `중복 id ${k.id}`);
    ids.add(k.id);
    assert.ok(['status', 'term', 'intent', 'tag'].includes(k.category), k.id);
    assert.ok(k.short && [...k.short].length <= 24, `${k.id} short ${[...(k.short || '')].length}자`);
    assert.ok(k.long && k.long.length >= 8, `${k.id} long`);
    for (const w of [k.name, ...(k.aliases || [])]) {
      assert.ok(!words.has(w) || words.get(w) === k.id, `이름/별칭 충돌 ${w}: ${words.get(w)} / ${k.id}`);
      words.set(w, k.id);
    }
  }
});

test('상태 사전 = RULES §5 상태 표 1:1 (키·한글 이름)', () => {
  const rows = [...rulesMd.matchAll(/^\| 5\.\d+ \| `?([a-z]+)`? \| ([^|]+) \|/gm)].map((m) => [m[1], m[2].trim()]);
  assert.ok(rows.length >= 18, `RULES 상태 행 ${rows.length}`);
  const statusKeys = Object.keys(constants.STATUS_RANGE);
  for (const [key, ko] of rows) {
    const k = kw.status(key);
    assert.ok(k, `RULES 상태 ${key}(${ko}) 가 사전에 없음`);
    assert.ok(ko.startsWith(k.name), `${key}: RULES '${ko}' vs 사전 '${k.name}'`);
  }
  for (const key of statusKeys) assert.ok(kw.status(key), `constants 상태 ${key}`);
  assert.deepEqual(kw.list.filter((k) => k.category === 'status').map((k) => k.statusKey).filter((k) => k !== 'vision').sort(), [...statusKeys].sort());
  for (const [key, info] of Object.entries(STATUS_INFO)) assert.equal(kw.status(key).name, info.name, `전투 STATUS_INFO 이름 ${key}`);
});

test('상태 수치 문구가 RULES·constants 와 일치', () => {
  const L = (id) => kw.get(id).long;
  assert.match(L('weak'), /3\/4/);
  assert.match(L('frail'), /3\/4/);
  assert.match(L('vulnerable'), /1\.5배/);
  assert.match(L('melt'), /방어도 무시/);
  assert.match(L('blessed'), new RegExp(`겹 수 × 5%p.*최대 ${constants.STATUS_RANGE.blessed[1]} 겹`));
  assert.match(L('jinx'), new RegExp(`겹 수 × 5%p.*최대 ${constants.STATUS_RANGE.jinx[1]} 겹`));
  assert.match(kw.get('safeline').long, new RegExp(`기본 ${constants.TRIP_SAFE}\\)`));
  assert.match(kw.get('safeline').long, new RegExp(`×${constants.BUST_STEP}%`));
  assert.match(kw.get('safeline').long, new RegExp(`최대 ${constants.BUST_CAP}%`));
  assert.match(kw.get('trip').long, new RegExp(`최대 ${constants.TRIP_MAX}\\)`));
  assert.match(kw.get('push').short, new RegExp(`트립\\+${constants.PUSH_TRIP}`));
  assert.match(kw.get('call').long, new RegExp(`×${constants.CALL_MUL_PCT / 100}`));
  assert.match(kw.get('call').long, new RegExp(`행운 \\+${constants.CALL_LUCK_DELTA}`));
  assert.match(kw.get('edge').long, new RegExp(`기본 ${constants.EDGE_BASE}%`));
  assert.match(kw.get('merge').long, new RegExp(`\\+${constants.MERGED_HEADS}%p`));
  assert.match(kw.get('merge').long, new RegExp(`\\+${constants.MERGED_EDGE}%p`));
  assert.match(kw.get('mojo').long, new RegExp(`${constants.BASE_MOJO} 으로`));
  assert.match(kw.get('draw').long, new RegExp(`${constants.BASE_DRAW} 장.*${constants.HAND_MAX} 장`));
  assert.match(kw.get('table').long, new RegExp(`${constants.TABLE_MAX} 장`));
  assert.match(kw.get('streak').long, new RegExp(`\\+${constants.STREAK_BONUS}`));
  assert.match(kw.get('luck').long, new RegExp(`[−-]${Math.abs(constants.LUCK_MIN)}~\\+${constants.LUCK_MAX}`));
  assert.match(kw.get('item').long, new RegExp(`${constants.ITEM_SLOTS} 칸`));
  assert.match(kw.get('summon').long, new RegExp(`${constants.ENEMY_MAX} 마리`));
  assert.match(kw.get('elite').long, /25~35/);
  assert.equal(constants.GOLD.elite.join('~'), '25~35');
  for (const t of Object.values(constants.STREAK_TIERS)) assert.match(kw.get('streak').long, new RegExp(`${t} `));
});

// ───────── 게임 텍스트 전수 스캔 ─────────
// 일반 명사·동사 어간 등 키워드가 아닌 말(빈도 ≥ 4). 새 용어가 생기면 사전에 넣거나(권장) 여기에 사유와 함께 추가한다.
const ALLOW = new Set(('피해 방어 코인 뒷면 앞면 회복 모든 다음 전부 체력 전투 기본 시작 턴당 최대 선택 공격 자신 제거 확률 먼저 장을 턴엔 턴에 턴은 턴을 턴마다 턴이 ' +
  '턴의 유물 조각 같은 전투마다 일반 모두 때마다 무작위 적에게 하나를 감소 무시 이번 죽으면 안에 이상으로 이상이면 이상 넣는다 보스 보상 없음 수치 종료 다시 던진다 ' +
  '피해로 피해를 피해는 방어로 방어를 받는 받는다 영구 으로 주기 런에서 복제한다 항상 않는다 코인의 코인이 코인으로 코인과 행운을 행운은 행운이 쌓아 남은 깎아 마리 던져 ' +
  '교대 순환 적중 전설 허상 실체 단타 다단 지나간다 들어간다 한다 격파한다 승리한다 테이블에 뒷면이 뒷면을 뒷면만 뒷면마다 앞면마다 앞면이 앞면이면 트립을 트립이 ' +
  '조합 정리 보다 본다 쓰고 이미 끝낸다 끝내면 만든다 정산한다 올린다 저주를 방어도 대신 점검 먹이 발광 벌레 성부 절반 상태로 보스를 가치 직후 함께 보내거나 때린다 ' +
  '죽이거나 죽인다 죽이면 건다 아낀다 빨리 확정 위험 오래 두면 힘이 방패 껍질 상대 우선 해독제 효과 포자 효율을 날개 탈피 시간 단계 하우스 실패 거절 준다 장의 ' +
  '간다 면을 무료 판다 손을 깊이 돌린다 축의금 유리 거울 쪽이 이긴다 도달한다 주머니로 ' +
  // 배수는 "콜 적중 배수"처럼 트립 배수가 아닌 곳에도 쓰여 단독으로는 강조하지 않는다.
  '배수 유지 금지 ' +
  // CUR1: "저주 코인 — 뽑히면 저절로 던져짐" 이벤트 선택지 문구(일반 동사, 새 용어 아님).
  '저절로 던져짐').split(/\s+/));

const stripSuffix = (w) => (w.length > 2 && /[은는이가을를에의로와과도만]$/.test(w) ? w.slice(0, -1) : w);

test('게임 텍스트 전수 스캔: 상태 이름·용어가 모두 사전에 있고 감지된다', () => {
  const texts = collectGameTexts(load);
  assert.ok(texts.length > 600, `말뭉치 ${texts.length}`);

  // 1) 상태 이름(STATUS_INFO·RULES) 이 등장하는 모든 문장에서 감지돼야 한다.
  const statusNames = Object.values(STATUS_INFO).map((s) => s.name);
  const missing = [];
  for (const t of texts) {
    for (const n of statusNames) {
      const re = new RegExp(`(^|[^가-힣A-Za-z])${n}(?![가-힣A-Za-z])`);
      if (re.test(t.text) && !kw.spans(t.text).some((s) => t.text.slice(s.start, s.end) === n)) missing.push(`${t.src}/${t.id}: ${n} ← ${t.text}`);
    }
  }
  assert.deepEqual(missing, [], '상태 이름 감지 누락');

  // 2) 반드시 사전에 있어야 하는 용어(RULES 용어 고정 목록 + 화면 용어)
  const REQUIRED = ['예지', '공명', '푸시', '트립', '안전선', '배드 트립', '콜', '행운', '축복', '징크스', '저주', '글리치', '틸트', '모조', '플립', '리토스', '복제', '가장자리',
    '정산', '테이블', '소멸','더미', '강화', '합성', '리포지', '비전', '드로우', '토스', '착지', '주머니', '보유', '소환', '정화', '면역', '배드 바이브', 'Trip Depth', '정예', '유물', '소모품', '별빛 조각'];
  for (const r of REQUIRED) assert.ok(names(r).length === 1 && kw.get(names(r)[0]), `필수 용어 누락: ${r}`);

  // 3) 빈도 ≥ 4 인 한글 단어 중 사전에도 허용 목록에도 없는 것 = 누락 후보 → 비어 있어야 한다.
  const freq = new Map();
  for (const t of texts) {
    const covered = new Uint8Array(t.text.length);
    for (const s of kw.spans(t.text)) covered.fill(1, s.start, s.end);
    for (const m of t.text.matchAll(/[가-힣]{2,}/g)) {
      if (covered[m.index]) continue;
      const w = m[0];
      freq.set(w, (freq.get(w) || 0) + 1);
    }
  }
  const unknown = [...freq].filter(([w, n]) => n >= 4 && !ALLOW.has(w) && !ALLOW.has(stripSuffix(w))).map(([w, n]) => `${w}:${n}`);
  assert.deepEqual(unknown, [], '사전/허용 목록에 없는 빈출어(새 용어면 data/keywords.json 에 추가)');
});

test('코인 툴팁 부가 표기(합성·면 교환·소멸·보유·태그)도 사전에서 찾는다', () => {
  assert.deepEqual(names('합성 · 일반 · 소멸 · 보유  ·  트립 +1'), ['merge', 'vanish', 'retain', 'trip']);
  assert.deepEqual(names('면 교환'), ['swapfaces']);
});
