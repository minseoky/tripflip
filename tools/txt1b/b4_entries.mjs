// TXT1b4(코드 속 하드코딩 문구) 판정 소스. 빌드: node tools/txt1b/b4_build.mjs → data/text_diet_new_TXT1b4_code_strings.json
// 키 = <파일>#L<줄> <식별자>(줄 번호는 2026-12-28 작업 트리 기준 — FX25·FX26 가 같은 트리를 고치고 있어 적용 때는 식별자(원문)로 다시 찾는다).
// kind 는 린트(tools/slop_lint.mjs --strings) 검사용 종류. rule = 린트가 before 에서 잡은 규칙. manual = 수동 규칙(S01~S07·S14) 판정.
// 원칙: TXT1a(data/text_diet.json) 판정은 그대로 두고(b4_build 가 병합) 여기엔 (1) TXT1a 판정을 바꿔야 하는 덮어쓰기, (2) 신규·미판정 문구만 둔다.

const sys = (kind, key, action, before, after, pattern, reason, extra = {}) => ({ key, kind, action, before, after, pattern, reason, ...extra });
const B = (...a) => sys('ui:battle', ...a);
const S = (...a) => sys('ui:scene', ...a);
const X = (...a) => sys('ui:explain', ...a);
const T = (...a) => sys('ui:tutorial', ...a);
const F = (...a) => sys('flavor:screen', ...a);

/** TXT1a 항목 덮어쓰기(키는 text_diet.json 과 같다). 바뀐 이유를 `override` 에 적는다. */
export const OVERRIDES = [
  // S12: 린트(TXT2a §S12)가 '-세요' 를 합쇼체로 분류 → 시스템 문구에서 error. TXT1a §3 은 '-하세요' 를 해요체 명령형으로 허용했으나 게이트는 린트다(SLOP_RULES §5-2).
  S('src/client/scenes/shop.js#L275 browse hint', 'rewrite', '진열대의 물건을 눌러 보세요. 한 번 더 누르면 사요.', '물건을 한 번 누르면 설명, 두 번 누르면 사요.', ['voice-mix'], 'S12: 「-보세요」가 합쇼체로 분류됨. 첫 안내 1줄은 유지(정보 동일)', { rule: ['S12'], override: 'TXT1a keep → rewrite(린트 S12)' }),
  S('src/client/scenes/runmap.js#L228 pick path', 'rewrite', '다음 길을 고르세요', '다음 길을 골라요', ['voice-mix'], 'S12: 「-세요」 → 해요체 「-아/어요」 명령형(SLOP_RULES S12 고친 예)', { rule: ['S12'], override: 'TXT1a keep → rewrite(린트 S12)', also: { before: '출발점을 고르세요', after: '출발점을 골라요' } }),
  B('src/client/battle/v2/director.js#L273 안전!', 'keep', '안전', '안전', ['praise'], 'FX25 가 작업 트리에서 이미 적용: 문구 「안전」(느낌표 없음), 조건은 emphasis.js safeBanner — pBust < 15 문구 없음(소리만, <5 는 소리도 없음) · 15~24 scale 1 · ≥25 scale 2 · tier 4(≥60) scale 3. TXT1a §6 제안과 같음', { rule: ['S13'], override: 'TXT1a rewrite → 적용 완료(FX25, emphasis.js 가 정본)', status: 'done-in-tree' }),
  B('src/client/battle/v2/fx.js#L56 대박!', 'keep', '대박!', '대박!', ['praise'], 'FX25 가 조건을 적용: isBigCashout = 배수 ≥ 220(열기 7↑) 또는 정예·보스 처치 또는 2마리↑ 처치 또는 잭팟 면. 일반 1마리 처치는 「정산」. 문구는 진짜 성과 배너라 유지 — 린트 S27(어휘)·S13(context 없음)은 baseline 사유 「S13 조건 충족 배너(emphasis.isBigCashout)」로 허용', { rule: ['S13', 'S27'], override: 'TXT1a rewrite(조건) → 적용 완료(FX25)', status: 'done-in-tree', baseline: 'S13 조건 충족 배너 — emphasis.js isBigCashout 이 정본' }),
  B('src/client/battle/v2/director.js#L143 연속 ×n', 'keep', '연속 ×${t.streakAt}', '연속 ×${t.streakAt}', ['praise'], 'FX25 적용: streakShowsText(n) = n ≥ 3 부터 문구, ×2 는 불꽃·효과음만(emphasis.streakText 3)', { override: 'TXT1a rewrite(조건) → 적용 완료(FX25)', status: 'done-in-tree' }),
  S('src/client/runscreens/pending.js#L7 coin.sub', 'rewrite', '건너뛰어도 괜찮아요', '건너뛰면 별빛 조각 +${SKIP_GOLD + skipGoldBonus}', ['justify'], 'TXT1a 의 「+5」 고정값을 수식으로(skipGoldBonus 유물이 있으면 5 가 아니다). pending 흐름의 건너뛰기 버튼(L77)은 숫자가 없어 부제가 숫자를 맡는다', { rule: ['S11', 'S27'], override: 'TXT1a after 「+5」 → 템플릿' }),
  // S24: TXT1a 의 after 가 시스템 40자를 넘는다(v1 허브 투어 — v2 는 HUB_TOUR_V2 두 줄을 쓴다).
  T('src/client/tutorial/hub_tour.js#L23 body', 'trim', '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어 보스를 넘어요. 새로운 일이 처음 생길 때마다 「방금 일어난 일」 카드로 알려 드려요.', '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어요.', ['overhelp', 'long'], 'TXT1a trim 유지 + S24: 둘째 문장 42자 → 33자(「보스를 넘어요」는 맵 설명이 이미 말함). v1 투어 전용(v2 는 HUB_TOUR_V2)', { rule: ['S24'], override: 'TXT1a after 둘째 문장 42자 → 33자', scope: 'v1-only' }),
  T('src/client/tutorial/hub_tour.js#L29 again', 'trim', '튜토리얼은 「튜토리얼」 버튼에서 언제든 다시 할 수 있고, 규칙 요약은 「도움말」 카드로 볼 수 있어요. 상황 해설 카드는 설정에서 끌 수 있어요.', '튜토리얼은 「튜토리얼」에서, 규칙은 「도움말」에서 다시 볼 수 있어요.', ['overhelp', 'long'], 'TXT1a trim 유지 + S24: 41자 → 35자. v1 투어 전용', { rule: ['S24'], override: 'TXT1a after 41자 → 35자', scope: 'v1-only' }),
];

