# INTRO2 시나리오 — 샷별 연기 지시서(손의 좌우 정의)

> 정본 순서: 이 문서(연기·좌우) → `timeline.json`(`hands[]`·`shots[].hands`·손 트랙) → `scene/rig.js`·`hand.js`(메시·관절) → 카메라.
> 넷이 같은 좌우 정의를 쓰는지 `tools/intro3d/test/handedness.test.mjs` 가 검사한다: 아래 「기계 검사 블록」이 `timeline.json shots[].hands` 와 글자 그대로 같아야 하고, 렌더 카메라로 투영한 실제 손(매 프레임)이 그 값을 만족해야 한다.

## 0. 인물과 좌우 정의
- 주인공은 **오른손잡이**(가정 — 브리프 기본값). 책상(방 왼쪽 벽, x −1.6…−1.02)을 **−x 방향으로 보고** 의자(x −0.66, z −0.95)에 앉는다. 사람의 오른쪽 = 월드 **−z**, 왼쪽 = **+z**. 어깨: 오른쪽 (−0.74, 1.04, −1.16), 왼쪽 (−0.74, 1.04, −0.78)(앉은 키 기준, 어깨너비 0.38 m).
- **오른손 R**(`timeline.hands[0]`, `handedness: "right"`) — 주로 쓰는 손. 젓가락·캔디를 집는다. S1 에 보이는 젓가락(컵라면 앞쪽 — 뚜껑을 벗긴 열린 테 위에 가로로 걸쳐 둠, 굵은 손잡이 끝이 사람 오른쪽 −z, 가는 끝이 왼쪽 +z)도 이 손이 내려놓은 방향으로 맞춘다. S3 에서 녹는 손.
- **왼손 L**(`hands[1]`, `handedness: "left"`) — 받치는 손. S2 에서 컵라면 앞(사람 쪽) 책상을 손바닥을 아래로 해 가볍게 짚고 있다(움직이지 않음, 손가락 끝·엄지 끝이 책상에 닿음 — 손·충돌 캡슐 최저점 책상 위 0.2 mm, `hands[1].restOn`). S1 은 사람 없음, S3·S4 는 화면 밖(무릎 위).
- 손 로컬 좌표(양손 공통): +Y 손가락, +Z 손등, X = Y × Z. 오른손은 +X 가 새끼 쪽, 왼손은 +X 가 엄지 쪽. 왼손은 미러 변환이 아니라 **같은 해부 상수를 반대 측에 놓아** 만든다(`rig.js`, 테스트로 det +1·감김 바깥·부피 같음 고정).
- 판별 기준(테스트): 손등이 위인 오른손을 위에서 내려다보면(손가락이 화면 위쪽) **엄지는 화면 왼쪽**, 손바닥을 마주 보면 **오른쪽**. 왼손은 반대.
  > [가정] 브리프 문구 「오른손 손바닥을 내려다본 시점에서 엄지는 왼쪽」은 "손바닥이 아래(손등이 위)인 오른손을 위에서 내려다본 시점"으로 읽었다 — 손바닥 자체를 마주 보면 오른손 엄지는 오른쪽에 온다. 두 경우를 모두 테스트한다.

