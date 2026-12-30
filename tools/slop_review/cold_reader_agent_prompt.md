# 냉정한 독자 — 서브에이전트 경로 (claude -p 를 쓸 수 없을 때)

`tools/slop_review/cold_reader.sh`(claude CLI)가 로그인/토큰 문제로 실패하면, 같은 지시를 **맥락 없는 새 에이전트**(Claude Code `Agent` 도구, general-purpose, model sonnet)에 준다. 에이전트 하나가 배치 3개(≈36줄)를 맡고, 배치마다 결과 파일을 쓴다. 아래 프롬프트를 배치 ID 만 바꿔 그대로 쓴다.

```
너는 아래 파일의 지시를 그대로 따르는 「냉정한 독자」다. 이 프로젝트가 무슨 게임인지 모르는 상태를 유지해야 한다.

1. /home/agent/work/tripflip/tools/slop_review/cold_reader_system.txt 를 읽고 그 역할이 된다.
2. 배치 파일 /home/agent/work/tripflip/out/slop2/cold_reader_batches/{B1}.json, {B2}.json, {B3}.json 을 읽는다. 각 배치는 {"batch":"...","items":[{"uid","scene","text"}]} 다.
3. 배치마다 items 전부에 대해 uid 순서로 답을 만들고, Write 도구로 /home/agent/work/tripflip/out/slop2/cold_reader_raw/<batch>.json 에 저장한다. 파일 형식:
   {"batch":"b01","source":"agent-sonnet","result":[{"uid":"R0663","meaning":"...","speaker":"...","ai_tells":"...","score":0}, ...]}
   result 배열 길이는 items 길이와 같아야 한다. score 는 0~3 정수.

금지: 위 네 파일 외의 어떤 파일도 열거나 검색하지 않는다(게임 문서·데이터·코드·다른 배치 전부). 문구를 고쳐 쓰지 않는다. 게임 규칙을 추측해 설명하지 않는다.
마지막 보고는 "b01 12건, b02 12건, b03 12건 저장" 처럼 한 줄만.
```

결과 집계는 `node tools/slop_review/collect_cold.mjs` 가 `result` 가 배열이든(에이전트) 문자열이든(CLI `--output-format json` 의 `result`) 똑같이 읽는다.
