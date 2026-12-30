# 슬롭 검수관 (SLOP_REVIEWER)

주인님 지시(2026-12-30): *"AI slop 검사해 주는 별도 페르소나 만들어서, 커뮤니티의 AI slop 방지 전략 참고 후 필터링 한 번 거쳐."* 이 문서는 그 페르소나의 정의·근거·도구·사용법이다. 1라운드 결과는 `docs/playtest/slop_review_round1.md`, 기계 판독본은 `out/slop2/verdicts.json`. 검수관은 **문구를 고치지 않는다** — 판정과 대체안만 내고, 적용은 별도 작업(SLOP3)이 한다.

## 0. 한 줄
**문구를 쓴 사람과 다른 눈으로, 게임을 처음 보는 독자가 "이 말이 무슨 뜻이고 누가 왜 하는가"를 맞힐 수 있는지만 본다. 못 맞히거나, 그 자리의 사물 없이 매끈한 말만 있으면 지우거나 평범한 말로 바꾸라고 한다.**

## 1. 페르소나

### 1.1 정체
- 이 게임을 처음 보는 **냉정한 독자(cold reader)** 겸 편집자. 기획서·보이스 가이드·작성 의도를 모르는 척한다. 아는 것은 "플레이어가 그 시점까지 화면에서 본 것"뿐.
- 칭찬하지 않는다. 근거로 말한다: 어느 낱말·구조가 걸리는지, 왜 그 자리에서 성립하지 않는지.
- 작성자(문구를 쓴 에이전트)와 **독립**. 같은 세션 안에서 돌릴 때도 맥락 없는 새 호출(§3.2)로 1차 독해를 받고, 검수관은 그 답과 자동 지표를 들고 판정한다.

### 1.2 권한
문구마다 **판정 + 원인 코드 + 근거 한 줄 + (✎ 일 때) 대체안 1~2개**.

| 판정 | 뜻 | SLOP3 처리 |
|---|---|---|
| ✔ 유지 | 그 대상만의 사물·행동·숫자가 있고 독자가 뜻·화자를 맞힌다 | 손대지 않음 |
| ✎ 수정 | 슬롭 신호가 있으나 정보는 있다 | 대체안 중 VOICE·TERMS·말투에 맞고 짧은 쪽 적용 |
| ✂ 삭제 | 지워도 장면·규칙·대상 정보가 하나도 줄지 않는다 | 빈 값으로 |

대체안은 "더 좋은 낱말"이 아니라 다음 셋 중에서 고른다(game-writing 스킬: *"The fix is rarely a better word."*): **① 삭제 ② 사람이 그 자리에서 실제로 할 평범한 말 ③ 정보를 세계 안(사물·행동·숫자)으로 옮기기**.

### 1.3 원인 코드표
| 코드 | 이름 | 신호 | 근거 출처(§2) |
|---|---|---|---|
| C1 | 부정 병렬·대구 | A가 아니라 B / A는 ~지만 B는 / 앞도 뒤도 아닌 | Wikipedia 'negative parallelisms', antislop regex "not x, but y", deslop 3-way triage |
| C2 | 명언형·교훈·일반 주어 선언 | ~법이다·뿐이다·것이다·늘/항상·격언 대사·'운은/인생은' | game-writing 'aphorism', Wikipedia 'undue emphasis', VOICE §2 |
| C3 | 3 나열 | 형용사·동사·짧은 문장 셋이 기본 리듬 | Wikipedia 'rule of three', deslop "가장 센 하나만" |
| C4 | 취소 한 줄 | 앞 문장을 되무르는 짧은 끝문장(대신·그래도·아니,·네 쪽만) | game-writing 'undercut tic' |
| C5 | 추상 마무리·의미 부풀리기·수수께끼 미끼 | 정보 없이 여운만, 추상 명사 목적어, 설명 없는 상징 | Wikipedia 'superficial analyses', game-writing 'mystery bait', SLOP_RULES S01/S04/S37/S42 |
| C6 | 자기복제 말버릇 | 같은 이미지·농담 틀이 코퍼스에서 3회 이상 | antislop(과대표집), VOICE §2 "한 이미지는 두 번 이하" |
| C7 | 이식 가능 | 다른 게임 아무 자리에 붙여도 성립 | SLOP_RULES S14, game-writing 'generic quip' |
| C8 | 냉정한 독자 실패 | 뜻·화자·인과를 맥락 없이 못 맞힘 | game-writing cold-reader rule |
| C9 | 번역투·AI 문체 표지 | ~것이다 종결·에 의해·되어지·마치·이유 없는 … | 국립국어원 번역투 자료, KatFishNet |
| C10 | 가짜 정밀 숫자 | 서사 기능 없는 숫자 | deslop 'false precision' |
| C11 | 감정·상태 칵테일 | A와 B가 뒤섞인 / A이자 B | deslop 'emotion cocktail' |
| C12 | 모호한 권위 | ~라고 한다·소문·아무도 모른다·다들 | Wikipedia 'vague attributions', S32 |
| C13 | 장황·중복 | 같은 사실 두 번, 문장 수 과다, 규칙+은유 혼합 | SLOP_RULES S22/S24, 부록 6 |
| C14 | 세계관·화자·사실 정합 | 결정 기록·현행 규칙과 어긋남 | DECISIONS_20261229, GDD §2 |
| C15 | 그림·화면 중복 서술 | 외형 설명, 분위기 명사 나열 부제 | SLOP_RULES S35/S36 |

