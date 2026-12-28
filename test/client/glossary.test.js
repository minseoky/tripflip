// HW-02: 용어집 정적 검사 — 폐기된 용어가 플레이어에게 보이는 문자열(data/*.json 의 문장, src/client 의 문자열 리터럴)에 남지 않는다.
// 규범: 공명(=체인·스트릭·쿨 폐기) · 가장자리(=에지 폐기) · 모조(=코스트 폐기) · 배드 트립(=버스트 폐기) · 별빛 조각(=골드 폐기) · 정산(=캐시아웃 폐기)
//       · 예지는 코인 효과(다음 굴림 미리보기)로만 쓴다(가장자리의 별칭 아님).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

// [패턴, 대신 쓸 말]
const BANNED = [
  [/스트릭/, '공명'], [/체인/, '공명'], [/연쇄/, '공명'], [/쿨(?![가-힣])/, '공명'],
  [/에지/, '가장자리'], [/코스트/, '모조'], [/버스트/, '배드 트립'], [/캐시아웃/, '정산'],
  [/골드/, '별빛 조각'], [/클론/, '복제'], [/\(예지\)/, '가장자리'], [/가장자리\(에지\)/, '가장자리'],
  [/을\(를\)|이\(가\)|은\(는\)|와\(과\)|으로\(로\)/, '조사 유틸(josa)'],
  [/분자/, '트립 배수 +n'],
];

// 데이터에서 문장이 아닌 키(식별자·별칭·개발 설명)는 검사 제외
const SKIP_KEYS = new Set(['id', 'art', 'file', 'aliases', 'desc', '_doc', 'note', 'notes', 'icon', 'statusKey', 'comment', 'source', 'prompt', 'tags', 'unlock']);

function* strings(v, key = '') {
  if (typeof v === 'string') { yield [key, v]; return; }
  if (Array.isArray(v)) { for (const x of v) yield* strings(x, key); return; }
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP_KEYS.has(k)) yield* strings(x, k);
}

// 플레이어에게 보이지 않는 도구 데이터: 슬롭 규칙집(폐기어 목록 자체)·베이스라인·문구 다이어트 작업표 (INT1)
const TOOL_DATA = new Set(['slop_rules.json', 'slop_baseline.json', 'text_diet.json', 'text_diet_new_TXT1b1_events.json', 'text_diet_new_TXT1b2_coins_relics.json', 'text_diet_new_TXT1b3_world.json', 'text_diet_new_TXT1b4_code_strings.json']);
const DATA_FILES = fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json') && f !== 'assets_manifest.json' && !TOOL_DATA.has(f));

test('data/*.json 문장에 폐기 용어가 없다', () => {
  const bad = [];
  for (const f of DATA_FILES) {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
    for (const [k, s] of strings(j)) for (const [re, use] of BANNED) if (re.test(s)) bad.push(`${f}.${k}: "${s.slice(0, 50)}" → ${use}`);
  }
  assert.deepEqual(bad, []);
});

function* clientFiles(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/bgm/.test(e.name)) yield* clientFiles(p); } else if (e.name.endsWith('.js') && !/^(bgm|dsp|sfx)/.test(e.name)) yield p;
  }
}

test('src/client 문자열에 폐기 용어가 없다(주석 제외)', () => {
  const bad = [];
  for (const p of clientFiles(path.join(ROOT, 'src/client'))) {
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      const code = line.replace(/\s\/\/.*$/, '');
      for (const [re, use] of BANNED) if (re.test(code)) bad.push(`${path.relative(ROOT, p)}:${i + 1} ${re} → ${use}`);
    });
  }
  assert.deepEqual(bad, []);
});

test('키워드 사전 short/long 에 변수 n 이 그대로 노출되지 않는다', () => {
  const kw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/keywords.json'), 'utf8')).keywords;
  const bad = [];
  for (const k of kw) for (const f of ['short', 'long']) if (/(^|[^A-Za-z가-힣])n([^A-Za-z]|$)|\dn%/.test(k[f] || '')) bad.push(`${k.id}.${f}: ${k[f]}`);
  assert.deepEqual(bad, []);
});

test('상태이상 설명(battle/model.js)에도 n 이 없다', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/client/battle/model.js'), 'utf8');
  const bad = src.split('\n').filter((l) => /desc: '.*(^|[^A-Za-z])n([^A-Za-z]|$)/.test(l));
  assert.deepEqual(bad, []);
});

test('키워드 별칭: 폐기 용어는 별칭으로만 남고 정식 이름이 아니다', () => {
  const kw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/keywords.json'), 'utf8')).keywords;
  const names = kw.map((k) => k.name).join('|');
  for (const [re] of BANNED.slice(0, 8)) assert.ok(!re.test(names), `${re} 가 키워드 이름에 있음`);
  assert.equal(kw.find((k) => k.id === 'streak').name, '공명');
  assert.equal(kw.find((k) => k.id === 'edge').name, '가장자리');
});
