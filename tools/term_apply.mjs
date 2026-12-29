#!/usr/bin/env node
// TERM1 모호 용어 일괄 교체(멱등). 정본: data/v2/glossary.json · docs/TERMS.md. 사용: node tools/term_apply.mjs [--dry-run] [--verbose]
//  1. 키워드 별칭 충돌 해소: jinx 의 '저주', oneshot 의 '소멸'·'보유' 를 data/v2/keywords.json 에서 지우고
//     src/shared/v2/keywords.js 의 내장 복사본(KEYWORDS_JSON)을 같은 내용으로 맞춘다(tools/fx31/apply_keywords.mjs 와 같은 방식).
//  2. 면 텍스트 재생성: src/shared/v2/terms.js 의 용어 상수로 faceTextPlain() 가 바뀌었으므로 coins.json 과 spec(coin_pool·curse·job)의 face/up 텍스트를 다시 만든다.
//  3. 손으로 쓴 데이터·코드·문서·테스트 문구는 아래 표(DATA_RULES·CODE_RULES)로 before → after 치환. before 가 그대로 있어야만 바꾼다(없으면 건너뛰고 보고 —
//     병렬 작업이 같은 줄을 먼저 바꿨을 때). after 에 before 가 들어 있지 않으므로 두 번 돌려도 같다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceTextPlain } from '../src/shared/v2/migrate.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');
const VERBOSE = process.argv.includes('--verbose');
const P = (f) => path.join(ROOT, f);
const rd = (f) => JSON.parse(fs.readFileSync(P(f), 'utf8'));
const wr = (f, j) => { if (!DRY) fs.writeFileSync(P(f), `${JSON.stringify(j, null, 2)}\n`); };
const report = [];
const log = (s) => { report.push(s); console.log(s); };

// ── 1. 키워드 별칭 ─────────────────────────────────────────────
export const ALIAS_REMOVE = { jinx: ['저주'], oneshot: ['소멸', '보유'] };
function applyAliases() {
  const kw = rd('data/v2/keywords.json');
  let n = 0;
  for (const k of kw.keywords) {
    const rm = ALIAS_REMOVE[k.id];
    if (!rm) continue;
    const before = k.aliases.length;
    k.aliases = k.aliases.filter((a) => !rm.includes(a));
    n += before - k.aliases.length;
  }
  log(`keywords.json 별칭 제거 ${n}건${n ? '' : '(이미 적용됨)'}`);
  if (n) wr('data/v2/keywords.json', kw);
  // 내장 복사본 동기화(FX31 apply_keywords 와 같은 블록 교체) — 데이터 파일이 정본
  const jsPath = 'src/shared/v2/keywords.js';
  const src = fs.readFileSync(P(jsPath), 'utf8');
  const start = src.indexOf('const KEYWORDS_JSON = ');
  const end = src.indexOf('const HELP_JSON = ');
  if (start < 0 || end < 0) { log(`SKIP ${jsPath}: KEYWORDS_JSON 블록을 못 찾음`); return; }
  const block = `const KEYWORDS_JSON = ${JSON.stringify(kw, null, 2)};\n`;
  const next = src.slice(0, start) + block + src.slice(end);
  if (next !== src) { log(`${jsPath} 내장 복사본 동기화`); if (!DRY) fs.writeFileSync(P(jsPath), next); } else log(`${jsPath} 내장 복사본 이미 같음`);
}

// ── 2. 면 텍스트 재생성 ────────────────────────────────────────
function regenFaces() {
  const live = rd('data/v2/coins.json');
  const names = {};
  for (const c of live.coins) names[c.id] = c.name;
  const fix = (list, label) => {
    let n = 0;
    for (const c of list || []) {
      names[c.id] ??= c.name;
      for (const F of ['H', 'T']) {
        const f = c.faces?.[F];
        if (!f) continue;
        const t = faceTextPlain(f, { names, curse: c.curse ?? null });
        if (f.text !== t) { if (VERBOSE) log(`  ${label} ${c.id}.${F}: ${f.text} → ${t}`); f.text = t; n++; }
        const u = c.up?.[F];
        if (u) {
          const ut = faceTextPlain({ ...f, ...u }, { names });
          if (u.text !== ut) { if (VERBOSE) log(`  ${label} ${c.id}.up.${F}: ${u.text} → ${ut}`); u.text = ut; n++; }
        }
      }
    }
    return n;
  };
  const n0 = fix(live.coins, 'coins');
  log(`coins.json 면 텍스트 재생성 ${n0}건`);
  if (n0) wr('data/v2/coins.json', live);
  for (const [file, pick] of [['data/v2/coin_pool_spec.json', (j) => j.coins], ['data/v2/curse_spec.json', (j) => [...(j.curses || []), ...(j.supportCoins || [])]], ['data/v2/job_spec.json', (j) => j.newCoins]]) {
    if (!fs.existsSync(P(file))) continue;
    const j = rd(file);
    const n = fix(pick(j), path.basename(file));
    log(`${file} 면 텍스트 재생성 ${n}건`);
    if (n) wr(file, j);
  }
}