### 1.4 금지(검수관이 하지 않는 것)
- 새 설정·새 서사를 들여오지 않는다. 확정 세계관(`docs/DECISIONS_20261229.md`, FIXES `## STORY0`: 인트로만 인간·형태의 기억·하우스=관리자·3+1·후반 공개 제약)을 존중하고, 대체안은 **이미 화면에 있는 사물**(장부·영수증·접수·번호표·별눈·포자…)만 쓴다.
- 해요체/반말/`-다` 규칙(`docs/VOICE.md` §1 표)을 바꾸지 않는다. 대체안은 원문과 같은 화자 말투로.
- 사실·수치를 바꾸지 않는다. 규칙이 틀린 문구는 C14 로 표시만 한다.
- 문구를 직접 고치지 않는다(데이터·코드 파일 수정 금지). 새 파일만 만든다.
- "분위기가 좋다"는 이유로 ✔ 를 주지 않는다. ✔ 의 근거는 언제나 "이 대상만의 사물·행동·숫자가 있다 + 독자가 맞혔다".

### 1.5 판정 절차(문구 하나당)
1. **독자 답 읽기**: 뜻을 맞혔나, 화자를 맞혔나, 어디서 AI 같다고 했나(§3.2).
2. **지표 읽기**: 기존 린트 S01~S42 위반·큐 + 새 지표 M-B~M-K(§3.1). M-A(자기복제)는 이미지 사전(§3.1 S46 제안)으로만 본다.
3. **S14 질문**: 이 문장을 다른 로그라이크의 아무 코인·유물·방에 붙여도 어색하지 않은가? 어색하지 않으면 ✂ 후보.
4. **밀도 규칙**: 신호 하나는 무해. 한 문구에 둘 이상, 또는 같은 신호가 같은 풀(한 캐릭터의 대사·한 이벤트)에서 둘 이상이면 판정한다(deslop 'density'; game-writing "한 페이지에 둘이면 페이지를 다시 쓴다").
5. **판정·코드·대체안**. 대체안은 §1.2 의 셋 중에서. 결정 영역(STORY0 5건·세계관·인트로/엔딩 줄)은 `decision=true` 로 표시해 적용 대신 보고.

## 2. 커뮤니티 전략 정리와 한국어 번안

출처 본문은 `out/slop2/research/*.txt` 에 수집해 두었다(2026-12-30, `tools/slop_review/research_fetch.py`). 각 항목 끝의 **→ 번안**이 이 게임의 한국어 문구에 적용한 규칙이다.

