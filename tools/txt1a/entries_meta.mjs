// 보존 목록(모범)과 삭제 뒤 UI 가 빈 플레이버를 처리해야 하는 지점.
export const KEEP_EXEMPLARS = [
  { key: 'data/flavor.json#intro.scenes[0].lines[0..1]', text: '토요일 밤이었다. 트립 캔디는 한 알만 먹기로 했다. / 세 알째에 룰렛 소리가 났다.', why: '리뷰 §3 모범 — 원문 그대로' },
  { key: 'data/v2/events.json#EV_coin_well.text[2]', text: '표지판: 『한 번에 하나씩. 환불 없음. 익사도 소원으로 칩니다.』', why: '리뷰 §3 모범' },
  { key: 'data/flavor.json#shop.greet[0]', text: '어서 와. 팔이 여덟이라 여덟 명까지는 동시에 응대해. 지금은 너 하나니까 전부 네 거야.', why: '리뷰 §3 모범' },
  { key: 'data/v2/events.json#EV_gacha_machine.choices[2].resultText', text: '기계 안의 코인들이 유리에 몸을 붙이고 이쪽을 본다. 하나는 눈이 마주치자 돌아눕는다.', why: '리뷰 §3 모범' },
  { key: 'data/flavor.json#rest.enter[1]', text: '여기서는 코인을 던지지 않아도 된다. 손이 가끔 혼자 움직인다.', why: '리뷰 §3 모범' },
  { key: 'data/v2/items.json#ITM_heal_jelly.flavor', text: '삼키는 젤리다. 상처에는 안 닿는데 낫는다. 딸기 맛이라 아무도 안 묻는다.', why: '리뷰 §3 모범' },
  { key: 'data/v2/relics.json#REL_mojo_jar.flavor', text: '단지 안에 코인이 가득하다. 뚜껑을 열면 손이 먼저 들어간다.', why: 'VOICE §5 관찰' },
  { key: 'data/v2/relics.json#REL_bust_battery.flavor', text: '망한 에너지를 모아 둔다. 망할수록 충전된다. 설계자가 걱정된다.', why: 'VOICE §5 불평' },
  { key: 'data/bosses.json#BOSS_slime_croupier.lines.death', text: '…퇴근해도 되죠? 칩은 두고 갈게요.', why: 'VOICE §5 대사' },
  { key: 'data/v2/coins.json#CUR_lead_slug.flavor', text: '무겁다. 던지면 바닥에 박힌다. 박힌 채로 정산된다.', why: 'VOICE §6 후 예시' },
  { key: 'data/flavor.json#ending.victory.lines[4]', text: '운은 확률이 아니라 태도였다.', why: '슬로건 — 글림 대사와 엔딩 두 곳에만 남긴다(상점 leave[7] 은 삭제)' },
  { key: 'data/flavor.json#actBridge.ACT_3', text: '깨진 유리에 쪽지가 끼어 있다. “딜러 둘이 그만뒀어. 자리 났는데 지원할래? — 하우스”', why: '사실 + 캐릭터 말투 — 서사 §7 의 본보기' },
];

export const UI_NEEDS = [
  { where: 'src/client/scenes/coindetail.js:159', what: 'coin.flavor 가 없으면 286px 줄을 비운다(이미 if 로 보호). 빈 공간이 어색하면 면 설명 블록을 아래로 당긴다', count: '코인 flavor 삭제 48' },
  { where: 'src/client/scenes/relicview.js:78 · scenes/shop.js:299,303 · scenes/codex.js:177,188', what: 'relic/item flavor 없음 → 줄 생략(이미 if 보호). 상점 상세는 text 만 남는다', count: '유물 32 · 소모품 5' },
  { where: 'src/client/scenes/codex.js:214-221 (로어 탭)', what: '일반 적 로어 삭제 27 → "기록이 없어요"(L216) 폴백이 뜬다. 적은 quote 만 남으므로 "쓰러질 때" 줄과 quote 를 로어 탭 상단으로 올리는 편이 낫다', count: '적 로어 27 + quote 삭제 3' },
  { where: 'src/client/scenes/codex.js:218-219 (적 info 탭)', what: 'enemies.flavor 삭제 5(EN_cap_dancer·EN_mirror_cactus·EN_fractal_lizard·EL_gloop_mother·EL_choir_master) → mechanic 만 표시. 빈 줄 처리 확인', count: '5' },
  { where: 'src/client/scenes/reward.js:34,62,137 (sub = flavor)', what: 'reward.coin 전부 삭제 → sub 가 항상 "" (COIN_BUNDLE_LINE 제외). pick() 이 빈 배열에서 undefined 를 내지 않게 가드', count: '8' },
  { where: 'src/client/scenes/rest.js:147,172,247 (flavor 타이핑)', what: 'rest.enter 3개·heal 2개·upgrade 3개·merge 2개만 남는다. 배열이 비지 않으니 변경 없음. 삭제된 index 를 참조하는 테스트 픽스처 확인', count: '22' },
  { where: 'src/client/scenes/shop.js:360 (문어 대사 pick)', what: '카테고리별 3~5줄 남음(greet 4·browse 5·buy 4·poor 4·remove 5·upgrade 4·merge 3·reforge 4·leave 3·discount 2). pick 인덱스 범위만 확인', count: '38' },
  { where: 'src/client/scenes/event.js (resultText 표시)', what: 'EV_mirror_booth.choices[1].resultText 삭제 → 결과 패널에 칩만. resultText 가 빈 문자열일 때 "변화 없음/아무 일도 없었어요"(L262) 가 뜨지 않게 분기(결과 칩이 있으면 본문 생략)', count: '1' },
  { where: 'src/client/scenes/event.js (text[] 삭제)', what: '본문 2줄 이벤트가 늘어난다(13종). 본문 영역 높이가 줄어들면 선택지 패널을 위로 당기지 말고 여백 유지(일러스트 자리)', count: '본문 줄 삭제 9' },
  { where: 'src/client/explain/* · tutorial/run_coach.js', what: 'RUN 카드 5장 삭제 → RUN_KEYS 빈 배열이면 startCoach 가 null 을 돌려주므로 씬 코드는 그대로. test/client/explain*·coach 테스트 픽스처 갱신', count: '5' },
  { where: 'src/client/scenes/hub.js:19 (loreTips 필터)', what: 'loreTips 재작성 3줄이 필터(가장자리|트립|칩|모조|콜|행운)를 통과하게 됐는지 확인', count: '3' },
  { where: 'src/client/story.js:26-33 endingBeats', what: 'epilogue lines[1..] 삭제는 표시에 영향 없음(lines[0] 만 사용). 배열 길이를 보는 테스트 확인', count: '4' },
  { where: 'data/flavor.json (미사용 배열)', what: 'reward.gold/skip/relic/item·badTrip·edge·victory·defeat 통째 삭제 → DATA_SCHEMA·content.js 검증이 필수 키로 보는지 확인 후 삭제', count: '8 배열' },
  { where: 'src/client/battle/v2/session.js:98 bossIntro', what: 'ctx.raw.bosses(v1 파일) → ctx.raw2.bosses(v2) 로 바꾸면 lines.edge "잭팟?" 이 자연히 맞는다', count: '1' },
];