// ── 3. 손으로 쓴 문구 표 ───────────────────────────────────────
// JSON 데이터: 모든 문자열 값에서 before → after (id·art·icon 등 식별자 키 제외). count 는 기대 건수(0 이면 이미 적용).
const SKIP_KEYS = new Set(['id', 'art', 'icon', 'file', 'statusKey', 'sprite', 'portrait', 'bg', 'bgm', 'prompt']);
export const DATA_RULES = [
  // 판 — 조사 없는 명사 묶음 → '판 위', 게임 뜻 → 전투·런
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '전투마다 1회: 판 코인 하나를 뒤집어요.', after: '전투마다 1회: 판 위 코인 하나를 뒤집어요.' },
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '정산 시 판의 저주 1장마다 무작위 적에게 피해 6.', after: '정산 시 판 위의 저주 코인 1장마다 무작위 적에게 피해 6.' },
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '정산 시 판 끝 세 장이 앞·뒤·앞 또는 뒤·앞·뒤면 회복 3.', after: '정산 시 판 위 마지막 세 장이 앞·뒤·앞 또는 뒤·앞·뒤면 회복 3.' },
  { files: ['data/v2/species.json', 'data/v2/job_spec.json'], before: '복제로 판을 채우고 판 코인 수로 터뜨린다', after: '복제로 판을 채우고 판 위 코인 수로 터뜨린다' },
  { files: ['data/v2/species.json', 'data/v2/job_spec.json'], before: '뽑기로 손을 불리고 손 코인 수로 때린다', after: '뽑기로 손을 불리고 손의 코인 수로 때린다' },
  { files: ['data/v2/events.json', 'data/v2/curse_spec.json'], before: '다음 판 운을 당겨 줄까', after: '다음 전투 운을 당겨 줄까' },
  { files: ['data/flavor.json'], before: '판을 이기면 보기 시작할 것이다.', after: '전투를 이기면 보기 시작할 것이다.' },
  { files: ['data/flavor.json'], before: '다음 판 칩은 빌려줄게.', after: '다음 런 칩은 빌려줄게.' },
  { files: ['data/lore.json'], before: '판을 다 잃고도 웃는 건', after: '다 잃고도 웃는 건' },
  { files: ['data/v2/achievements.json'], before: '매일 한 판', after: '매일 한 런' },
  { files: ['data/flavor.json'], before: '눌은 뒷면 위에 앉아 다음 판을 기다린다.', after: '눌은 뒷면 위에 앉아 다음 전투를 기다린다.' },
  // 저주(코인)를 사고판다 — 상태 징크스와 갈리게 '저주 코인'
  { files: ['data/v2/species.json', 'data/v2/job_spec.json'], before: '저주를 사고팔며 저주가 던져질 때마다', after: '저주 코인을 사고팔며 저주가 던져질 때마다' },
  { files: ['data/v2/events.json', 'data/v2/curse_spec.json'], before: '“여긴 저주를 사면 다른 게 싸져.”', after: '“여긴 저주 코인을 사면 다른 게 싸져.”' },
  // 방어도 → 방어
  { files: ['data/v2/enemies.json'], before: '찾을 수 없음. 네 방어도 말이야.', after: '찾을 수 없음. 네 방어 말이야.' },
  // 손 — 명사 묶음
  { files: ['data/v2/coins.json', 'data/v2/curse_spec.json'], before: '손에 남으면: 손 코인 1장 소멸', after: '손에 남으면: 손에서 코인 1장 소멸' },
  // 앞 코인 → 직전 코인
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '턴마다 첫 저주가 던져지면 그 앞 코인을 복제해요.', after: '턴마다 첫 저주가 던져지면 그 직전 코인을 복제해요.' },
  // 더미 — 앞말 없는 더미
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '더미를 다시 섞을 때마다 뽑기 1.', after: '뽑을 더미를 다시 섞을 때마다 뽑기 1.' },
  { files: ['data/v2/relics.json', 'data/v2/coin_pool_spec.json', 'data/v2/curse_spec.json'], before: '전투 시작 시 더미에 납 조각 1장.', after: '전투 시작 시 뽑을 더미에 납 조각 1장.' },
  // 저주(징크스 별칭 충돌) — 코인 등급은 '저주 코인'
  { files: ['data/v2/enemies.json'], before: '끈끈한 축원: 저주 1', after: '끈끈한 축원: 저주 코인 1' },
  { files: ['data/v2/enemies.json'], before: '저주 거래: 저주 1', after: '저주 거래: 저주 코인 1' },
  { files: ['data/v2/events.json', 'data/v2/curse_spec.json'], before: '변환한다 (저주 1장 → 고급 코인, −40)', after: '변환한다 (저주 코인 1장 → 고급 코인, −40)' },
  // 배수 — '열기 배수'·'정산 피해' → 배수·정산 때 피해
  { files: ['data/v2/keywords.json'], before: '정산 피해에 곱해지는 수', after: '정산 때 피해에 곱해지는 수' },
  { files: ['data/v2/keywords.json'], before: '열기 배수가 곱해져요.', after: '배수가 곱해져요.' },
];
// 코드·문서·테스트: 파일 본문에서 before(정확히 그 문자열) → after. count = 기대 등장 수(기본 1).
export const CODE_RULES = [
  ['src/client/scenes/battle_v2.js', "'뒤집을 판 코인을 골라요'", "'뒤집을 판 위 코인을 골라요'"],
  ['src/client/battle/v2/model.js', '× 열기 배수 ${multExact(c.mult)}', '× 배수 ${multExact(c.mult)}'],
  ['src/client/battle/v2/model.js', '× 열기 배수 ${multExact(mult)}', '× 배수 ${multExact(mult)}'],
  ['src/client/battle/v2/model.js', '초과: 앞 코인들이 이미 적을 쓰러뜨렸어요', '초과: 앞서 놓인 코인들이 이미 적을 쓰러뜨렸어요'],
  ['src/client/battle/v2/model.js', "case 'cleanse': parts.push('정화'); break;", "case 'cleanse': parts.push('나쁜 상태 제거'); break;"],
  ['src/client/battle/v2/tips.js', '열기 배수 ${multText(row.mult)} — 정산할 때', '배수 ${multText(row.mult)} — 정산할 때'],
  ['src/client/battle/v2/tips.js', '피해에만 열기 배수가 곱해져요', '피해에만 배수가 곱해져요'],
  ['src/client/explain/concepts_v2.js', '열기 배수는 피해에만 곱해요', '배수는 피해에만 곱해요'],
  ['src/client/species_passives.js', '(열기 배수는 그대로)', '(배수는 그대로)'],
  ['src/client/species_passives.js', '모든 코인의 정산 효과 수치가 ${sgn(allBonus)} 돼요.', '모든 코인이 정산 때 내는 수치가 ${sgn(allBonus)} 돼요.'],
  ['src/client/battle/v2/cause.js', '`← 잔열${', '`← 넘어온 열기${'],
  ['src/client/strat.js', "'내 덱 방향이에요. 조금 더 자주 나와요'", "'내 주머니 방향이에요. 조금 더 자주 나와요'"],
  ['src/client/scenes/pouchview.js', "{ draw: '뽑기 더미', discard: '버림 더미', exhaust: '소멸 더미' }", "{ draw: '뽑을 더미', discard: '버린 더미', exhaust: '소멸 더미' }"],
  ['src/client/scenes/result.js', "label: '한 판 더'", "label: '한 번 더'"],
  ['src/client/scenes/result.js', "'포기한 판은 기록 제외'", "'포기한 런은 기록 제외'"],
  ['src/client/scenes/result.js', "'이번 판 해금'", "'이번 런 해금'"],
  ['src/client/scenes/shop.js', '`저주를 받고 별빛 조각 +${', '`저주 코인을 받고 별빛 조각 +${'],
  ['src/client/scenes/credits.js', '문어 딜러의 월급은 다음 판에 나온대요.', '문어 딜러의 월급은 다음 런에 나온대요.'],
  ['src/client/gfx/cursechip.js', "const label = k === 'cursesOnTable' ? '판에 저주' : k === 'cursesInHand' ? '손에 저주' : '저주';\n  return { var: k, n, text: `${label} ${n}장 보유`, active: n > 0 };", "const label = k === 'cursesOnTable' ? '판 위 저주 코인' : k === 'cursesInHand' ? '손의 저주 코인' : '저주 코인';\n  return { var: k, n, text: `${label} ${n}장`, active: n > 0 };"],
  // 손 요약 접두 목록: 앞 코인 → 직전 코인, "손에서 코인 1장 소멸" 의 대표 낱말이 '손에서' 가 아니라 '소멸' 이 되게(요약 "소멸1", 폭 ≤ 38px)
  ['src/client/gfx/coinfaces.js', '/^(모든 적|적|앞 코인|자신|코인 하나)\\s+/', '/^(모든 적|적|직전 코인|자신|코인 하나|손에서 코인)\\s+/'],
  ['src/client/runscreens/model.js', "'면 강화 1회와 함께 저주가 쌓여요'", "'면 강화 1회와 함께 저주 코인이 쌓여요'"],
  // v2 코인 상세에도 보이는 라벨(캡처로 확인) — 폐기어 '행운' 을 지운다(baseline 의 'v1 동결' 사유는 틀렸으므로 항목 삭제)
  ['src/client/scenes/coindetail.js', "'지금 전투 기준' : '기본 행운 반영'", "'지금 전투 기준' : '기본 확률 기준'"],
  ['src/client/keywords/status_tip.js', '`지금: 방어도를 얻을 때 ${', '`지금: 방어를 얻을 때 ${'],
  ['src/client/keywords/status_tip.js', '`지금: 얻는 방어도 ×3/4.', '`지금: 얻는 방어 ×3/4.'],
  // 테스트(문구 계약)
  ['test/shared/v2/migrate.test.js', "'앞 코인 뒤집기'", "'직전 코인 뒤집기'"],
  ['test/shared/v2/fx18.test.js', '× 열기 배수 2.2 × 약화', '× 배수 2.2 × 약화'],
  ['test/shared/v2/fx18.test.js', "'면 피해 8 × 열기 배수 2.5 = 20'", "'면 피해 8 × 배수 2.5 = 20'"],
  ['test/shared/v2/fx18.test.js', '/^초과: 앞 코인들이 이미 적을 쓰러뜨렸어요', '/^초과: 앞서 놓인 코인들이 이미 적을 쓰러뜨렸어요'],
  ['test/shared/v2/fx18.test.js', "'각 코인의 면 피해 합 5 × 열기 배수 2.2 = 11'", "'각 코인의 면 피해 합 5 × 배수 2.2 = 11'"],
  ['test/client/c1_oddsbar_fx.test.js', "'← 잔열 · 불씨'", "'← 넘어온 열기 · 불씨'"],
  ['test/client/c1_oddsbar_fx.test.js', "causeLabel({ kind: 'carry' }), '← 잔열'", "causeLabel({ kind: 'carry' }), '← 넘어온 열기'"],
  ['test/client/c1_oddsbar_fx.test.js', "'← 잔열 8 → 5'", "'← 넘어온 열기 8 → 5'"],
  ['test/client/strat.test.js', "'내 덱 방향이에요. 조금 더 자주 나와요'", "'내 주머니 방향이에요. 조금 더 자주 나와요'"],
  ['test/client/cursechip.test.js', "'판에 저주 2장 보유'", "'판 위 저주 코인 2장'"],
  ['test/client/d3_battle.test.js', "'손에남으면:손코인1장소멸'", "'손에남으면:손에서코인1장소멸'"],
  ['test/client/d3_battle.test.js', "'판에저주2장보유'", "'판위저주코인2장'"],
  ['test/shared/v2/fx18.test.js', "'면 피해 5 × 열기 배수 2.2 = 11'", "'면 피해 5 × 배수 2.2 = 11'"],
  ['tools/smoke_k5.py', "'한 판 더'", "'한 번 더'"],
  // 문서(살아 있는 규칙서만 — BALANCE·과거 보고서는 그대로)
  ['docs/VOICE.md', '앞 코인 뒤집기 · 이 코인 뒤집기 · 코인 하나 뒤집기 · 뒷면 전부 뒤집기 · 자신 복제 · 앞 코인 복제', '직전 코인 뒤집기 · 이 코인 뒤집기 · 코인 하나 뒤집기 · 뒷면 전부 뒤집기 · 자신 복제 · 직전 코인 복제'],
  ['docs/CURSE_V2.md', '🔥1 앞 코인 복제', '🔥1 직전 코인 복제', 3],
  ['docs/CURSE_V2.md', '🔥2 앞 코인 뒤집기', '🔥2 직전 코인 뒤집기', 2],
  ['docs/CURSE_V2.md', '🔥1 앞 코인 뒤집기', '🔥1 직전 코인 뒤집기'],
  ['docs/CURSE_V2.md', '손 코인 1장 소멸', '손에서 코인 1장 소멸', 2],
  ['docs/RULES_V2.md', '× 열기 배수**(열기 칸의 ×배수', '× 배수**(열기 칸의 ×배수'],
  ['docs/RULES_V2.md', '그 시점 열기 배수.', '그 시점 배수.'],
];