## 1. 샷별 연기
| 샷 | 프레임 | 카메라 | 오른손 R | 왼손 L |
|---|---|---|---|---|
| S1 방 | 0–119 | 방 입구 하이앵글 → 책상으로 푸시인 | 화면 밖(빈 의자). 컵라면 위 젓가락 = R 이 놓아 둔 흔적(손잡이 끝이 사람 오른쪽) | 화면 밖 |
| S2 손 | 120–209 | **사람 왼쪽 어깨 너머**(−0.62, 1.36, −0.74)에서 책상 위 캔디를 내려다봄(세로 시야 38°, 핸드헬드). 오른쪽 어깨는 화면 오른쪽 밖 | 팔(소매)은 **화면 오른쪽**에서 들어오고 손은 화면 가운데~오른쪽(손바닥 중심 x 0.45–0.80). 엄지·검지 쪽(요측)이 카메라를 향해 집는 손가락이 보인다. 120–130 손을 반쯤 펴고 봉지 앞에서 캔디 쪽으로(손등이 카메라, **엄지 화면 왼쪽**) → 131–175 손가락을 벌려 앰버 캔디 위로, 158 엄지·검지 지문으로 집음(다른 세 손가락은 말아 책상에서 띄움), 들어 올림(손등 카메라, **엄지 화면 아래** — 몸 쪽) → 176–199 손목을 뒤집기 시작(회내 62° → 회외 −40°, 손바닥이 카메라 쪽, 엄지 아래) → 200–209 캔디를 입 쪽으로(손바닥 카메라 쪽, **엄지 화면 오른쪽**) | **화면 왼쪽 아래 구석**(손바닥 중심 x 0.00–0.15), 팔은 **화면 왼쪽 아래 밖**에서. 손등이 위(카메라 쪽), 손가락은 화면 위쪽(책상 안쪽)으로 조금 벌려 두고 **엄지는 화면 오른쪽**(왼손 손등을 위에서 본 모습). 정지(떨림 0) |
| S3 환각 | 210–359(손은 361 까지 화면 안, 383 에 화면 아래로 빠짐) | 1인칭(눈 높이 1.24). 컷 | **화면 오른쪽(x 0.55–0.75)**, 팔은 **화면 오른쪽 아래**에서(어깨 = 눈 오른쪽 0.17·아래 0.22). 손등이 위·조금 카메라 쪽, 손가락은 화면 왼쪽(앞·왼쪽 대각선)으로 펴고 벌림, **엄지는 화면 아래쪽(몸 쪽)**. 눈앞에 손을 들어 손등을 본다 → 226 손끝부터 녹음 → 366 녹아내림 끝, 손이 화면 아래로 떨어져 나감 | 화면 밖 |
| S4 평면화 | 360–449 | 몸을 떠나 천장 쪽으로, 원근 → 직교 | (384 부터 숨김) | 화면 밖 |

### 관절·접촉 연기 규칙
- 손목: 굴곡 ≤ 70°·신전 ≤ 60°·척측 ≤ 35°·요측 ≤ 20°(동시에는 타원 원뿔 안), 전완 회내·회외 ≤ 85°, 팔꿈치 5–145°, 팔 길이(위팔 0.29 + 전완 0.25 m)를 넘는 도달 금지 — `schema.md §4.3`. 매 프레임 `rig_check.mjs` 가 렌더 행렬에서 다시 잰다.
- 집기(158): 엄지·검지 지문이 캔디(반지름 8.5 mm)에 **닿는다**(침투 0–0.3 mm), 다른 손가락은 캔디·책상에서 떨어져 있다(`pinch_world_solve.mjs` 로 푼 포즈). 집기 정렬은 손목 목표를 옮겨 IK 로 다시 푼다(팔이 같이 움직인다 — 팝 없음). 들어 올린 뒤(166→190)는 엄지·검지는 그대로, 나머지 세 손가락만 풀린다(`hold` 포즈).

## 2. 기계 검사 블록
`timeline.json shots[].hands` 와 같아야 한다. 필드: palmX = 손바닥 중심의 화면 x 비율 범위, thumb = 손바닥 중심 → 엄지 MCP 의 화면 방향(상하좌우 중 큰 쪽), dorsalToCamera = 손등 법선이 카메라를 향함, armFrom = 팔꿈치의 화면 위치(bottom = 화면 아래 밖, left/right = 손바닥보다 왼쪽/오른쪽), from/until = 이 구간만 검사(손을 뒤집는 단계·화면 밖으로 나가는 구간).
```json
{
  "S1_room": [],
  "S2_hand": [
    {"hand": "R", "from": 120, "until": 130, "palmX": [0.45, 0.8], "thumb": "left", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 131, "until": 175, "palmX": [0.45, 0.8], "thumb": "down", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 176, "until": 199, "palmX": [0.45, 0.8], "thumb": "down", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "R", "from": 200, "until": 209, "palmX": [0.45, 0.8], "thumb": "right", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "L", "palmX": [0.0, 0.15], "thumb": "right", "dorsalToCamera": true, "armFrom": "bottom-left"}
  ],
  "S3_melt": [
    {"hand": "R", "palmX": [0.55, 0.75], "thumb": "down", "dorsalToCamera": true, "armFrom": "bottom-right", "until": 361}
  ],
  "S4_flatten": []
}
```