/** 신규·미판정 문구. */
export const ENTRIES = [
  // ───────── 전투 v2: 배너·토스트 ─────────
  B('src/client/battle/v2/buttons.js#L20 throw sub', 'rewrite', '코인을 고르세요', '코인을 골라요', ['voice-mix'], 'S12 합쇼체 분류. test/client/c1_ui.test.js:129 가 원문을 고정 → 같이 갱신', { rule: ['S12'], tests: ['test/client/c1_ui.test.js:129'] }),
  B('src/client/battle/v2/director.js#L75 held curse', 'rewrite', '손에 남은 저주!', '손에 남은 저주', ['praise'], 'S28: 느낌표는 한 단어 배너(터짐!·잭팟!·저주!)만. 두 어절 설명 라벨은 마침표 없이', { rule: ['S28'] }),
  B('src/client/battle/v2/director.js#L221 전투 시작! (재확인)', 'rewrite', '전투 시작!', '전투 시작', ['praise'], 'TXT1a 와 같음 — 작업 트리(FX25)에도 아직 느낌표가 남아 있어 재기재. 보스전은 §7 입장 연출(entryTier 4)로 대체', { rule: ['S28'], txt1aKey: 'src/client/battle/v2/director.js#L221 전투 시작!' }),
  B('src/client/battle/v2/session.js#L292 pending toast', 'rewrite', '먼저 선택을 끝내 주세요', '먼저 선택을 끝내요', ['voice-mix'], 'S12 「-주세요」. cant_toss.js L17 과 같은 문구 — 둘 다', { rule: ['S12'] }),
  B('src/client/battle/cant_toss.js#L17 pendingChoice', 'rewrite', '먼저 선택을 끝내 주세요', '먼저 선택을 끝내요', ['voice-mix'], 'v1 태그 파일이지만 v2 session.js 가 import 해 v2 토스트로 나온다. test/client/s1_display.test.js 의 「해결 동사 포함」 검사 통과(끝내요)', { rule: ['S12'], tests: ['test/client/s1_display.test.js:39-46'] }),

  // ───────── 전투 v2: 상태 설명(S23 숫자) ─────────
  B('src/client/battle/v2/model.js#L18 melt.desc', 'rewrite', '턴이 시작될 때 체력을 잃어요.', '턴 시작에 수치만큼 체력을 잃고 1 줄어요.', ['rule-vague'], 'S23: 얼마나·언제 줄어드는지 없음. 엔진(battle.js melt: hurt(melt) → addStatus −1)과 같게', { rule: ['S23'] }),
  B('src/client/battle/v2/model.js#L19 spikes.desc', 'rewrite', '공격을 맞을 때마다 상대에게 피해를 돌려줘요.', '맞을 때마다 상대에게 수치만큼 피해를 돌려줘요.', ['rule-vague'], 'S23: 수치 명시(VOICE §10 「수치만큼」)', { rule: ['S23'] }),
  B('src/client/battle/v2/model.js#L20 blessed.desc', 'rewrite', '앞면이 나올 확률이 올라요.', '겹마다 앞면 확률 +10%.', ['rule-vague'], 'S23: 겹당 수치(constants BLESS_PCT 10 · RULES_V2 §상태 pH +10%p/겹). VOICE §10 상태 8종 형식', { rule: ['S23'] }),
  B('src/client/battle/v2/model.js#L21 jinx.desc', 'rewrite', '앞면이 나올 확률이 내려가요.', '겹마다 앞면 확률 −10%.', ['rule-vague'], 'S23: 겹당 수치(−10%p/겹)', { rule: ['S23'] }),
  B('src/client/battle/v2/model.js#L22 ember.desc', 'rewrite', '다음 턴 열기가 더 높게 시작해요.', '다음 턴 열기가 수치만큼 높게 시작해요.', ['rule-vague'], 'S23: 「더 높게」→ 수치만큼(keywords.json 불씨 설명과 같은 말)', { rule: ['S23'] }),
  B('src/client/battle/v2/model.js#L81 intent defend line', 'rewrite', '방어: 방어도 ${p.n}를 얻어요', '방어: 방어 ${p.n}', ['stale-term'], '용어 「방어도」→ 키워드 「방어」(VOICE §10). 숫자 뒤 조사 「를」이 받침과 어긋난다(8를) — 명사 종결로', { rule: [] }),
  B('src/client/battle/v2/model.js#L82 intent heal line', 'rewrite', '회복: 체력 ${p.n}을 되찾아요', '회복: 체력 +${p.n}', ['overhelp'], '조사 오류(6을) 회피 + 칩 숫자와 같은 표기', { rule: [] }),
  B('src/client/battle/v2/model.js#L83 intent summon line', 'rewrite', '소환: 부하 ${p.n}명이 나와요', '소환: 부하 ${p.n}', ['overhelp'], '의도 칩 풀이는 한 단어+숫자(VOICE §10 적 의도)', { rule: [] }),
  B('src/client/battle/v2/model.js#L84 intent curse line', 'rewrite', '저주: 주머니에 저주 코인 ${p.n}장이 섞여요', '저주: 주머니에 저주 코인 ${p.n}장', ['overhelp'], '같은 형식(명사 종결)', { rule: [] }),
  B('src/client/battle/v2/model.js#L155 over line', 'rewrite', '초과: 앞 코인들로 이미 적을 쓰러뜨려서 이 코인의 피해는 필요 없어요 (원래 ${pv.wouldDamage}).', '초과: 앞 코인들이 이미 적을 쓰러뜨렸어요. 이 코인의 피해 ${pv.wouldDamage}는 쓰이지 않아요.', ['long'], 'S24 시스템 40자 초과 → 두 문장(각 ≤ 40자)', { rule: ['S24'] }),
  B('src/client/battle/v2/model.js#L163 no numbers', 'rewrite', '정산해도 숫자는 없어요', '정산 때 피해·방어·회복은 없어요', ['rule-vague'], '「숫자」가 무엇인지 모호 — 뽑기·뒤집기 코인은 정산 수치가 없다는 뜻을 그대로', { rule: [] }),

  // ───────── 전투 v2: 툴팁·기록 ─────────
  B('src/client/battle/v2/tips.js#L21 gauge how', 'rewrite', '던질 때마다 면에 적힌 만큼 열기가 먼저 오르고, 오른 열기로 터짐을 판정해요. 이번 토스의 정확한 확률은 코인을 고르면 손 위 막대에 나와요.', '면에 적힌 만큼 열기가 먼저 오르고, 그 열기로 터짐을 판정해요. 이번 토스의 정확한 확률은 코인을 고르면 손 위 막대에 나와요.', ['long'], 'S24: 첫 문장 42자 → 35자. 둘째 문장(34자) 유지', { rule: ['S24'] }),
  B('src/client/battle/v2/tips.js#L27 replace arg', 'keep', '배드 트립', '배드 트립', ['stale-term'], '화면 문구가 아니라 `.replace(\'배드 트립\', \'터짐\')` 의 검색어(v1 bust_text 줄을 v2 용어로 바꾸는 코드). 린트 오탐 — 규칙 보완 제안 §린트', { rule: ['S25'], falsePositive: true }),
  B('src/client/battle/v2/turnlog.js#L8 dealt sentence', 'keep', '내가 ${amount} 때림, 적 방어가 ${blocked} 막음 → 적 체력 ${hpLoss > 0 ? `−${hpLoss}` : \'그대로\'}', '내가 ${amount} 때림, 적 방어가 ${blocked} 막음 → 적 체력 ${hpLoss > 0 ? `−${hpLoss}` : \'그대로\'}', ['long'], 'S24 는 템플릿 코드 길이(`${…}` 포함)를 쟀다. 실제 표시 ≤ 32자("내가 12 때림, 적 방어가 6 막음 → 적 체력 −6"). 오탐 — 린트가 `${…}` 를 2자 자리표시로 바꿔 재야 한다', { rule: ['S24'], falsePositive: true }),
  B('src/client/battle/v2/turnlog.js#L71 defeat tip bust', 'rewrite', '팁: 터질 확률이 커지면 정산하세요. 터지면 판의 코인이 모두 사라져요.', '팁: 터질 확률이 커지면 정산해요. 터지면 판의 코인이 모두 사라져요.', ['voice-mix'], 'S12 「-하세요」', { rule: ['S12'] }),
  B('src/client/battle/v2/turnlog.js#L72 defeat tip block', 'rewrite', '팁: 적 머리 위 숫자를 보고, 그만큼 방어 코인을 먼저 던져 보세요.', '팁: 적 머리 위 숫자만큼 방어 코인을 먼저 던져요.', ['voice-mix'], 'S12 「-보세요」 + 압축', { rule: ['S12'] }),
  B('src/client/battle/v2/turnlog.js#L73 defeat tip mix', 'rewrite', '팁: 적 머리 위 숫자를 보고 방어와 공격 비중을 정하세요.', '팁: 적 머리 위 숫자를 보고 방어와 공격 비중을 정해요.', ['voice-mix'], 'S12 「-하세요」', { rule: ['S12'] }),

  // ───────── 전투 씬 ─────────
  B('src/client/scenes/battle_v2.js#L140 pause body', 'rewrite', '전투는 자동 저장돼요. 키보드: 1~9 코인 선택 · Enter 던지기 · Space 정산 · A/S/D 소모품 · P 주머니 · V 연출 속도', '전투는 자동 저장돼요. 키보드 1~9 코인 선택 · Enter 던지기 · Space 정산. A/S/D 소모품 · P 주머니 · V 연출 속도.', ['long'], 'S24: 키 목록 69자를 마침표로 두 문장(36·27자)으로 끊는다(줄바꿈은 modal 이 자동)', { rule: ['S24'] }),
  B('src/client/scenes/battle_v2.js#L188 pick target', 'rewrite', '대상을 고르세요 (Esc 취소)', '대상을 골라요 (Esc 취소)', ['voice-mix'], 'S12', { rule: ['S12'] }),
  B('src/client/scenes/battle_v2.js#L403 pending flip', 'rewrite', '뒤집을 판의 코인을 고르세요', '뒤집을 판 코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  B('src/client/scenes/battle_v2.js#L403 pending vanish', 'rewrite', '소멸시킬 코인을 고르세요', '소멸시킬 코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  B('src/client/scenes/battle_v2.js#L403 pending default', 'rewrite', '코인을 고르세요', '코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  B('src/client/scenes/battle_v2.js#L414 item target', 'rewrite', '소모품을 쓸 적을 고르세요  (Esc 취소)', '소모품을 쓸 적을 골라요 (Esc 취소)', ['voice-mix'], 'S12(린트는 겹공백 탓에 못 잡음)', { rule: [] }),
  B('src/client/scenes/battle_v2.js#L436 first hint', 'rewrite', '코인을 골라 위로 끌어 던지세요', '코인을 골라 위로 끌어 던져요', ['voice-mix'], 'S12. TXT1a §5 keep(첫 안내)은 유지하되 어미만', { rule: ['S12'] }),
  B('src/client/scenes/battle_v2.js#L593 drag armed', 'rewrite', '놓으면 던져요!', '놓으면 던져요', ['praise'], 'S28 설명문 느낌표', { rule: ['S28'] }),

  // ───────── 해설 카드·용어 사전 ─────────
  X('src/client/explain/card.js#L153 ok button', 'rewrite', '알겠어', '확인', ['voice-mix'], 'TXT1a 가 v2 카드 본문을 해요체로 바꾸므로 반말 버튼이 남으면 S12 혼재. 「확인」(명사)으로', { rule: [] }),
  X('src/client/explain/concepts.js#L91-95 RUN cards (FX26 상태)', 'delete', 'RUN 카드 5장(지도·보상·상점·휴식·이벤트)', null, ['tutorial', 'overhelp'], 'TXT1a 판정(삭제) 그대로. FX26 이 작업 트리에서 AUTO_COACH_KEYS=[\'event\'] 로 지도·보상·상점·휴식 자동 카드를 이미 껐다. 남은 이벤트 카드도 삭제 — 회색 선택지는 event.js L79 툴팁 「지금은 고를 수 없어요」가 담당. 용어 사전(수동 열람)에 남길 거면 본문을 해요체로(S10 템플릿 제거는 TXT1a concepts.js#L115)', { rule: ['S10', 'S12', 'S26', 'S11', 'S27'], txt1aKey: 'src/client/explain/concepts.js#L91 RUN.map' }),
  S('src/client/keywords/glossary_tab.js#L63 header met', 'trim', '키워드 ${rows().length}개 중 만난 것 ${metN}개(밝은 것) — 눌러서 자세히', '키워드 ${rows().length}개 · 만난 것 ${metN}개', ['overhelp'], 'S26: 「(밝은 것)」「눌러서 자세히」는 화면이 보여 주는 것', { rule: [] }),
  S('src/client/keywords/glossary_tab.js#L63 header all', 'trim', '키워드 ${rows().length}개 — 눌러서 자세히, 끌어서 스크롤', '키워드 ${rows().length}개', ['overhelp'], 'S26', { rule: [] }),
  S('src/client/keywords/glossary_tab.js#L116 unseen detail', 'trim', '아직 만나지 못했어요. 게임 중에 만나면 설명이 밝아져요.', '아직 만나지 못했어요.', ['overhelp'], 'S26: 둘째 문장은 UI 상태 설명', { rule: [] }),
  S('src/client/scenes/help.js#L63 glossary footer', 'trim', '전체 ${gloss.length}개 중 만난 개념 ${seenN}개(밝은 것) · ${gpage + 1}/${glossPages(gloss.length)}쪽', '만난 개념 ${seenN}/${gloss.length} · ${gpage + 1}/${glossPages(gloss.length)}쪽', ['overhelp'], 'S26 「(밝은 것)」 삭제', { rule: [] }),

  // ───────── 런 화면: pending 제목(합쇼체 분류 9건) ─────────
  S('src/client/runscreens/pending.js#L7 coin.title', 'rewrite', '코인을 하나 고르세요', '코인을 하나 골라요', ['voice-mix'], 'S12(SLOP_RULES S12 고친 예 그대로). VOICE §10 「보상 코인을 하나 고르세요」 표도 같이 고친다(TXT1c)', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L8 relic.title', 'rewrite', '유물을 하나 고르세요', '유물을 하나 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L9 item.sub', 'rewrite', '바꿀 소모품을 고르세요 — 건너뛰면 새 소모품을 버려요', '바꿀 소모품을 골라요. 건너뛰면 새 소모품을 버려요', ['voice-mix'], 'S12(린트는 「—」 뒤 문장만 봐 못 잡음)', { rule: [] }),
  S('src/client/runscreens/pending.js#L10 loseRelic.title', 'rewrite', '잃을 유물을 고르세요', '잃을 유물을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L19 upgradeFace.title', 'rewrite', '강화할 코인 면을 고르세요', '강화할 코인 면을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L22 removeCoin.title n', 'rewrite', '제거할 코인을 고르세요 (${pending.remaining}장 남음)', '제거할 코인을 골라요 (${pending.remaining}장 남음)', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L22 removeCoin.title', 'rewrite', '제거할 코인을 고르세요', '제거할 코인을 골라요', ['voice-mix'], 'S12. shop.js L120 도 같은 문구', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L24 merge.title', 'rewrite', '합성할 같은 코인 두 장을 고르세요', '합성할 같은 코인 두 장을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L26 transform.title', 'rewrite', '다른 코인으로 바꿀 코인을 고르세요', '다른 코인으로 바꿀 코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L28 swapFaces.title', 'rewrite', '앞면·뒷면을 맞바꿀 코인을 고르세요', '앞면·뒷면을 맞바꿀 코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/runscreens/pending.js#L73 fallback title', 'rewrite', '선택하세요', '하나를 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/reward.js#L70 coin picker title', 'rewrite', '코인을 하나 고르세요', '코인을 하나 골라요', ['voice-mix'], 'S12 — pending.js L7 과 같은 문구', { rule: ['S12'] }),
  S('src/client/scenes/rest.js#L85 upgrade pick title', 'rewrite', '강화할 코인과 면을 고르세요', '강화할 코인과 면을 골라요', ['voice-mix'], 'S12. shop.js L124 도 같은 문구', { rule: ['S12'] }),
  S('src/client/scenes/shop.js#L120 remove pick title', 'rewrite', '제거할 코인을 고르세요', '제거할 코인을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/shop.js#L124 upgrade pick title', 'rewrite', '강화할 코인과 면을 고르세요', '강화할 코인과 면을 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/pouchview.js#L216 pick hint', 'rewrite', '대상을 눌러 고르세요', '대상을 눌러 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/pouchview.js#L257 merge second', 'rewrite', '같은 코인을 하나 더 고르세요', '같은 코인을 하나 더 골라요', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/coindetail.js#L87 drag hint', 'rewrite', '드래그해서 돌려 보세요', '끌어서 돌려요', ['voice-mix'], 'S12 + 「드래그」→「끌어」(튜토리얼·전투 안내와 같은 말)', { rule: ['S12'] }),
  S('src/client/scenes/codex.js#L167 enemies unseen', 'rewrite', '싸워서 만나 보세요.', '전투에서 만나면 열려요.', ['voice-mix'], 'S12 「-보세요」', { rule: ['S12'] }),
  S('src/client/scenes/codex.js#L167 species unseen', 'rewrite', '종족을 열어 보세요.', '종족을 해금하면 열려요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/daily.js#L104 in progress', 'rewrite', '오늘 도전이 진행 중이에요. 이어하기로 계속하세요.', '오늘 도전이 진행 중이에요. 이어하기로 계속해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),

  // ───────── 런 화면: 상점 서비스(코드 기준 2종) ─────────
  S('src/client/scenes/shop.js#L23 remove text[1]', 'rewrite', '제거할수록 다음엔 더 비싸져요. (이번 상점에서는 한 번만)', '제거할 때마다 ${REMOVE_STEP} 비싸져요. 이번 상점에서는 1번.', ['rule-vague'], 'S23: 얼마나 비싸지는지(constants REMOVE_STEP 20) 숫자로. 괄호 보충 대신 문장', { rule: [] }),
  S('src/client/scenes/shop.js#L23 remove text[2]', 'rewrite', '저주 코인은 늘 싼값에, 저주 유물은 따로 해제할 수 있어요.', '저주 코인은 ${removeCurseCost}에, 저주 유물 해제는 ${removeCurseRelicCost}.', ['rule-vague'], 'S23: 「싼값」→ 실제 가격(shop.removeCurseCost·removeCurseRelicCost). 정본은 코드의 실제 기능 — 서비스는 제거·강화 2종(SERVICES), 합성·리포지는 S1 에서 UI 숨김', { rule: [] }),
  S('src/client/scenes/shop.js#L24 upgrade text[1]', 'rewrite', '양면을 강화하려면 두 번 받으세요.', '양면은 두 번 받아야 해요.', ['voice-mix'], 'S12 「-받으세요」', { rule: ['S12'] }),

  // ───────── 런 화면: 툴팁·칩 ─────────
  S('src/client/runscreens/hud.js#L68 gold tip', 'rewrite', '상점에서 코인·유물·서비스를 사요. 코인을 건너뛰면 조금 받아요.', '상점에서 써요. 보상 코인을 건너뛰면 +${SKIP_GOLD + skipGoldBonus}.', ['rule-vague'], 'S23 「조금」→ 숫자(수식). 상점 품목 나열은 상점 노드 툴팁이 이미 말함', { rule: [] }),
  S('src/client/runscreens/hud.js#L69 floor tip', 'trim', '지금 있는 막과 층이에요. 맨 위 층의 보스를 쓰러뜨리면 다음 막으로 가요.', '맨 위 층의 보스를 쓰러뜨리면 다음 막으로 가요.', ['overhelp'], 'S26: 첫 문장은 제목(「2막 3/8층」)이 이미 말함', { rule: [] }),
  B('src/client/battle/tips.js#L177 floor tip body', 'delete', '지금 있는 막과 층, 그리고 이번 전투의 턴이에요.', null, ['overhelp'], 'v1 파일이지만 v2 tips 가 default 로 넘겨 쓴다. S26: 제목 「2막 · 3턴」이 전부', { rule: [] }),
  S('src/client/runscreens/model.js#L177 merge odds', 'rewrite', '앞 ${o.H}% · 뒤 ${o.T}% · 가장자리 ${o.E}%', '앞 ${o.H}% · 뒤 ${o.T}% · 잭팟 ${o.E}%', ['stale-term'], 'S25: 이벤트 pending(merge) 으로 v2 에서도 닿는 합성 미리보기. 폐기어 가장자리 → 잭팟', { rule: ['S25'] }),
  S('src/client/runscreens/model.js#L254 modifier fallback', 'rewrite', '능력이 바뀌었어요', 'MOD_TEXT 에 v2 키 추가: headsBonus → `앞면 확률 ${signed(n)}%` · multBonus → `정산 배수 ${signed(n / 100)}` · safeHeat → `터질 확률이 열기 ${|n|}칸 ${n > 0 ? \'낮아져요\' : \'높아져요\'}`', ['rule-vague'], 'S23: v2 이벤트(events.json headsBonus 3·multBonus 1·safeHeat 1)의 modifierAdded 가 전부 이 모호한 폴백으로 떨어진다. MOD_TEXT 의 기존 키(행운·예지·트립 안전선)는 v1 전용이라 그대로', { rule: [], afterIsSpec: true }),
  S('src/client/scenes/pouchview.js#L258 remove note', 'keep', '${josaQ(e.view.name, \'을/를\')} 주머니에서 영구히 제거해요.${e.view.rarity === \'curse\' && spec.curseCost ? `\\n저주 코인은 ${spec.curseCost}에 없앨 수 있어요.` : \'\'}', '${josaQ(e.view.name, \'을/를\')} 주머니에서 영구히 제거해요.${e.view.rarity === \'curse\' && spec.curseCost ? `\\n저주 코인은 ${spec.curseCost}에 없앨 수 있어요.` : \'\'}', ['long'], 'S24 는 템플릿 코드 길이. 실제 표시는 두 줄 각 ≤ 24자("「납 민달팽이」를 주머니에서 영구히 제거해요." / "저주 코인은 20에 없앨 수 있어요.") — 오탐', { rule: ['S24'], falsePositive: true }),
  S('src/client/runscreens/model.js#L339 RELIC_BUNDLE_LINE', 'rewrite', '영구 페널티 유물이 붙어요', '저주 유물이 같이 붙어요', ['stale-term'], '「페널티」는 개발 용어(VOICE §2). 화면 용어는 「저주 유물」', { rule: [] }),
  S('src/client/strat.js#L25 HELP_LINE', 'trim', '주머니에 많은 전략의 코인이 조금 더 자주 나와요. 다른 전략도 항상 나와요.', '주머니에 많은 전략의 코인이 조금 더 자주 나와요.', ['overhelp'], '둘째 문장은 안심시키기(과잉 친절). D4 도움말 한 줄은 첫 문장으로 충분', { rule: [] }),
  S('src/client/scenes/coindetail.js#L116 odds basis', 'rewrite', '지금 행운 반영', '지금 전투 기준', ['stale-term'], 'S25: v2 에는 행운이 없다(축복·징크스 반영이라는 뜻). 짝 「기본 행운 반영」→「기본 확률」', { rule: ['S25'], also: { before: '기본 행운 반영', after: '기본 확률' } }),
  S('src/client/scenes/runmap.js#L216 boss hp', 'rewrite', 'HP ${bossHp}', '체력 ${bossHp}', ['stale-term'], 'S25 개발 용어 HP(VOICE §2) → 체력. 폭 검사(measureText)도 같이 「체력」으로', { rule: ['S25'] }),

  // ───────── 설정·계정·로그인·크레딧 ─────────
  S('src/client/scenes/settings.js#L65 reduceFx tip', 'rewrite', '켜면 이렇게 줄어요\n· 흔들림·글리치·색수차 없음\n· 피격 번쩍임 → 테두리 링\n· 배경 색 순환·별 깜빡임 정지\n연출 속도와는 별개예요', '켜면 이렇게 줄어요.\n· 흔들림·화면 깨짐·색수차 없음.\n· 피격 번쩍임은 테두리 링으로.\n· 배경 색 순환·별 깜빡임 정지.\n연출 속도와는 별개예요.', ['stale-term', 'long'], 'S25 「글리치」(v1 상태 이름과 겹침) → 「화면 깨짐」. S24: 줄마다 마침표를 찍어 문장으로 끊는다(린트가 \\n 을 문장 경계로 안 봄)', { rule: ['S24', 'S25'] }),
  S('src/client/scenes/settings.js#L115 reduceFx caption', 'rewrite', '번쩍임·글리치·흔들림·색 순환을 줄여요', '번쩍임·화면 깨짐·흔들림·색 순환을 줄여요', ['stale-term'], 'S25 글리치', { rule: ['S25'] }),
  S('src/client/scenes/account.js#L42 recovery note', 'rewrite', '복구 코드는 가입할 때 한 번만 보여 줘요. 서버에도 해시만 있어서 다시 볼 수는 없어요. 새 코드가 필요하면 로그아웃한 뒤 로그인 화면의 「비밀번호를 잊었어요」에서 기존 복구 코드로 비밀번호를 다시 정하세요. 그때 새 복구 코드가 발급돼요.', '복구 코드는 가입할 때 한 번만 보여 줘요. 서버에는 해시만 있어 다시 볼 수 없어요. 새 코드가 필요하면 로그아웃해요. 「비밀번호를 잊었어요」에서 기존 코드로 비밀번호를 다시 정해요. 그때 새 복구 코드가 나와요.', ['long', 'voice-mix'], 'S24(71자 문장)·S12(「-정하세요」) → 다섯 문장, 각 ≤ 37자', { rule: ['S12', 'S24'] }),
  S('src/client/scenes/credits.js#L13 ai images', 'rewrite', 'AI 생성 이미지는 RD Flow 64(개인용 무료 가중치)의 산출물이에요.', 'AI 이미지는 RD Flow 64(개인용 무료 가중치)로 만들었어요.', ['long'], 'S24 41자 → 33자', { rule: ['S24'] }),
  S('src/client/scenes/credits.js#L12 font license', 'keep', 'Neo둥근모 — Eunbin Jeong (SIL Open Font License 1.1)', 'Neo둥근모 — Eunbin Jeong (SIL Open Font License 1.1)', ['long'], 'S24 는 걸리지만 라이선스 고지(고유명·라이선스명)라 줄일 수 없다 → baseline 사유', { rule: ['S24'], baseline: '라이선스 고지 원문(OFL 표기 의무)' }),
  S('src/client/scenes/login.js#L8 locked', 'rewrite', '시도가 너무 많아서 잠겼어요. 15분 뒤에 다시 해 주세요.', '시도가 너무 많아서 잠겼어요. 15분 뒤에 다시 할 수 있어요.', ['voice-mix'], 'S12 「-주세요」', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L9 rate', 'rewrite', '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.', '요청이 너무 많아요. 잠시 뒤에 다시 해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L18 forbidden', 'rewrite', '요청이 거부됐어요. 페이지를 새로 고침해 주세요.', '요청이 거부됐어요. 페이지를 새로 고침하면 돼요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L36 generic error', 'rewrite', '문제가 생겼어요. 잠시 뒤에 다시 해 주세요.', '문제가 생겼어요. 잠시 뒤에 다시 해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L120 fill both', 'rewrite', '닉네임과 비밀번호를 입력해 주세요.', '닉네임과 비밀번호가 필요해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L121 age check', 'rewrite', '만 14세 이상만 가입할 수 있어요. 체크해 주세요.', '만 14세 이상만 가입할 수 있어요. 확인 칸에 체크가 필요해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L129 welcome', 'rewrite', '${name} 님, 어서 오세요', '${name} 님, 어서 와요', ['voice-mix'], 'S12 「-오세요」', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L154 copy failed', 'rewrite', '복사하지 못했어요. 직접 적어 두세요.', '복사하지 못했어요. 직접 적어 둬요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/scenes/login.js#L159 recovery show', 'rewrite', ' 보여 드려요. 꼭 적어 두세요!', ' 보여 줘요. 꼭 적어 둬요.', ['voice-mix', 'praise'], 'S12 「-두세요」·「드려요」(겸양 합쇼 섞임) + S28 설명문 느낌표', { rule: ['S12', 'S28'] }),
  S('src/client/scenes/login.js#L177 fill all', 'rewrite', '모든 칸을 채워 주세요.', '모든 칸을 채워야 해요.', ['voice-mix'], 'S12', { rule: ['S12'] }),
  S('src/client/meta/achwatch.js#L21 ach toast', 'rewrite', '업적 달성! ${a.name}', '업적 달성 · ${a.name}', ['praise'], 'S28 두 어절 토스트. unlockcards.js L41 도 같은 문구', { rule: ['S28'], also: { before: '업적 달성! ${a.name}', after: '업적 달성 · ${a.name}', where: 'src/client/meta/unlockcards.js#L41' } }),

  S('src/client/scenes/result.js#L227,299 new record', 'keep', '신기록!', '신기록!', ['praise'], '최고 점수를 갱신한 승리에서만(res.records.score). 진짜 성과 배너 — S13 warn 은 사유 있음', { rule: ['S13'], baseline: '실제 기록 갱신 때만 뜨는 배너(result.js res.records.score)' }),

  // ───────── 부팅 플레이버 ─────────
  F('src/client/scenes/boot.js#L14 candy line', 'delete', '식힘 캔디는 한 알만 먹기로 했다. 늘 그랬다.', null, ['image-repeat', 'philo'], '보존 모범 1(「트립 캔디는 한 알만 먹기로 했다」)의 복제 + S01 「늘」 꼬리. 모범은 인트로 한 곳에만', { rule: [], manual: [{ rule: 'S01', verdict: 'violation', reason: '「늘 그랬다」를 지워도 장면 정보가 줄지 않는다' }, { rule: 'S14', verdict: 'pass', reason: '캔디·한 알은 이 게임 고유 — 그러나 인트로 모범과 중복이라 삭제' }] }),

  // ───────── 튜토리얼 v2 ─────────
  T('src/client/tutorial/v2/copy.js#L19 mult.body', 'rewrite', '열기 🔥${heat}라서 피해가 ×${mult(m)}배예요. 높을수록 더 세요.', '열기 🔥${heat}면 피해가 ${mult(m)}배예요. 높을수록 커져요.', ['voice-mix'], 'S12 는 「세요」(세다+어요)를 합쇼체로 본 오탐이지만, 「×1.5배」(기호+배 중복)도 고치면서 어미를 바꿔 게이트를 통과시킨다. test/client/tutorial_v2.test.js 길이 한도(문장 24자) 안', { rule: ['S12'], falsePositive: 'S12 오탐(세다+어요)', tests: ['test/client/tutorial_v2.test.js'] }),
  T('src/client/tutorial/v2/scenario.js#L43 dummy quote', 'keep', '때려 봐. 아프지 않으니까.', '때려 봐. 아프지 않으니까.', ['voice-mix'], '허수아비 적의 대사(quote) — NPC 대사는 S12 예외. 린트가 tutorial 파일 문자열을 전부 ui:tutorial 로 태그해 생긴 오탐', { rule: ['S12'], falsePositive: true }),
  T('src/client/tutorial/v2/scenario.js#L43 dummy flavor', 'delete', '튜토리얼용 허수아비. 의도가 한 가지뿐이라 다음 행동이 늘 보인다.', null, ['name-repeat', 'dead'], 'S07: 이름(허수아비)·mechanic(「매 턴 공격만 해요」)을 되풀이. 튜토리얼 적은 도감에 없고 v2 적 툴팁은 flavor 를 안 보여 줘 실제로 안 나온다', { rule: [], manual: [{ rule: 'S07', verdict: 'violation', reason: '이름과 mechanic 을 가리고 읽어도 새로 아는 것이 없다' }] }),

  // ───────── FX26 신규(기호 해설·위험 배지) ─────────
  S('src/client/gfx/coinfaces.js legend face', 'trim', '해 = 앞면, 달 = 뒷면. 코인의 두 면이에요', '해 = 앞면, 달 = 뒷면', ['overhelp'], 'S26: 둘째 문장은 「면」 정의 되풀이. 나머지 기호 해설 4줄(🔥·숫자·4×3·잭팟)은 keep', { rule: [] }),
  S('src/client/gfx/coins.js#L233 heat legend row', 'rewrite', '🔥2 = 열기. 던지면 이만큼 올라요', '🔥 숫자 = 던지면 오르는 열기', ['overhelp'], '코인 툴팁마다 반복되는 가르침 줄. FX26 기호 해설(코인 상세)과 같은 말로 통일해 한 줄로', { rule: [] }),

  // ───────── v1 분기·사용되지 않는 문구(판정: keep, 린트 baseline 사유) ─────────
  S('src/client/keywords/status_tip.js#L17-21 v1 statuses', 'keep', '지금: 행운·축복·징크스 무시. ${turns(n)}', '지금: 행운·축복·징크스 무시. ${turns(n)}', ['stale-term', 'v1-only'], 'statusNowLine 은 v1 battle/tips.js 의 status 케이스만 부른다(v2 tips 는 STATUS_INFO_V2.desc). v2 화면에 안 나옴 — S25 5건은 baseline 「v1 전용 분기」', { rule: ['S25'], baseline: 'v1 전용 분기(v2 tips.js 가 status 를 직접 처리)', count: 5 }),
  S('src/client/meta/model.js#L196,236-238 v1 score labels', 'keep', '최고 공명', '최고 공명', ['stale-term', 'v1-only'], 'SCORE_LABELS·resultStatCells 의 v1 가지(isV2Summary 가 false 일 때만). v2 요약은 잭팟·최고 열기·터짐 라벨을 쓴다', { rule: ['S25'], baseline: 'v1 요약 전용 가지(isV2Summary 분기)', count: 5 }),
  S('src/client/runscreens/model.js#L99 sort mojo', 'keep', '모조', '모조', ['stale-term', 'v1-only'], 'sortLabel(mode, v2) 가 v2 에서는 「열기」로 바꿔 보여 준다', { rule: ['S25'], baseline: 'v1 전용(sortLabel v2 분기)' }),
  S('src/client/runscreens/model.js#L247-248 v1 MOD_TEXT', 'keep', '트립 안전선', '트립 안전선', ['stale-term', 'v1-only'], 'luckBase·startForesight·tripSafe 는 v1 이벤트 수정자 키. v2 키는 L254 항목에서 추가', { rule: ['S25'], baseline: 'v1 이벤트 수정자 키', count: 3 }),
  S('src/client/runscreens/model.js#L283 foresight chip', 'keep', '다음 전투 예지 +${e.n}', '다음 전투 예지 +${e.n}', ['stale-term', 'v1-only'], 'v2 데이터(events·relics·coins·species)에 foresight 사용 0 — v1 이벤트만', { rule: ['S25'], baseline: 'v1 이벤트 전용(v2 데이터 foresight 0건)' }),
  S('src/client/tags.js#L3 v1 tags', 'keep', '가장자리', '가장자리', ['stale-term', 'v1-only'], 'v2 코인 태그는 strike·guard·trick·combo·curse 뿐(186장 집계) — luck·trip·edge·vision 라벨은 v1 코인에서만 보인다', { rule: ['S25'], baseline: 'v1 코인 태그 전용', count: 4 }),
  S('src/client/scenes/coindetail.js#L99 v1 subline', 'keep', '  ·  모조 ${view.cost}  ·  트립 +${view.trip ?? 1}', '  ·  모조 ${view.cost}  ·  트립 +${view.trip ?? 1}', ['stale-term', 'v1-only'], 'isV2View 분기의 v1 쪽', { rule: ['S25'], baseline: 'isV2View 분기 v1 쪽' }),
  S('src/client/scenes/stats.js#L113 call rate', 'keep', '콜 적중률(예전 규칙)', '콜 적중률(예전 규칙)', ['stale-term', 'v1-only'], 'v1 런에서 콜을 한 기록이 있을 때만 보이고 「예전 규칙」을 명시한다', { rule: ['S25'], baseline: 'v1 기록 전용, 라벨에 예전 규칙 명시' }),
  S('src/client/scenes/shop.js#L94,125,126,404 merge/reforge', 'keep', '리포지할 코인과 면을 고르세요', '리포지할 코인과 면을 고르세요', ['dead', 'voice-mix'], '상점 SERVICES 는 제거·강화 2종(S1) — 합성·리포지 UI 문구 6건(L94 「합성할 같은 코인 두 장이 없어요」·L125·L126·L404 리포지 토스트·L405 「합성 완료」·runscreens/model.js L263 「코인 합성」「면 리포지」)은 v2 에서 닿지 않는다. 정본 = 코드의 실제 노출 기능 2종. 되살릴 때 「-고르세요」→「-골라요」', { rule: ['S12'], baseline: 'v2 상점 UI 미노출(SERVICES 2종)', count: 6 }),
  S('src/client/scenes/rest.js#L86,138,219 merge path', 'keep', '합성할 같은 코인 두 장', '합성할 같은 코인 두 장', ['dead'], '휴식 카드는 회복·면 강화 2장(L58-59) — merge 분기(L86 제목·L138 「합성!」·L219 부제)는 닿지 않는다. TXT1a 가 L138·L219 를 재작성했으나 dead 경로라 적용 우선순위 낮음', { rule: [], baseline: 'v2 휴식 UI 미노출(카드 2장)' }),
  S('src/client/scenes/pouchview.js#L255 reforge note', 'keep', '선택한 면이 무작위 다른 코인의 같은 면으로 바뀌어요.', '선택한 면이 무작위 다른 코인의 같은 면으로 바뀌어요.', ['dead'], 'reforge pick 은 상점 SERVICES 에 없어 v2 에서 닿지 않는다', { rule: [] }),
  B('src/client/battle/cant_toss.js#L15,18 v1 reasons', 'keep', '콜을 다 썼어요. 콜 없이 던져요', '콜을 다 썼어요. 콜 없이 던져요', ['stale-term', 'v1-only'], 'noPush(모조·푸시·수도승 방석)·noCalls 는 v1 엔진 이유 — v2 session 은 curseAuto·tableFull·pendingChoice·notInHand·battleOver 만 낸다', { rule: [], baseline: 'v1 엔진 이유 코드' }),
  S('src/shared/v2/keywords.js KEYWORDS_JSON copy', 'keep', '(data/v2/keywords.json · help.json 과 같은 내용의 내장 복사본)', '(data/v2/keywords.json · help.json 과 같은 내용의 내장 복사본)', ['dead'], 'buildKeywordsJson/buildHelpJson 은 migrate.js(v7 세이브 호환·이전 도구)만 쓴다. TXT1b3/TXT1c 가 keywords.json·help.json 문구를 고치면 이 복사본도 같이 바꾸거나 데이터 파일을 읽게 해야 한다(uiNeeds)', { rule: [] }),
];

/** 보존(변경 없음) 목록 — 정보·기능 문구라 그대로 두는 대표 예. 판정 근거 기록용. */
export const KEEPS = [
  ['src/client/battle/v2/director.js#L239 방벽!/면역!', '한 단어 배너(실제 사건: 징크스 방벽·불씨 면역)'],
  ['src/client/battle/v2/director.js#L234 터짐 취소!', '한 단어 배너(실제 사건)'],
  ['src/client/battle/v2/director.js#L249 저주는 한 턴에 3번까지만 발동해요', '규칙 정보(상한 3), 해요체'],
  ['src/client/battle/v2/director.js#L289 판의 코인 n장이 사라졌어요 · 체력 −n', '사건 수치'],
  ['src/client/battle/v2/oddsbar.js L37·47·61·62·69', '확률 정보 한 줄(「(안전)」·「열기가 남아서 n%로 터질 수 있어요」·「이번 토스 터질 확률 n%」)'],
  ['src/client/battle/v2/bustbadge.js L6·32·33·38 (FX26)', '위험 배지 라벨(가장 안전·보통·가장 위험)과 분해 줄 — 수치 정보, 해요체 없이 명사 종결'],
  ['src/client/battle/v2/tips.js#L24 한 칸 더 오르면 터질 확률 n% → m% (FX26)', '수치 정보'],
  ['src/client/battle/v2/tips.js L76·79 정산 툴팁', '규칙 정보 2문장(왼쪽부터 차례로·피해에만 배수)'],
  ['src/client/battle/v2/turnlog.js L16 SHIELDED_NOTE', '방패 적 공략 힌트 1줄(KID) — 「몰아쳐요」는 선택 정당화가 아니라 규칙 안내'],
  ['src/client/battle/v2/turnlog.js L59-65 패인', '사실 서술(해요체)'],
  ['src/client/scenes/battle_v2.js L439-444 첫 안내 3줄', 'TXT1a §5 keep(단계별 1회)'],
  ['src/client/scenes/battle_v2.js L316-317 새 규칙이에요 / 1분 튜토리얼 볼래요?', '1회 질문, 해요체'],
  ['src/client/scenes/reward.js L20 승리!·정예 격파!·보스 격파!', '실제 성과 제목(한두 어절 배너)'],
  ['src/client/scenes/reward.js L25-27 coinResultText', '사실 서술'],
  ['src/client/scenes/result.js L227·299 신기록!', '실제 기록 갱신 때만(S13 warn 은 사유 있음)'],
  ['src/client/scenes/event.js L244 앞면!/뒷면…', '토스 결과 한 단어 연출'],
  ['src/client/scenes/event.js L79·229·230·262', '지금은 고를 수 없어요 / 어떻게 할까요? / 확률 안내 / 변화 없음'],
  ['src/client/runscreens/model.js L10-15 노드 툴팁 4종(전투·정예·상점·보스)', '정보(이벤트·휴식은 TXT1a 가 축약)'],
  ['src/client/runscreens/flow.js L7-9 거부 토스트 12종', '이유 한 줄, 해요체'],
  ['src/client/gfx/cursechip.js L8-11 타이밍 칩 툴팁 4종 · L14 MODE_LABEL', 'D3 저주 안내 — 시점·동작 정보, 해요체'],
  ['src/client/gfx/coinfaces.js TYPE_LABEL/TYPE_HINT · 기호 해설 4줄(🔥·숫자·4×3·잭팟)', 'FX26 구조 설명, 짧음'],
  ['src/client/gfx/relicfx.js L23-34 사용형 유물 상태 3종', '상태 이유 한 줄'],
  ['src/client/strat.js L24·68-76 MARK_TIP·directionLine', 'D4 덱 방향 한 줄, 해요체 24자 안'],
  ['src/client/scenes/shop.js L287 뒷골목 거래 / L152', '정보(별빛 +n, 저주 유입)'],
  ['src/client/scenes/credits.js L15 플레이해 주셔서 고마워요. 문어 딜러의 월급은…', '문어 월급 이미지 2회째(boot L13)로 한도 안'],
  ['src/client/scenes/boot.js L12·L13', '하우스·문어 고유 사실(이식 불가)'],
  ['src/shared/v2/run.js L758 거래가 끝났다. / 아무것도 사지 않고 시장을 나왔다.', '이벤트 시장 종료 결과문(해설자 -다)'],
  ['src/shared/v2/battle.js L927-981 의도 라벨', '한 단어+숫자(VOICE §10)'],
];

/** 린트가 못 잡는 슬롭·오탐 → 규칙 보완 제안. */
export const LINT_NOTES = [
  'S12: 「-세요」를 합쇼체로 분류해 해요체 존대 명령형(고르세요·주세요)이 전부 error. TXT1a §3 과 충돌 — 이번 판정은 린트를 게이트로 따라 「-아/어요」로 바꿨다. 규칙집에 「-세요 = 해요체 존대 명령형, 시스템 문구에서는 -아/어요 로 통일」을 명문화하거나 분류를 바꿔야 한다(결정 필요).',
  'S12 오탐 2: 「더 세요」(세다+어요, copy.js L19) · NPC quote(scenario.js L43)를 ui:tutorial 로 태그. 제안: 종결 어간이 형용사(세·새·베)면 해요체, tutorial/*/scenario.js 의 quote·flavor 필드는 dialogue/flavor kind.',
  'S24 오탐: 템플릿 리터럴의 `${…}` 를 글자 수에 그대로 센다(turnlog L8·pouchview L258). 제안: `${…}` 를 2자 자리표시로 치환해 재기.',
  'S25 오탐: `.replace(\'배드 트립\', \'터짐\')` 의 검색어(tips.js L27)·가짜 toss 이벤트 필드 같은 비표시 리터럴. 제안: replace/includes/startsWith 의 첫 인자는 말뭉치에서 제외.',
  'S27·S13: 「대박!」은 context 없이 항상 error(S27 어휘). S13 이 조건을 다루므로 hype_banner_words 는 S27 에서 빼고 S13 만 보게 하거나, baseline 사유를 허용한다.',
  'S26 미검출: 「(밝은 것)」·「눌러서 자세히」·「지금 있는 막과 층이에요」 같은 화면 상태 설명은 정규식에 안 걸린다. 제안: `(밝은 것|어두운 것|회색)` 괄호 보충과 `눌러서 (자세히|확인)` 를 screen_explain_regex 에 추가.',
  'S23 미검출: ui:scene 의 「조금 받아요」「싼값에」「더 비싸져요」 같은 수량 모호어. 제안: system 종류에 `(조금|많이|싼값|비싸|조금 더)` 를 warn 으로.',
  '겹공백·「—」 뒤 문장(battle_v2 L414·pending L9)은 문장 분리에서 빠져 S12 가 못 본다.',
  'gfx/** 를 말뭉치에서 통째로 제외해 cursechip·coinfaces·coins·relicfx 의 화면 문구 53줄이 검사 밖이다. 제안: gfx 중 drawText 인자·export 상수(TYPE_HINT·MODE_LABEL·tip 필드)는 포함.',
];

/** 구현 시 확인할 지점. */
export const UI_NEEDS = [
  { where: 'test/client/c1_ui.test.js:129', what: '「코인을 고르세요」 고정 → 「코인을 골라요」', count: 1 },
  { where: 'test/client/explain.test.js:43-61', what: 'v2 해설 카드 해요체 전환(TXT1a) + 버튼 「확인」 — 「~야.」 계약을 v2 분기에서 풀기(TXT1a 결정 1)', count: 1 },
  { where: 'test/client/tutorial_v2.test.js', what: 'copy.js mult.body 변경 — 문장 24자·본문 50자 한도 재확인', count: 1 },
  { where: 'test/tools/slop_lint.test.js:150·236', what: '린트 픽스처가 「코인을 고르세요→골라요」를 S12 양성으로 쓴다 — 규칙을 바꾸면(§린트 제안 1) 픽스처도', count: 1 },
  { where: 'src/client/runscreens/pending.js:7 · scenes/reward.js:99', what: '부제 템플릿 `건너뛰면 별빛 조각 +${SKIP_GOLD + skipGoldBonus}` 는 TITLES 상수가 아니라 check() 에서 run.modifiers 를 읽어 만들어야 한다', count: 1 },
  { where: 'src/client/runscreens/hud.js:68', what: '별빛 툴팁에 skip 보너스 수식을 넣으려면 run().modifiers.skipGoldBonus 접근(이미 r 가 있다)', count: 1 },
  { where: 'src/client/runscreens/model.js:247 MOD_TEXT', what: 'v2 키 3종(headsBonus·multBonus·safeHeat) 추가 — safeHeat 는 부호에 따라 낮아져요/높아져요', count: 3 },
  { where: 'src/client/scenes/shop.js:23 SERVICES.text', what: '가격 수식(REMOVE_STEP·removeCurseCost·removeCurseRelicCost)을 넣으려면 text 를 함수(shop → string[]) 로', count: 2 },
  { where: 'src/client/scenes/runmap.js:216', what: '「HP」→「체력」 뒤 measureText 폭 조건(96px) 재확인 — 「체력 120 (난이도 보정)」이 넘치면 「(보정)」 분기', count: 1 },
  { where: 'src/client/scenes/settings.js:65', what: '툴팁 줄 끝 마침표 추가 — tipRegion 줄바꿈 폭(160px) 확인', count: 1 },
  { where: 'src/client/explain/card.js:153 · test', what: '버튼 「확인」 폭(md 폰트)이 「알겠어」와 같은지', count: 1 },
  { where: 'src/shared/v2/keywords.js KEYWORDS_JSON/HELP_JSON', what: 'data/v2/keywords.json·help.json 문구를 바꾸면(TXT1b3·TXT1c) migrate.js 가 쓰는 이 복사본도 같이 — 아니면 migrate 가 데이터 파일을 읽게', count: 1 },
  { where: 'data/slop_baseline.json', what: '이 spec 의 baseline 사유 항목(대박!·라이선스 고지·v1 분기 19건·dead 7건)을 TXT1c 가 사유와 함께 올린다. v1 분기 문구는 삭제가 아니라 허용', count: 30 },
];