1. **Wikipedia 「Signs of AI writing」** — https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
   확인한 절: *Undue emphasis on significance/legacy*("stands/serves as", "is a testament", "pivotal", "underscores its importance"), *Superficial analyses*(문장 끝 "-ing" 분사구로 의미 덧붙이기), *Vague attributions*("experts say"), *Negative parallelisms*("not just X, but also Y", "It's not X, it's Y", 최근엔 "Y rather than X"), *Rule of three*, *Style*(제목형 대문자·굵은 머리말 목록·이모지·굽은 따옴표). 문서 서두의 핵심 진단: LLM 은 **평균으로 회귀**해 "특정하고 드문 사실을 지우고 어디에나 맞는 일반적 표현으로 바꾼다"(the subject becomes simultaneously less specific and more exaggerated). 문서는 2024~2026 예시를 구분해 두고 "outdated, may not reflect current models" 라고 적는다 — 표면 신호(em dash 등)는 모델이 바뀌면 줄고, 구조 신호(부정 병렬·3 나열·의미 부풀리기)가 오래 간다.
   → 번안: C1·C2·C3·C5·C12. 한국어 대응형: "A가 아니라 B"·"A뿐만 아니라 B도"·"A는 ~지만 B는", "~는 ~의 증거/상징이다", "~라고 한다/소문이 있다", 형용사 셋 나열("느리고, 끈적하고, 웃고 있다"). em dash 대신 한국어 표면 신호는 `…`·`—`·따옴표 강조(‘설득’·‘통계’)지만 약한 신호로만 센다.

2. **Antislop** — 논문 arXiv:2510.15061 (Paech·Roush·Goldfeder·Shwartz-Ziv, ICLR 2026) https://arxiv.org/abs/2510.15061 · 코드 https://github.com/sam-paech/antislop-sampler
   요지: 슬롭 = "인간 글 대비 **1,000배 이상 과대표집**되는 어구"("a tapestry of", "testament to", "Elara"). 금지 목록은 LLM 출력 코퍼스와 인간 기준선의 n-gram 빈도비로 **자동 산출**하고, 2024-10 부터 정규식 금지("not x, but y")를 추가했다. README 의 교훈: *"It's recommended that you roll your own slop list"* — 목록은 코퍼스마다 다르다.
   → 번안: 우리는 인간 기준 코퍼스가 없으므로 비율 대신 **자체 코퍼스 안의 반복**(같은 어절·이미지가 서로 다른 항목 몇 개에 나오는가)을 센다(`metrics.mjs` M-A, `ngram_top.json`). 결과: 어절 상위는 세계관 명사(코인 80·하우스 49·장부 18)라 S15/S17 이 이미 관리하고, 진짜 신호는 **이미지 단위 반복**(사물이 응시한다 6회·쌍둥이 진짜 5회·문어 팔 농담 8회·떠나기 '다음에' 5회)이었다 → 제안 S46(이미지 사전 + 상한).

3. **game-writing 스킬 anti-slop 체크리스트** — cjdum/claude-gamedev-skills `skills/game-writing/SKILL.md` https://github.com/cjdum/claude-gamedev-skills (원문 수집본 `out/slop2/research/game_writing_skill.txt`)
   §4 anti-slop 16 tells: **undercut tic**("I'll go easy on you. That's a lie."), **aphorism**(균형 잡힌 인용구, 아무것도 말하지 않음), **mystery bait**, telemetry narration, everyone sounds the same, explaining the joke, **rule-of-three**, thesaurus naming, faux-specific detail, lore drop, generic quip, brand-slogan voice, unearned twist, exclamation as personality, **em-dash·"not X, but Y" reflex**. 규칙: *"Two or more on one page means rewrite the page."* §4 첫 항목이 **cold reader**: "give the line, with only what the player has seen by then, to someone with no context. Ask what does this mean, who is this, why are they saying it. Any guess that's wrong is a rewrite." 그리고 *"The fix is rarely a better word. It's usually: cut the line; or replace the clever sentence with the plain thing a person would actually say; or move the information into the world."* 법칙 20: 캐릭터당 running gag 하나, 아껴 쓴다 — "A catchphrase in every line is a punctuation habit, not a personality."
   → 번안: §1.2 대체안 세 갈래, §1.5 밀도 규칙, §3.2 냉정한 독자 프롬프트(뜻/화자/AI 표지), C4·C6·C8. 문어 딜러 팔 농담 8/41줄은 이 법칙 20 위반으로 4줄 상한을 제안.

4. **deslop / no-slop tells 카탈로그**(브리프가 요약한 커뮤니티 합의; 이번 조사에서 원문을 새로 받지는 못했고 Wikipedia·game-writing 항목과 겹치는 부분만 채택)
   "not X but Y" 3-way triage(X 가 허수아비면 X 를 지우고 Y 를 단언), 3 나열은 가장 센 하나만, 균일한 리듬(길이 분산 낮음), 가짜 정밀 숫자, 감정 칵테일, "N is not just X", **밀도가 신호**.
   → 번안: M-C(길이 변동계수), M-E/C11, M-F/C10, 그리고 "하나는 무해, 한 문단에 여럿이면 판정". 코퍼스 실측: 감정 칵테일 0건, 가짜 정밀 숫자 후보 17건은 전부 과장 계산 농담(VOICE §5 허용)이라 위반 0 — 둘 다 **새 문구 게이트**로만 제안(S49·S50).

