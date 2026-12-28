// 키워드 설명 적용 범위 감사(K10): 게임 데이터 텍스트를 화면에 그리는 소스 파일은 모두 키워드 헬퍼를 쓰거나,
// "키워드가 나올 수 없는 텍스트"(숫자·고정 UI 문구)임을 사유와 함께 허용 목록에 올려야 한다. 새 파일이 텍스트를 그리기 시작하면 이 테스트가 분류를 요구한다.
// 화면별 상세 표는 docs/KEYWORD_COVERAGE.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CLIENT = join(ROOT, 'src/client');

/** 게임 데이터 텍스트(코인·유물·소모품·적·이벤트·종족·도즈·업적 문구)를 그리고 키워드 헬퍼(keywords/)를 직접 import 해야 하는 파일. */
const USES_KEYWORDS = [
  'battle/tips.js', 'explain/card.js', 'gfx/coins.js', 'gfx/widgets.js', 'runscreens/cards.js', 'runscreens/picker.js',
  'scenes/codex.js', 'scenes/coindetail.js', 'scenes/daily.js', 'scenes/event.js', 'scenes/help.js', 'scenes/hub.js',
  'scenes/pouchview.js', 'scenes/relicview.js', 'scenes/rest.js', 'scenes/reward.js', 'scenes/runmap.js', 'scenes/shop.js',
  'scenes/speciesselect.js', 'tutorial/spotlight.js',
];

/** 키워드 헬퍼를 직접 import 하지 않지만 게임 텍스트를 widgets 의 tipRegion(문자열 배열 → 키워드 강조·패널)으로 넘기는 파일. 실제로 tipRegion( 을 호출해야 한다. */
const VIA_TIP_REGION = {
  'scenes/result.js': '해금 카드 이름+설명(c.text)을 ui.tipRegion 배열로 → 키워드 패널',
  'runscreens/hud.js': 'HUD 유물·소모품 이름+text 를 ui.tipRegion 배열로 → 키워드 패널',
  'scenes/stats.js': '종족 승률 툴팁(이름·숫자) — 키워드 없음, 툴팁은 같은 경로',
};