## 3. INTRO3 컷 C1–C4(전체 인트로 0–629, INTRO3B 2026-12-31) — 연기·좌우
> 정본: `timeline.json cuts[]`(c1–c4) + `c1.`–`c4.` 트랙 → `scene/cuts.js resolveTimeline`(해석본). 수치는 `tools/intro3d/intro3b_build.mjs` 가 만든다(손편집 금지). 보이지 않는 앉은 사람의 틀·머리·입 = `scene/body.js`.

| 컷 | 프레임 | 카메라 | 오른손 R | 왼손 L |
|---|---|---|---|---|
| C1 방 | 0–179 | 방 입구 하이앵글 푸시인(스파이크 S1 키 0·60·119 → 0·90·179) | 화면 밖 | 화면 밖 |
| C2 책상 | 180–329 | 책상 앞 모서리 바깥(16 cm 위) −z 횡이동 → 끝 팬으로 캔디 | 화면 밖 | 화면 밖 |
| C3a 앰버 | 330–401 | 사람 **왼쪽 어깨 너머**, 스파이크 S2 보다 6 cm 낮고 더 내려다봄(입이 화면 위 밖) | 팔은 **화면 오른쪽**에서. 330–380 손등 카메라·엄지 아래, 368 엄지·검지 지문으로 앰버 집기, 381–397 손바닥을 뒤집어(엄지 아래 → 오른쪽) 입 쪽으로, 398–401 화면 위로 빠짐 | **화면 왼쪽 아래**(손바닥 x 0.09–0.15), 손등 위, 엄지 화면 오른쪽, 팔은 왼쪽 아래 밖에서, 책상 짚고 정지 |
| C3b 마젠타 | 402–455 | 같음(점프컷) | 402 손이 다시 들어와(손등·엄지 아래) 428 마젠타 집기 → 438–449 손바닥 뒤집기 → 450–455 화면 위로 | 같음 |
| C3c 시안 | 456–509 | 같음(점프컷) | 463–491 손등 카메라·엄지 왼쪽~아래(경계 45° 부근이라 번갈아 읽힘), 480 시안 집기(봉지 입구 밖 맨 책상) → 492–500 뒤집으며 입으로 → 502–509 화면 위로 | 같음 |
| C4 1인칭 | 510–629 | **의자 자리 눈**(1.24 m). 510–545 앞(아래 18°)을 봄, 깜빡임 뒤 책상 봉지, 582–625 봉지를 쥔 채 의자를 오른쪽으로 121° 돌려 창(마키) 정면 | 510–534 화면 오른쪽 아래에서 시안을 입으로(손바닥 쪽이 얼굴, 엄지 아래) → 538 화면 아래로(먹음) → 553–561 깜빡임 → 564–582 봉지 윗변을 엄지 물갈퀴로 쥠(손등 위, 엄지 왼쪽) → 594–614 고개가 창으로 도는 동안 손·봉지는 화면 아래 밖(600 쥔 구김 봉지로 교체) → 615–629 히어로(손등 위, 엄지 아래, 팔 오른쪽 아래) | 화면 밖 |

