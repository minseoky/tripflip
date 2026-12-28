// TXT2b 게이트 + TXT1c 회귀 고정: 플레이어 대면 문구가 슬롭 규칙(data/slop_rules.json)의 error 를 어기면 npm test 가 실패한다.
// TXT1c 적용 뒤 baseline 에는 사유 분류표(아래 REASONS)에 있는 항목만 남는다(v1 동결·오탐·고유 표기 등). 정책·갱신 방법: docs/SLOP_RULES.md §9, 목록: docs/TEXT_DIET.md §적용 결과.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../../tools/lib/corpus.mjs';
import { runLint, applyBaseline, loadRules } from '../../../tools/slop_lint.mjs';

const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/slop_baseline.json'), 'utf8'));
const rules = loadRules();
const result = runLint({ rules });
const errors = result.violations.filter((v) => v.severity === 'error' && !v.corpus);
const rows = result.corpus.rows.filter((r) => r.scope === 'v2');

// 문구 다이어트 이전(2026-12-28, TXT1a 감사 직전) 측정값 — 비율 하한의 분모.
const BEFORE = { flavorRows: 645, flavorSentences: 1635 };
// baseline 에 올릴 수 있는 사유 분류. 이 밖의 사유는 허용하지 않는다(임의 허용 금지).
const REASONS = ['v1 동결', '조건 충족 배너', '치환 코드', '고유 표기', '오탐'];

