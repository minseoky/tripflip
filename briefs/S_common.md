# 구현 공통 지침 (sonnet, TDD 구현)
먼저 읽어라: `briefs/CONTEXT.md`, `docs/API_CONTRACT.md`(전체), `docs/RULES.md`, `docs/DATA_SCHEMA.md`, 담당 모듈의 **테스트 파일 전부**(이미 작성돼 있다 — 테스트가 명세다), `test/helpers/*`, `src/shared/constants.js`, 이미 구현된 의존 모듈. 질문 금지. 커밋 금지.
- 소유: 네 담당 구현 파일만 수정한다. **테스트는 수정하지 마라**(테스트가 틀렸다고 확신하면 코드를 테스트에 맞추고, 의심 사항을 최종 응답 '의심 테스트' 에 파일·테스트명·이유로 적어라).
- 순수·결정론(DOM·fs·Date.now·Math.random 금지, 계약 §0). 의존성 추가 금지. JSON 직렬화 가능한 상태.
- 실행: `node --test test/shared/<파일>` 로 개별, 마지막에 `npm test` 전체. **담당 테스트 전부 통과**가 완료 기준. 통과를 위해 테스트를 우회하는 하드코딩 금지(실제 규칙을 구현).
- 최종 응답 8줄 이내(통과 수/전체, 의심 테스트, 남은 문제).