### 관절·접촉 연기 규칙(INTRO3 추가)
- 집기 세 번: 앰버 = 스파이크 S2 f158 자세, 마젠타·시안 = `candy_pinch.js`(INTRO3A 풀이, 시안은 INTRO3B 에서 맨 책상으로 옮겨 다시 풂). 엄지·검지 지문 ↔ 캔디 0.1–0.3 mm, 들어 올린 뒤엔 엄지·검지는 그대로 두고 나머지 세 손가락만 풀린 `hold_b`·`hold_c`.
- 입: 보이지 않는 머리 타원체(`body.js`)를 손·팔·쥔 봉지가 뚫지 않음(collision_check ⑥). 1인칭에서 화면 안 손은 카메라 ≥ 0.12 m(rig_check) — 입술 직전 4.5–6 cm 에서 캔디는 화면 아래로 나가고 그 뒤에 숨긴다(538).
- 봉지: 582 에 책상 봉지의 들린 윗변(책상 위 ≈ 3 cm)을 엄지 물갈퀴에 끼워(`intro3b_grab_solve.mjs`) `bag.grab` 으로 손에 강체로 붙임 → 화면 밖(600)에서 `bag.held` 구김 봉지로 교체 → 끝(629)까지 오른손이 쥠(C5 로 넘김).

### 기계 검사 블록(INTRO3)
`timeline.json` 해석본(`resolveTimeline`)의 C1–C4 `shots[].hands` 와 같아야 한다(`tools/intro3d/test/intro3b.test.mjs`).
```json
{
  "C1_room": [],
  "C2_desk": [],
  "C3a_amber": [
    {"hand": "R", "from": 330, "until": 380, "palmX": [0.42, 0.75], "thumb": "down", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 381, "until": 390, "palmX": [0.42, 0.65], "thumb": "down", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "R", "from": 391, "until": 397, "palmX": [0.45, 0.65], "thumb": "right", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "L", "palmX": [0.12, 0.3], "thumb": "right", "dorsalToCamera": true, "armFrom": "bottom-left"}
  ],
  "C3b_magenta": [
    {"hand": "R", "from": 402, "until": 437, "palmX": [0.5, 0.7], "thumb": "down", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 438, "until": 446, "palmX": [0.45, 0.65], "thumb": "down", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "R", "from": 447, "until": 449, "palmX": [0.45, 0.6], "thumb": "right", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "L", "palmX": [0.12, 0.3], "thumb": "right", "dorsalToCamera": true, "armFrom": "bottom-left"}
  ],
  "C3c_cyan": [
    {"hand": "R", "from": 463, "until": 477, "palmX": [0.65, 0.85], "thumb": "left", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 478, "until": 484, "palmX": [0.65, 0.85], "thumb": "down", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 485, "until": 491, "palmX": [0.62, 0.82], "thumb": "left", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 492, "until": 500, "palmX": [0.45, 0.72], "thumb": "down", "dorsalToCamera": false, "armFrom": "right"},
    {"hand": "L", "palmX": [0.12, 0.3], "thumb": "right", "dorsalToCamera": true, "armFrom": "bottom-left"}
  ],
  "C4_pov": [
    {"hand": "R", "from": 510, "until": 534, "palmX": [0.55, 0.75], "thumb": "down", "dorsalToCamera": false, "armFrom": "bottom-right"},
    {"hand": "R", "from": 541, "until": 545, "palmX": [0.55, 0.75], "thumb": "down", "dorsalToCamera": false, "armFrom": "bottom-right"},
    {"hand": "R", "from": 564, "until": 569, "palmX": [0.6, 0.75], "thumb": "down", "dorsalToCamera": true, "armFrom": "bottom-right"},
    {"hand": "R", "from": 572, "until": 587, "palmX": [0.55, 0.72], "thumb": "left", "dorsalToCamera": true, "armFrom": "right"},
    {"hand": "R", "from": 615, "until": 629, "palmX": [0.6, 0.8], "thumb": "down", "dorsalToCamera": true, "armFrom": "bottom-right"}
  ]
}
```