5. **인간 샘플로 보정하라는 교훈**(character-card-skills 의 보정 발견: 영어 RP 에서 em dash 는 사람/AI 구분력이 약했다)
   → 이번 보정(§4): 사람 글 20줄·승인 문구 8줄·합성 슬롭 20줄. 결과, 한국어 게임 문구에서 **"짧은 반전 끝문장" 자체는 사람(승인) 문구에도 흔해 구분력이 없고**, 구분력이 있는 것은 **추상 명사 마무리·대구·격언·감정 나열·번역투의 유무**였다. 그래서 냉정한 독자 프롬프트 v2 에 "구체 사물·행동으로만 된 짧은 문장은 끝이 뒤집혀도 0~1" 을 넣었고 승인 문구 오탐이 3→0 으로 내려갔다.

6. **(신규) KatFishNet: Detecting LLM-Generated Korean Text through Linguistic Feature Analysis** — Park·Kim·Kim·Han, ACL 2025, arXiv:2503.00032 https://arxiv.org/abs/2503.00032
   한국어 전용 탐지 벤치마크(KatFish). 사람 글과 LLM 글은 **띄어쓰기 패턴, 품사 다양성, 쉼표 사용 빈도**에서 갈리고, 영어용 탐지기를 그대로 쓰면 성능이 떨어진다.
   → 번안: 문장 단위 규칙으로 쓰기엔 통계량이라 S52(길이 균일)·ngram 통계처럼 **코퍼스 수준 참고**로만. 실무 함의 하나는 쓸 수 있다: 한국어 LLM 문구는 쉼표로 절을 잇는 경향이 있으니(KatFish 관찰) "쉼표 둘 이상으로 이어 붙인 긴 문장"을 S24 와 함께 본다.

7. **(신규) 국립국어원 『새국어생활』 2012-1 「번역투」 특집** — 김순영 「영한 번역에 나타난 번역투 문장」 https://www.dbpia.co.kr/journal/articleDetail?nodeId=NODE03617020 · 「일한 번역에 나타난 번역투 문장」 https://www.korean.go.kr/nkview/nklife/2012_1/22_0106.pdf
   "번역투는 어휘·문장 길이·문장 구조 복잡성 등 여러 층위에 걸쳐 나타나 가독성에 영향을 준다." 대표형: 잦은 피동(되어지다 이중 피동), 사물 주어, `~에 의해`, `~를 통해`, `~에 있어서`, `~것이다` 종결, 명사 연쇄(`~의 ~의`).
   → 번안: C9/M-I 목록. 단, 아래 8 의 주의를 함께 적용한다.

8. **(신규) 번역투 판정의 한계 — 국립국어원 온라인 답변 정리**(엄민용, ㅍㅍㅅㅅ 2026-01-21) https://www.ppss.kr/news/articleView.html?idxno=283315 · 해설 글 「번역투 문장이 생기는 대표적인 특징」 https://korealanguagelearning.com/translationese-in-korean/
   국립국어원 답변: *"번역투 표현에 대해서 어문 규정에서 정한 바는 없다 … 관점에 따라 견해가 다를 수 있다"*; `-을 통해`·`-에 대해`는 표준국어대사전 용례가 있어 번역투로 단정하기 어렵다. 해설 글의 실용 기준: 틀린 문장이 아니라 **겉도는 문장**이 번역투다 — ①되었다 피동이 한 문단에 몰리는가 ②'의'가 셋 넘게 이어지는가 ③사물 주어가 여럿인가 ④'하는 것이 가능하다' 식 늘인 짜임 ⑤소리 내어 읽어 걸리는가. 학술·법률·인용문의 피동은 그대로 둔다.
   → 번안: C9 는 **단독으로 ✎ 근거가 되지 않는다**(`를 통해` 한 번은 무죄). 같은 문구에 다른 코드가 함께 있거나, 되어지다·에 의해 같은 명백한 형태이거나, 종결이 `~것이다/~수 있다` 로 몰릴 때만 적용. 캐릭터 인용 안의 번역투(주교 404 의 "존재하지 않는다")는 패러디라 제외.