describe('문구 정책 게이트(slop_lint --fail-on error)', () => {
  test('baseline 의 모든 허용 항목은 분류된 사유(reason)를 가진다', () => {
    assert.ok(Array.isArray(baseline.allow));
    for (const a of baseline.allow) {
      assert.ok(a.rule && a.src && a.text, JSON.stringify(a));
      assert.ok(typeof a.reason === 'string' && REASONS.some((r) => a.reason.startsWith(r)), `사유 분류 밖: ${a.rule} ${a.src} — ${a.reason}`);
      assert.ok(rules.rules.some((r) => r.id === a.rule), `없는 규칙: ${a.rule}`);
    }
    assert.ok(baseline.allow.length <= 30, `baseline ${baseline.allow.length}건 — TXT1c 종료 시점(26건) 이하로 유지`);
  });

  test('baseline 밖의 error 위반이 없다(새 문구는 error 규칙을 어기면 안 된다)', () => {
    const { active } = applyBaseline(errors, baseline);
    const msg = active.slice(0, 20).map((v) => `${v.rule} ${v.src}:${v.line ?? v.key}${v.id ? `#${v.id}` : ''} ${JSON.stringify(v.evidence)} — ${(v.sentence || v.text).slice(0, 60)}`).join('\n');
    assert.equal(active.length, 0, `error 위반 ${active.length}건(새 문구가 규칙을 어김; 문구를 고치거나 기준선에 사유와 함께 올릴 것):\n${msg}`);
  });

  test('baseline 에 이미 해소된 항목(stale)이 남아 있지 않다', () => {
    const { stale } = applyBaseline(errors, baseline);
    assert.deepEqual(stale.map((s) => `${s.rule} ${s.src} ${s.text.slice(0, 30)}`), []);
  });

  test('보존 목록·모범 문구는 baseline 없이도 error 0', () => {
    const keep = new Set(rules.preserve.map((p) => p.text));
    const bad = errors.filter((v) => keep.has(v.text));
    assert.deepEqual(bad.map((v) => v.rule), []);
  });
});

describe('TXT1c 회귀 고정: 플레이버 비율·구조·화자', () => {
  test('플레이버 문구 수·문장 수는 다이어트 이전의 60% 이하', () => {
    const s = result.stats;
    assert.ok(s.flavor_rows <= BEFORE.flavorRows * 0.6, `플레이버 ${s.flavor_rows}건 > ${Math.floor(BEFORE.flavorRows * 0.6)}`);
    assert.ok(s.flavor_sentences <= BEFORE.flavorSentences * 0.6, `플레이버 문장 ${s.flavor_sentences} > ${Math.floor(BEFORE.flavorSentences * 0.6)}`);
  });

  test('이벤트 서술 구조 3연속(S21)·문장 수 패턴 3연속 폭주 없음', () => {
    const s21 = result.violations.filter((v) => v.rule === 'S21' && !v.corpus);
    assert.deepEqual(s21.map((v) => `${v.src}:${v.key}`), []);
    assert.ok(result.stats.event_desc_opener_ratio <= 0.6, `묘사로 시작하는 이벤트 ${result.stats.event_desc_opener_ratio}`);
  });

  test('시스템 문구에 반말·합쇼체 혼재 0(S12 error — baseline 의 오탐 1건 제외)', () => {
    const { active } = applyBaseline(errors.filter((v) => v.rule === 'S12'), baseline);
    assert.deepEqual(active.map((v) => `${v.src}:${v.line ?? v.key} ${v.text.slice(0, 30)}`), []);
    // 시스템·안내 종류(system:·ui:)의 S12 는 baseline 에서도 NPC 대사 오탐(튜토리얼 허수아비) 하나뿐이어야 한다.
    const allowed12 = baseline.allow.filter((a) => a.rule === 'S12');
    assert.ok(allowed12.length <= 1, JSON.stringify(allowed12));
  });

  test('금지 패턴(슬롭 리뷰 §1 회귀): 추상 선언·칭찬·접두 해설·"은 원래" 철학', () => {
    // data/·v2 코드 문구만 본다. concepts.js 의 v1 카드 템플릿은 baseline(v1 동결)이라 제외.
    const target = rows.filter((r) => !/^src\/client\/explain\/concepts\.js$/.test(r.src));
    const FORBIDDEN = [
      ['"~은/는 원래 …이다/이지" 철학', /(은|는) 원래 [^.\n]*(법이다|법이지|것이다|이지|이다)\./],
      ['"…이지." 추상 선언', /(운|확률|행운|시간|기억|꿈|소원|선택|욕심|탐욕|가능성|희망|인생|세상|운명)(은|는) [^.\n]{0,24}이지\.(\s|$)/],
      ['선택 칭찬', /괜찮은 선택|좋은 선택|훌륭한 선택|정답이(야|에요|다)/],
      ['"방금 발생한 건" 접두 해설', /방금 발생한 건 /],
      ['"아직 아무 ~도 아니다" 계열', /아직 아무 [가-힣]+도 아니/],
      ['"늘 그랬다" 꼬리', /늘 그랬다/],
      ['"방금 일어난 일 —" 제목 접두(v2)', /방금 일어난 일 — /],
    ];
    const hits = [];
    for (const [name, re] of FORBIDDEN) for (const r of target) if (re.test(r.text)) hits.push(`${name}: ${r.src}:${r.line ?? r.key} ${r.text.slice(0, 50)}`);
    assert.deepEqual(hits, []);
  });

  test('플레이버(flavor·feel)는 선택 필드 — 있다면 빈 문자열이 아니다(없앨 때는 필드를 지운다)', () => {
    // 이벤트 resultText "" 는 스키마가 필수 필드로 두고 결과 칩만 보이게 하는 값이라 여기서 보지 않는다(event.js 가 빈 결과문은 본문 줄을 그리지 않는다).
    const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    const empty = [];
    const walk = (v, p) => {
      if (typeof v === 'string') { if (/(^|\.)(flavor|feel)$/.test(p) && v.trim() === '') empty.push(p); } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
    };
    for (const f of ['data/v2/coins.json', 'data/v2/relics.json', 'data/v2/enemies.json', 'data/v2/bosses.json', 'data/v2/species.json', 'data/v2/items.json', 'data/v2/events.json']) walk(rd(f), f);
    assert.deepEqual(empty, []);
  });

  test('유물 text 는 해요체·명사형(평서 -다 종결 없음), 효과 수치는 그대로 두고 문장만 바꿨다', () => {
    const relics = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/v2/relics.json'), 'utf8')).relics;
    const bad = relics.flatMap((r) => r.text.split(/(?<=[.!?])\s+/).filter((s) => /[가-힣]다[.)]?$/.test(s)).map((s) => `${r.id}: ${s}`));
    assert.deepEqual(bad, []);
  });
});