function walkStrings(node, fn, key = '') {
  if (typeof node === 'string') return fn(node, key);
  if (Array.isArray(node)) { node.forEach((v, i) => { const r = walkStrings(v, fn, key); if (r !== undefined) node[i] = r; }); return undefined; }
  if (node && typeof node === 'object') { for (const [k, v] of Object.entries(node)) { if (SKIP_KEYS.has(k)) continue; const r = walkStrings(v, fn, k); if (r !== undefined) node[k] = r; } }
  return undefined;
}
function applyData() {
  const byFile = new Map();
  for (const r of DATA_RULES) for (const f of r.files) { if (!byFile.has(f)) byFile.set(f, []); byFile.get(f).push(r); }
  for (const [file, rules] of byFile) {
    if (!fs.existsSync(P(file))) { log(`SKIP ${file}: 없음`); continue; }
    const j = rd(file);
    let total = 0;
    for (const r of rules) {
      let n = 0;
      // 멱등: after 가 before 를 포함하면(앞말 덧붙이기) 이미 적용된 문자열은 건너뛴다(밑 빠진 컵 "뽑을 ×7" 사고 방지)
      walkStrings(j, (s) => { if (!s.includes(r.before) || (r.after.includes(r.before) && s.includes(r.after))) return undefined; n += s.split(r.before).length - 1; return s.split(r.before).join(r.after); });
      if (n) { total += n; if (VERBOSE) log(`  ${file}: 「${r.before}」 ×${n}`); }
    }
    log(`${file} 데이터 치환 ${total}건`);
    if (total) wr(file, j);
  }
}
function applyCode() {
  for (const [file, before, after, count = 1] of CODE_RULES) {
    if (!fs.existsSync(P(file))) { log(`SKIP ${file}: 없음`); continue; }
    const src = fs.readFileSync(P(file), 'utf8');
    const n = src.split(before).length - 1;
    if (n === 0) { log(`${src.includes(after) ? '  (이미 적용) ' : 'SKIP(before 불일치 — 병렬 편집 확인) '}${file}: 「${before.slice(0, 40)}」`); continue; }
    if (n !== count) { log(`SKIP ${file}: 「${before.slice(0, 40)}」 ${n}건(기대 ${count})`); continue; }
    log(`${file}: 「${before.slice(0, 40)}」 → 「${after.slice(0, 40)}」 ×${n}`);
    if (!DRY) fs.writeFileSync(P(file), src.split(before).join(after));
  }
}

function main() {
  log(`term_apply ${DRY ? '(dry-run)' : ''}`);
  applyAliases();
  regenFaces();
  applyData();
  applyCode();
  const skipped = report.filter((l) => l.startsWith('SKIP'));
  log(`\n완료 — 건너뜀 ${skipped.length}건`);
  return 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