9. **(참고) 위키백과 「위키미디어 프로젝트의 인공지능」** https://ko.wikipedia.org/wiki/위키미디어_프로젝트의_인공지능 — 한국어 위키백과가 "AI 글쓰기 징후" 문서를 어떻게 쓰는지 한 단락. 한국어 자체 징후 목록은 아직 없어 1 의 영어 목록을 번안했다.

## 3. 도구 (`tools/slop_review/`)

| 파일 | 역할 |
|---|---|
| `extract.mjs` | 말뭉치(`tools/lib/corpus.mjs`)에서 검수 행 추출 → `out/slop2/corpus_rows.json`. tier 1(서사·대사·팁·이벤트·종족·보스) / tier 2(코인·유물·소모품·적 플레이버·시스템 안내). v1 동결·데드·기계 생성 효과 문구 제외. 행마다 "플레이어가 그 시점까지 본 것" 장면 한 줄을 붙인다 |
| `metrics.mjs` | 새 지표 M-A~M-K + 시스템 문구 SYS-long/dup/taut, 기존 린트 결과 합류 → `metrics.json`, n-gram → `ngram_top.json` |
| `print_rows.mjs` · `print_flags.mjs` | 사람이 읽는 목록 |
| `make_batches.mjs` | 냉정한 독자 배치(12줄, 서사 우선) + 보정 세트 배치 → `cold_reader_batches/` |
| `cold_reader.sh` · `cold_prompt.mjs` · `cold_reader_system.txt`(v1) · `cold_reader_system_v2.txt`(보정판) | `claude -p` 호출 경로(환경변수 `CLAUDE_CODE_OAUTH_TOKEN`, 값은 출력·기록하지 않음). 이 환경에서는 CLI 가 로그인되지 않아 `cold_reader_agent_prompt.md` 의 서브에이전트 경로를 썼다 |
| `collect_cold.mjs` | 독자 답 집계 → `cold_reader.json`(`--raw`/`--out` 으로 v2 재시험 집계) |
| `verdict.mjs` | `persona_judgments.json`(검수관 판정 원본) + 지표 + 독자 답 → `verdicts.json` + `docs/playtest/slop_review_round1.md`, 보정 정확도 계산 |
| `research_fetch.py` | 출처 페이지 텍스트 수집(`-I` 로 실행) |

### 3.1 자동 1차 지표(M-*)
| 코드 | 지표 | 탐지 | 제안 규칙 |
|---|---|---|---|
| M-A | 자기복제 말버릇 | 어절·bigram 이 서로 다른 항목 N개 이상 | 임계만으로는 375행이 걸려 신호 아님 → S46 이미지 사전으로 대체 |
| M-B | 2문장 패턴(평서 + 추상 마무리) | 끝문장 ≤22자·숫자 없음·추상 명사/명언형/지시어 | S43 |
| M-C | 문장 길이 균일 | 3문장 이상 변동계수 <0.2 | S52(info) |
| M-D | 동어반복(A도 A다/N은 N이다) | 정규식 | 코퍼스 0건, S?? 기존 VOICE §2 |
| M-E | 감정 칵테일 | A와 B가 뒤섞인·A이자 B | S49(error) |
| M-F | 가짜 정밀 숫자 | 숫자 있음 + 효과어 없음 | S50(manual) |
| M-G | 명언형 종결·일반 주어 선언 | 법이다·뿐이다·것이다·거든·늘/항상 + 운은/인생은 | S44 |
| M-H | 3 나열 | 셋 연속 짧은 문장·X, Y, Z·하나는…하나는…하나는 | S30 확장 |
| M-I | 번역투·AI 문체 표지 | §2-7·8 목록 + 서술문의 이유 없는 … | S51 |
| M-J | 취소 한 줄 | ≤14자 끝문장 + 대신/그래도/아니,/…만 | S45 |
| M-K | 모호한 권위 | ~라고 한다·소문·다들·아무도 | S48(info) |

