`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/VOICE.md`·`docs/SLOP_REVIEWER.md` 를 읽고 따르라(포트 8388, pt `fx81`). **담당 FX81(Sonnet, TDD, 소규모): 컷신 1번 문구에서 카펫을 빼고 버섯으로 통일.** 질문 금지·자율 결정·커밋 금지. 순차 큐.

## 주인님 지시(원문): "발밑은 카펫이다 빼고 버섯내용으로 통일해"
배경: 12-31 낮 CHAR1 질문에서 주인님이 B(붉은 카펫)를 골라 `data/flavor.json` 컷신 2장면 둘째 줄이 "다 녹은 뒤에 눈을 떴다. **발밑은 카펫이다.** 거울이 없어서 얼굴은 나중에 알았다." 로 바뀌었다. 배경(`bg_act1`)은 버섯 숲·버섯 달이라 어긋난다. 이번에 주인님이 **카펫 안을 취소하고 버섯(A안)으로 통일**하라고 했다(`docs/CHARACTER_BIBLE.md` §2.5 A안 "버섯 갓 유지"; 서사 변경 0 안).

## 할 일
1. `data/flavor.json` `intro.scenes[1].lines[1]` → **"다 녹은 뒤에 눈을 떴다. 발밑은 버섯 갓이다. 거울이 없어서 얼굴은 나중에 알았다."** (옛 문구 원형 복원; CHAR1 이전 정본은 `git log -S"발밑은 버섯 갓이다" -- data/flavor.json` 로 확인하고 **글자가 다르면 옛 정본을 따른다**).
2. 옛 문구("발밑은 카펫이다")가 남지 않게 전수 grep·교체: `test/client/char2_default_species.test.js`(기대값), `docs/{INTRO_STORYBOARD,INTRO3D,DECISIONS_20261230,CHARACTER_BIBLE,playtest/FIXES}.md`(기록은 지우지 말고 "12-31 낮 B안 → 1-01 취소·A안(버섯)으로 통일" 한 줄 추가; CHARACTER_BIBLE §2.5 판정란과 §3 T4 도 갱신), `briefs/INTRO3_common.md`(확정 사항 정정), 복제 파일(`text_resolved.json`·`text_diet*.json`·`data/rd/captions_*`·도감·자막 훅·`tools/slop4/edits.json` 허용목록).
3. **인트로 영상 자산은 건드리지 않는다**(`assets/intro3d`·`tools/intro3d` 는 다음 작업 INTRO4C 가 다룬다). 다만 `assets/intro3d/SCENARIO.md` 와 `docs/INTRO3D.md` 의 도착 바닥 서술(C8, `carpet_red`)에는 "**1-01 주인님 지시로 버섯 갓 바닥(capfloor)으로 통일 — INTRO4C 에서 반영**" 주석만 단다.
4. 슬롭 린트(`--fail-on error --baseline data/slop_baseline.json`)·`v2_content_check`·`npm test`·`smoke_sw1`·`c1`(한 번에 하나씩 `nice`). 컷신 캡처 `out/fx81/intro_scene2_{pc,touch}.png`(1280·844)를 Read 로 열어 줄바꿈·잘림 확인. `FIXES.md` `## FX81` 기록. 최종 응답 5줄 이내.