/** 키워드가 나올 수 없는 텍스트만 그리는 파일(사유 필수). */
const ALLOW = {
  'battle/draw.js': '숫자·피해 팝업 등 그리기 보조(텍스트 인자는 호출자가 결정)',
  'battle/handtable.js': '코인 위 확률(%)·숫자 — 설명은 battle/tips.js',
  'battle/hud.js': '체력·방어·트립·행운·모조·콜 숫자와 고정 라벨 — 각 영역 호버는 battle/tips.js 가 키워드 패널을 붙인다',
  'battle/enemyfx.js': '적 행동 이름 라벨(연출용 짧은 문구, 잠깐 떴다 사라짐) — 의도 설명은 battle/tips.js',
  'battle/overlay.js': '턴 배너·피해 숫자·적 등장 이름(연출용 짧은 문구)',
  'battle/res_hud.js': '자원 변화 원인 말풍선(수치+짧은 출처 이름, 잠깐 떴다 사라짐) — 자원 영역 호버 설명은 battle/tips.js',
  'battle/stage.js': '적 이름·HP 숫자 — 의도/상태 설명은 battle/tips.js',
  'battle/v2/handtable.js': '손 코인 아래 두 줄 요약(🔥수치)·판돈 숫자 — 코인 설명은 battle/v2/tips.js(drawCoinTip 키워드 패널)',
  'battle/v2/hud.js': '열기 게이지 칸 라벨(터짐%·배수)·터질 확률·합계 한 줄 — 호버 설명은 battle/v2/tips.js',
  'battle/v2/buttons.js': '던지기·정산 버튼 고정 라벨 — 호버 설명은 battle/v2/tips.js',
  'battle/v2/bustbadge.js': '손패 코인 위 위험 배지(모양+숫자 %) — 설명은 코인 툴팁(battle/v2/tips.js)의 터짐 두 줄',
  'battle/v2/oddsbar.js': '던지기 직전 막대: 면 확률·효과 한 구절·열기 숫자(잠깐 보이는 요약) — 코인 전체 설명은 코인 툴팁',
  'battle/v2/stage.js': '적 이름·HP 숫자 — 의도/상태 설명은 battle/v2/tips.js',
  'scenes/battle_v2.js': '씬 글루(안내 한 줄·정산 요약 노트) — 전투 텍스트는 battle/v2/* 와 tips.js',
  'scenes/result_cause.js': '패배 원인·마지막 3턴 요약(전투 로그에서 만든 짧은 사실 문장) — 규칙 설명 없음',
  'story.js': '서사 문구 선택·어절 줄바꿈 계산(순수, 그리지 않음) — 그리는 쪽은 scenes/cutscene.js·result.js·battle/overlay.js',
  'scenes/cutscene.js': '서사 컷(인트로·엔딩) — 규칙 설명이 없는 서술·대사 문구뿐',
  'gfx/fxplayer.js': '효과 숫자 팝업',
  'gfx/cursechip.js': '저주 타이밍 칩 라벨만 그림(첫 토스 뒤·정산 끝 등) — 한 줄 설명은 코인 툴팁(gfx/coins.js)이 키워드 패널과 함께 그린다',
  'gfx/stratchip.js': '전략 태그 칩의 두 글자 이름만 그림(열기·연속…) — 설명 문장은 코인 툴팁(gfx/coins.js)과 종족 선택 직업군 줄이 그린다',
  'gfx/relicrarity.js': '등급 칩("일반·고급·희귀·저주")만 그림 — 설명 문장 없음',
  'gfx/relicfx.js': '"사용형" 칩·"0/n" 배지만 그림 — 설명 문장 없음(툴팁 줄은 호출자가 그린다)',
  'gfx/relictray.js': '"+N"·"유물 n개" 라벨만 그림 — 유물 설명은 호출자의 drawTip 콜백이 drawLinesTip(키워드 패널 포함)으로 그린다',
  'gfx/sprites.js': '숫자 스프라이트 폰트 그리기(drawNumber)',
  'keywords/draw.js': '키워드 헬퍼 자신',
  'keywords/glossary_tab.js': '키워드 사전 탭 자신',
  'keywords/layout.js': '키워드 레이아웃 자신(순수 계산)',
  'meta/unlockcards.js': '카드 이름·라벨만 그림; 설명(text)은 scenes/result.js 의 tipRegion 이 처리',
  'runscreens/progress.js': '지도 층 사다리 — 현재 층 숫자 배지 하나만 그림(FX25)',
  'runscreens/reward_layout.js':'순수 레이아웃 계산(줄바꿈 높이) — 그리기는 picker.js',
  'scenes/account.js': '닉네임·기록 숫자·저장 상태 고정 문구',
  'scenes/battle.js': '씬 글루(튜토리얼 안내·디버그 오버레이) — 전투 텍스트는 battle/* 와 tips.js',
  'scenes/boot.js': '로딩 문구',
  'scenes/common.js': '계정 태그(닉네임)·머리글 제목',
  'scenes/credits.js': '크레딧(고정 문구)',
  'scenes/settings.js': '설정 라벨·%·고정 설명 문구',
  'scenes/stub.js': '자리표시 화면',
  'scenes/title.js': '타이틀 고정 문구',
  'text.js': '텍스트 그리기 프리미티브 자신',
  'tutorial/diagrams.js': '튜토리얼 도식 라벨(숫자·고정 짧은 단어); 설명 본문은 tutorial/spotlight.js 와 explain/card.js',
};

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
});
const rel = (p) => relative(CLIENT, p).split('\\').join('/');
const src = (r) => readFileSync(join(CLIENT, r), 'utf8');
const DRAWS_TEXT = /\b(drawText|wrapText|drawTextScaled)\(/;
const IMPORTS_KEYWORDS = /from '(\.\.?\/)+keywords\//;

test('키워드 감사: 텍스트를 그리는 모든 클라이언트 파일이 분류돼 있다(새 파일이 생기면 분류 필요)', () => {
  const known = new Set([...USES_KEYWORDS, ...Object.keys(VIA_TIP_REGION), ...Object.keys(ALLOW)]);
  const unclassified = walk(CLIENT).map(rel).filter((r) => DRAWS_TEXT.test(src(r)) && !known.has(r));
  assert.deepEqual(unclassified, [], `키워드 헬퍼를 쓰거나 test/client/keyword_coverage.test.js 의 ALLOW(사유 포함)에 올려라: ${unclassified.join(', ')}`);
});

test('키워드 감사: 분류 목록의 파일이 모두 존재한다', () => {
  for (const r of [...USES_KEYWORDS, ...Object.keys(VIA_TIP_REGION), ...Object.keys(ALLOW)]) assert.doesNotThrow(() => statSync(join(CLIENT, r)), `없는 파일 ${r}`);
});

test('키워드 감사: USES_KEYWORDS 파일은 keywords/ 헬퍼를 import 하고 실제로 쓴다', () => {
  for (const r of USES_KEYWORDS) {
    const s = src(r);
    assert.ok(IMPORTS_KEYWORDS.test(s), `${r}: keywords/ 임포트 없음`);
    assert.ok(/\b(drawKeyword\w*|layoutKeywordText|keywordsFor|keywordPanelTip|keywordLines|createGlossaryTab|drawLinesTip|drawCoinTip|\w*[kK]eyword\w*)\b/.test(s.replace(/^import .*$/gm, '')), `${r}: 임포트만 하고 쓰지 않음`);
  }
});

test('키워드 감사: VIA_TIP_REGION 파일은 tipRegion( 을 실제로 호출하고, 허용 목록과 겹치지 않는다', () => {
  for (const r of Object.keys(VIA_TIP_REGION)) {
    assert.ok(/tipRegion\(/.test(src(r)) || r === 'runscreens/hud.js' && /tipRegion\(/.test(src(r)), `${r}: tipRegion 호출 없음`);
  }
  const all = [...USES_KEYWORDS, ...Object.keys(VIA_TIP_REGION), ...Object.keys(ALLOW)];
  assert.equal(new Set(all).size, all.length, '같은 파일이 두 목록에 있다');
});

test('키워드 감사: 허용 목록의 모든 항목에 사유가 있다', () => {
  for (const [r, why] of [...Object.entries(ALLOW), ...Object.entries(VIA_TIP_REGION)]) assert.ok(typeof why === 'string' && why.length >= 4, `${r}: 사유 없음`);
});

test('키워드 감사: 허용 목록 파일은 키워드 헬퍼를 몰래 쓰지 않는다(쓰면 USES_KEYWORDS 로 옮겨라)', () => {
  for (const r of Object.keys(ALLOW)) {
    if (r.startsWith('keywords/') || r === 'text.js') continue;
    assert.ok(!IMPORTS_KEYWORDS.test(src(r)), `${r}: 이미 keywords/ 를 쓴다 — USES_KEYWORDS 로 옮겨라`);
  }
});