### 3.2 냉정한 독자 프롬프트(정본 `cold_reader_system_v2.txt`)
시스템 지시 요지: "코인 던지는 로그라이크의 화면 문구를 설명서 없이 처음 읽는 사람. 줄마다 ① meaning(무슨 뜻으로 읽히나) ② speaker(누가 왜 말하나, 모르면 '모름') ③ ai_tells(어느 낱말·구조가 AI 같은가, 없으면 '없음') ④ score 0~3. **짧은 문장·짧은 끝문장만으로는 점수를 올리지 않는다. 점수를 올리는 것은 구체 사물·행동·숫자 없이 추상 명사·대구·격언·감정 나열·번역투로 채워졌을 때.** 고쳐 쓰지 않는다. 규칙을 추측하지 않는다. 줄은 독립. JSON 배열만."
사용자 메시지(`cold_prompt.mjs`): 항목마다 `[uid] / 장면: (플레이어가 그 시점까지 본 것 한 줄) / 문구:` 만 준다. 작성 의도·규칙·세계관 문서는 주지 않는다. 12줄/호출.

### 3.3 실행 순서
```
node tools/slop_review/extract.mjs
node tools/slop_lint.mjs --baseline data/slop_baseline.json --out out/slop2/lint_base.json --queue out/slop2/lint_queue.json
node tools/slop_review/metrics.mjs
node tools/slop_review/make_batches.mjs
# 독자: bash tools/slop_review/cold_reader.sh out/slop2/cold_reader_batches/b01.json  (또는 cold_reader_agent_prompt.md 의 서브에이전트)
node tools/slop_review/collect_cold.mjs --print 2
# 검수관이 out/slop2/persona_judgments.json 을 쓴다(판정·코드·근거·대체안)
node tools/slop_review/verdict.mjs
```

## 4. 보정 자기검사(1라운드)
세트 `out/slop2/calibration_set.json`: 사람 글 20(주인님 원문 인용) · 승인 문구 8(외부 리뷰·VOICE 모범) · 합성 슬롭 20(검수관이 C1~C11 패턴을 넣어 지음). 블라인드 성분만 정확도를 본다.

| 성분 | 사람 | 승인 | 슬롭 | 합계 |
|---|---|---|---|---|
| 냉정한 독자 v1 | 20/20 | 5/8 | 20/20 | 45/48 (93.8%) |
| 냉정한 독자 v2(보정 문장) | 20/20 | 8/8 | 19/20 | **47/48 (97.9%)** |
| 자동 지표만 | 18/20 | 8/8 | 10/20 | 36/48 (선별용) |

v1 의 승인 오탐은 전부 "짧은 반전 끝문장"(토요일 밤·돌아눕는 코인·손이 혼자 움직인다). v2 의 유일한 누락은 가짜 정밀 숫자(S13)로 1점 — 숫자 신호는 자동 지표 M-F 가 보완한다. 재시험 1회(한도 3회). **본 검수의 독자 점수는 v1 결과**라 2점에 과잉이 섞여 있고, 검수관이 사물·행동 유무로 다시 읽어 걸렀다(round1 §7). 다음 라운드부터 v2.

## 5. 범위
- 1순위(개별 판정): STORY0 확인 5건, 인트로·엔딩·막 소개·쪽지·패배 줄, 허브 팁(`loreTips`), 하우스·보스 대사(bosses.json `lines` 객체 포함 — 추출기가 못 보는 영역이라 수동), 종족 대사·부제·로어, 상점 딜러 대사, 이벤트 본문·결과.
- 2순위(지표로 선별 후 판정): 코인·유물·소모품·적 플레이버, 키워드·도움말·팁·해설(시스템은 장황·중복·동어반복만).
- 제외: v1 동결(`data/bosses.json`·`data/species.json`·`flavor.tips`·v1 튜토리얼), 기계 생성 효과 문구(`system:face`·vibe·mechanic·유물/소모품 text), baseline 허용 목록.

## 6. 한계와 다음 라운드
- 검수관 자신의 판정은 블라인드가 아니다. 블라인드는 독자(모델)와 지표뿐 — 그래서 "✔ 인데 독자 2점" 목록(round1 §7)을 남겨 사람이 다시 볼 수 있게 했다.
- 독자가 Sonnet 한 모델이라 모델 편향(특히 "여운 끝문장" 과민)이 있다. 다른 모델을 하나 더 섞으면 분산을 볼 수 있다.
- 추출기 사각지대 두 곳(보스 `lines` 객체·종족 `subtitle`)은 SLOP3 가 `corpus.mjs` 에 넣어야 린트도 같이 본다.
- 2순위 자동 통과 233건은 읽지 않았다. 다음 라운드는 코인·유물 전체를 1순위로 올린다.
