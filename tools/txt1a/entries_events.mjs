// data/v2/events.json — 32종(공용 13 + 막 전용 12 + 저주 7). 본문 구조 다양화·결과문 꼬리 삭제·선택지 정보 정확.
const E = 'data/v2/events.json#';
export const EVENTS = [
  // ── 소원 우물: 장소 → 표지판 ──
  [E + 'EV_coin_well.text[1]', 'delete', null, ['abstract', 'philo'], '리뷰 §1 예시("잃는 건 가능성")'],
  [E + 'EV_coin_well.text[2]', 'keep', null, [], '모범(리뷰 §3) — 원문 보존'],
  [E + 'EV_coin_well.choices[0].resultText', 'trim', '코인이 가라앉으며 ‘퐁’ 하고 별빛 조각이 떠오른다.', ['punchline'], '팻말 농담 삭제'],
  [E + 'EV_coin_well.choices[1].chance.resultText', 'trim', '물이 거꾸로 솟구치더니 네 손에 무언가 쥐여 준다.', ['overhelp', 'punchline'], '"앞면!"은 UI 가 표시, "아마 그 소원은 아니었겠지만" 삭제'],
  [E + 'EV_coin_well.choices[1].chance.elseText', 'trim', '우물이 네 소원을 되던졌다. 이마에 맞았다.', ['punchline'], '"소원은 생각보다 단단하다" 삭제'],
  // ── 길거리 플리퍼: 대사로 시작 ──
  [E + 'EV_street_flipper.text[0]', 'rewrite', '“앞이냐 뒤냐. 30 걸고 맞히면 세 배야. 틀리면 내가 가져.”', ['template3'], '구조 다양화: 대사 시작'],
  [E + 'EV_street_flipper.text[1]', 'rewrite', '눈이 세 개인 외계인이 길모퉁이에서 코인을 튕기고 있다. 세 눈이 각각 다른 곳을 본다.', ['template3'], '구조 다양화: 인물 묘사는 두 번째로'],
  [E + 'EV_street_flipper.text[2]', 'delete', null, ['surreal'], '"네 대답을 기다리느라 떨어지지 않는다" 불필요 초현실'],
  [E + 'EV_street_flipper.choices[0].label', 'rewrite', '30 걸기 (50%: +90 / 50%: 30 잃음)', [], '효과는 gold −30 선지불 뒤 50% 로 +90(events.json L90-103). "실패: 0" 은 손실 30 을 숨긴다'],
  [E + 'EV_street_flipper.choices[0].chance.elseText', 'trim', '외계인이 코인을 삼키고 트림을 한다.', ['punchline'], '"네 별빛 냄새" 삭제'],
  [E + 'EV_street_flipper.choices[2].resultText', 'trim', '“운 탓은 하지 마. 던져 보지도 않았잖아.” 세 번째 눈만 이쪽을 본다.', [], '서술 접두 삭제'],
  // ── 버섯 찻집: 평범한 가게(기괴 제거) ──
  [E + 'EV_mushroom_tea_house.text[0]', 'rewrite', '“한 잔은 몸을 고치고, 한 잔은 몸을 바꾸지. 뭘 드릴까.”', ['template3'], '구조 다양화: 주인 대사로 시작'],
  [E + 'EV_mushroom_tea_house.text[1]', 'rewrite', '녹아내리는 버섯 갓 아래 찻집. 주인은 포자를 티백처럼 우려낸다.', ['template3'], '장소 묘사를 두 번째로'],
  [E + 'EV_mushroom_tea_house.text[2]', 'delete', null, ['joke-explain', 'surreal'], '"가격이 흘러내렸다" 농담 해설 — 평범한 찻집으로 대비'],
  [E + 'EV_mushroom_tea_house.choices[0].resultText', 'trim', '버섯 맛. 기분 좋게 멍해진다.', ['punchline'], '"멍한 시간도 회복으로" 삭제'],
  [E + 'EV_mushroom_tea_house.choices[1].resultText', 'trim', '몸이 묵직해진다. 찻잔 바닥에 작은 글씨. ‘공짜 체력은 없음’.', ['rule-dup'], '효과 서술 중복 삭제'],
  // ── 길 잃은 관광객: 인물 → 대사(기괴 없음) ──
  [E + 'EV_lost_tourist.text[2]', 'delete', null, ['surreal', 'philo'], '"이미 네 것처럼 느껴진다/네가 둘 비친다" — 평범한 인물로 대비'],
  [E + 'EV_lost_tourist.choices[1].resultText', 'trim', '관광객이 팁을 준다. 네가 가르쳐 준 길은 틀렸다.', ['philo'], '"모든 길은 하우스로 통한다" 명언형 삭제'],
  [E + 'EV_lost_tourist.choices[2].resultText', 'trim', '버스는 아직 안 왔다.', ['punchline'], '한 문장'],
  // ── 거울 부스: 규칙 안내형 ──
  [E + 'EV_mirror_booth.text[0]', 'rewrite', '거울 부스. 코인을 넣으면 앞면과 뒷면이 자리를 바꿔 나온다.', ['anthropo'], '"자기 반대편을 만나고" → 규칙을 바로'],
  [E + 'EV_mirror_booth.text[1]', 'trim', '“앞면이 뒷면을 보면 둘 다 부끄러워하지. 그 틈에 바꿔치기하는 거야.”', ['surreal'], '"네 목소리를 거꾸로 튼 것 같다" 삭제'],
  [E + 'EV_mirror_booth.choices[0].resultText', 'info-only', '앞면과 뒷면이 바뀌었다. 확률은 그대로다.', ['anthropo'], '"그림자와 악수·억울한 얼굴" 삭제'],
  [E + 'EV_mirror_booth.choices[1].resultText', 'delete', null, ['rule-dup'], '강화 결과는 결과 칩이 보여 준다'],
  [E + 'EV_mirror_booth.choices[2].resultText', 'trim', '거울 속의 너는 오른손의 코인을 왼손에 들고 있다.', ['surreal'], '"하나가 더 바뀌었는데 찾아지지 않는다" 삭제'],
  // ── 자판기 외계인: 사물 → 표지판 → 관찰 ──
  [E + 'EV_vending_alien.text[0]', 'trim', '자판기처럼 생긴 외계인. 투입구가 눈을 깜빡인다.', ['paradox'], '"혹은 외계인처럼 생긴 자판기" 역설 삭제'],
  [E + 'EV_vending_alien.text[2]', 'keep', null, [], '관찰(손으로 덧쓴 글자) — 구체'],
  [E + 'EV_vending_alien.choices[1].chance.resultText', 'trim', '덜컹. 하나가 떨어진다. 자판기는 아무 말이 없다.', ['joke-explain'], '"아무 말이 없는 게 더 무섭다" 해설 삭제'],
  [E + 'EV_vending_alien.choices[1].chance.elseText', 'trim', '자판기가 천천히 일어선다. 표지판에 진심이라고 써 있었다.', [], '"머리가 핑 돈다" 삭제(불씨 효과는 칩이 표시)'],
  [E + 'EV_vending_alien.choices[2].resultText', 'trim', '투입구가 깜빡이기를 멈춘다.', ['anthropo'], '"동전 소리가 그리운 모양" 삭제'],
  // ── 면의 대장간 ──
  [E + 'EV_forge_of_faces.text[1]', 'rewrite', '“한 면만 골라. 반대쪽은 다음에.”', ['philo', 'anthropo'], '"양면을 다 보려는 자는…" 가짜 철학 + 망치 끄덕임 삭제'],
  [E + 'EV_forge_of_faces.choices[0].resultText', 'trim', '땅. 망치 한 번. 코인의 한 면이 빛난다.', ['anthropo'], '"반대 면은 다음 차례를 기다린다" 삭제'],
  [E + 'EV_forge_of_faces.choices[1].resultText', 'trim', '두 코인이 하나로 녹아든다.', ['punchline'], '"코인만 안다" 삭제'],
  [E + 'EV_forge_of_faces.choices[2].resultText', 'trim', '불이 따뜻하다. 대장장이가 한숨을 쉬며 망치를 내려놓는다. 오늘 손님 셋이 다 구경만 했다.', ['justify'], '"그게 제일 현명한 선택이지" 삭제'],
  // ── 전당포: 평범한 가게 ──
  [E + 'EV_pawn_shop.text[0]', 'trim', '전당포. 유리창 너머에 누군가의 코인, 누군가의 유물이 진열돼 있다.', ['abstract'], '"행운·청춘" 추상 삭제'],
  [E + 'EV_pawn_shop.choices[0].resultText', 'trim', '주인이 유물을 유리창 안에 걸고 가격표에 네 이름을 작게 적는다. 대개 하우스가 먼저 사 간다.', [], '중간 문장 삭제'],
  // ── 타로 민달팽이 ──
  [E + 'EV_tarot_slug.text[0]', 'rewrite', '“미래를 보고 싶어? 아니면 미래가 널 좋아하게 만들고 싶어?”', ['template3'], '구조 다양화: 질문 대사로 시작'],
  [E + 'EV_tarot_slug.text[1]', 'rewrite', '민달팽이가 점액으로 카드를 펼친다. 카드가 전부 코인 그림이다. 앞면 아니면 뒷면.', ['template3'], '인물 묘사를 두 번째로'],
  [E + 'EV_tarot_slug.text[2]', 'delete', null, ['joke-explain'], '"느리지만 질문은 빠르다" 해설'],
  [E + 'EV_tarot_slug.choices[0].resultText', 'trim', '민달팽이가 네 눈에 점액을 바른다. 마르면 앞면이 조금 더 자주 온다.', ['punchline'], '"보고 싶지 않은 것도" 삭제'],
  [E + 'EV_tarot_slug.choices[2].resultText', 'trim', '등에 날개가 돋는다. 인분이 떨어진다.', ['philo'], '"나방이 왜 불에 뛰어드는지" 삭제'],
  // ── 터짐의 기억 ──
  [E + 'EV_bad_trip_memory.text[2]', 'delete', null, ['philo', 'metaphor'], '"기억은 물건을 돌려준다. 이자를 붙여서" 의미심장 꼬리'],
  [E + 'EV_bad_trip_memory.choices[0].resultText', 'trim', '손이 차갑다. 손에 뭔가 쥐여 있다.', ['punchline'], '"그날 밤의 네가 웃는 것 같다" 삭제'],
  [E + 'EV_bad_trip_memory.choices[2].resultText', 'trim', '눈을 뜨니 바닥에 별빛 조각이 흩어져 있다.', ['punchline'], '"미안하다고 놓고 간 것 같다" 삭제'],
  // ── 코인 수집가(3문장 구조 허용 1/3) ──
  [E + 'EV_coin_collector.text[2]', 'keep', null, [], '구체 행동("도망쳐") — 3문장 구조 허용분'],
  [E + 'EV_coin_collector.choices[2].resultText', 'trim', '수집가가 네 주머니 쪽으로 손을 뻗다 만다.', ['punchline'], '"가격이 오를지도" 삭제'],
  // ── 선 정원: 규칙 대사 ──
  [E + 'EV_zen_garden.text[1]', 'rewrite', '수도승 외계인이 갈퀴를 들고 말한다. “한 장 덜 쥐면 덜 터진다네.”', ['philo'], '"던지지 않으면 떨어지지 않지" 가짜 철학 → 선택지 규칙(뽑기 −1·터짐 1칸↓)을 대사로'],
  [E + 'EV_zen_garden.choices[0].resultText', 'info-only', '턴마다 뽑는 코인이 한 장 줄고, 터질 확률이 한 칸 낮아졌다.', ['abstract'], '"마음은 어딘지 허전하다" 삭제'],
  [E + 'EV_zen_garden.choices[1].resultText', 'trim', '모래가 따뜻하다. 수도승이 갈퀴로 네 주변에 동그라미를 친다.', ['philo'], '"세상이 코인 한 장 크기로" 삭제'],
  [E + 'EV_zen_garden.choices[2].chance.resultText', 'trim', '모래 밑에서 별빛 조각이 나온다. 수도승이 하늘을 본다.', ['punchline'], '"입꼬리" 삭제'],
  [E + 'EV_zen_garden.choices[2].chance.elseText', 'trim', '갈퀴가 발등을 찍는다. 수도승이 눈을 감은 채 “그것도 가르침”이라고 한다.', ['joke-explain'], '"가르침이 잘 안 들어온다" 해설 삭제'],
  // ── 가챠 기계: 사물 → 표지판(정보) ──
  [E + 'EV_gacha_machine.text[0]', 'trim', '거대한 가챠 기계. 캡슐 안의 코인이 네 쪽을 본다.', ['template3'], '리뷰 §1 정형 3문장 → 2문장'],
  [E + 'EV_gacha_machine.text[1]', 'rewrite', '『60 — 한 번. 희귀 확률 15%. 확률은 하우스가 검수했습니다.』', ['stale-term'], '"전설 15%" vs 선택지 "희귀 코인 15%" 불일치(리뷰 §4-3) → 희귀로 통일'],
  [E + 'EV_gacha_machine.text[2]', 'delete', null, ['joke-explain'], '리뷰 §1 예시("검수했다는 말이 가장 무섭다")'],
  [E + 'EV_gacha_machine.choices[0].chance.elseText', 'trim', '캡슐이 굴러 나온다. 평범한 색.', ['paradox'], '"코인 한 장은 코인 한 장" 삭제'],
  [E + 'EV_gacha_machine.choices[2].resultText', 'keep', null, [], '모범(리뷰 §3) — 원문 보존'],
  // ── 녹는 시계: 사물 둘 ──
  [E + 'EV_melting_clock.choices[0].resultText', 'trim', '캔디 두 알을 주머니에 넣는다.', ['punchline'], '시계 처진 농담 삭제'],
  [E + 'EV_melting_clock.choices[2].resultText', 'trim', '조금 전의 네가 조금 덜 다친 채로 돌아온다.', ['anthropo'], '시계 대사 삭제'],
  // ── 포자 구름: 장소 한 줄 ──
  [E + 'EV_spore_cloud.text[1]', 'delete', null, ['overhelp'], '"들이마셔야 안다" — 선택지가 결과를 적어 둠'],
  [E + 'EV_spore_cloud.choices[0].resultText', 'trim', '폐가 녹는 느낌이 든다. 벌레 한 마리가 네 코인 사이로 기어들자 양면이 다 빛난다.', ['punchline'], '"눈을 떴는지 감았는지" 삭제'],
  [E + 'EV_spore_cloud.choices[1].chance.resultText', 'trim', '숨을 참은 채 구름을 뚫었다. 어깨에 벌레가 한 마리 붙어 왔다.', ['punchline'], '"떼기엔 너무 반짝여서" 삭제'],
  [E + 'EV_spore_cloud.choices[2].resultText', 'trim', '먼 길을 돈다. 뒤에서 구름이 재채기를 한다.', ['anthropo'], '포자가 쫓아와 주저앉는 장면 삭제'],
  // ── 달 웅덩이: 장소 → 사물 ──
  [E + 'EV_moon_pool.text[1]', 'trim', '웅덩이 가장자리에 누가 벗어 둔 코인 한 장.', ['surreal', 'punchline'], '"달이 데려갔다" 의미심장 꼬리 삭제'],
  [E + 'EV_moon_pool.choices[0].resultText', 'trim', '몸이 가볍다. 코인이 손에서 자꾸 뒷면으로 미끄러진다.', [], '달 묘사 삭제'],
  [E + 'EV_moon_pool.choices[1].resultText', 'trim', '코인이 달빛에 녹아 사라진다.', ['punchline'], '"몇 걸음 걷고 나서야" 삭제'],
  [E + 'EV_moon_pool.choices[2].resultText', 'trim', '발가락이 조금 빛난다. 며칠 간다고 한다.', [], '꼬리 삭제'],
  // ── 해파리 결혼식: 장면 → 표지판 → 상황(보존) ──
  [E + 'EV_jelly_wedding.choices[1].resultText', 'trim', '신랑 신부가 직접 받으러 온다. 케이크는 무사하다.', [], '난투극 서술 삭제'],
  [E + 'EV_jelly_wedding.choices[2].chance.resultText', 'trim', '하객들이 환호한다. 누군가 네 주머니에 젤리를 넣어 준다.', [], '꼬리 삭제'],
  // ── 신기루 시장(3문장 구조 허용 2/3) ──
  [E + 'EV_mirage_market.choices[0].resultText', 'trim', '가격표가 반으로 접힌다. 상인이 손가락 하나를 들어 보인다. “하나만.”', ['punchline'], '손가락 농담 압축'],
  [E + 'EV_mirage_market.choices[0].shopEndText', 'trim', '물건을 집는 순간 시장이 모래가 되어 흘러내린다. 상인도 돈을 세다 말고 같이 흘러내린다.', [], '가격표 꼬리 삭제'],
  [E + 'EV_mirage_market.choices[0].shopLeaveText', 'trim', '아무것도 집지 않고 돌아선다. 시장이 반쪽 남은 채로 접힌다.', ['anthropo'], '"반값이라고 우긴다" 삭제'],
  [E + 'EV_mirage_market.choices[1].chance.resultText', 'trim', '손에 별빛 조각이 잡힌다. 신기루치고는 묵직하다.', [], '압축'],
  [E + 'EV_mirage_market.choices[1].chance.elseText', 'keep', null, [], '"이빨만 진짜다" — 신기루에서만 성립'],
  [E + 'EV_mirage_market.choices[2].resultText', 'rewrite', '시장을 지나친다. 뒤에서 모래 흘러내리는 소리.', ['anthropo'], '"시장이 서운해한다. 서운함도 모래가" → 소리로'],
  // ── 모래 점쟁이: 대사 둘 ──
  [E + 'EV_sand_oracle.choices[1].resultText', 'trim', '번쩍이는 코인과 그 그림자처럼 따라오는 어두운 코인. 둘 다 주머니에 들어간다.', ['punchline'], '"환불이 안 된다" 삭제(우물 표지판과 중복)'],
  [E + 'EV_sand_oracle.choices[2].chance.elseText', 'trim', '모래가 뜨겁다. 손바닥을 뎄다.', [], '압축'],
  // ── 유리 사막: 장소 → 사물 ──
  [E + 'EV_glass_desert.text[0]', 'trim', '모래가 전부 유리로 변한 들판. 밟으면 깨진다.', ['paradox'], '"노래하듯 깨진다. 노래는 아프다" 삭제'],
  [E + 'EV_glass_desert.text[1]', 'trim', '유리 조각 하나가 네 손 모양으로 깎여 있다.', ['surreal'], '"아까부터 그랬던 것처럼" 삭제'],
  [E + 'EV_glass_desert.choices[0].resultText', 'trim', '조각이 몸에 박혀 자란다. 이제 너를 때리는 것은 손부터 베인다.', ['punchline'], '"조금씩 후회한다" 삭제'],
  [E + 'EV_glass_desert.choices[1].resultText', 'trim', '발바닥이 베인다. 건너편 유리 속에 박힌 코인 하나를 캐낸다.', ['metaphor'], '"유리가 노래한다" 삭제'],
  [E + 'EV_glass_desert.choices[2].resultText', 'trim', '그늘에서 잠깐 쉰다. 유리 들판이 햇빛을 받아 만화경처럼 돈다.', [], '꼬리 삭제'],
  // ── 선인장 결투 ──
  [E + 'EV_cactus_duel.choices[0].resultText', 'trim', '기사가 투구를 내린다. 거울 속의 너도 같은 속도로 투구를 내린다.', ['punchline'], '"거울만 안다" 삭제'],
  // ── 고해소 ──
  [E + 'EV_confession_booth.text[1]', 'trim', '“털어놓게. 코인이든 욕심이든, 여기선 지워지네. 대신 뭔가는 남기고 가야 하지.”', [], '압축'],
  [E + 'EV_confession_booth.choices[0].resultText', 'trim', '어두운 코인들이 커튼 너머로 사라진다. 목소리가 “다음 분” 하고 부르는데 뒤에는 아무도 없다.', ['abstract'], '"마음도 조금은 그렇다" 삭제'],
  // ── 깨진 스테인드글라스 ──
  [E + 'EV_broken_stained_glass.choices[0].resultText', 'trim', '조각을 주머니에 넣는다. 모든 코인이 돌아눕는다. 확률은 그대로다.', ['rule-dup'], '"계산해 보려다 포기한다" 삭제'],
  [E + 'EV_broken_stained_glass.choices[1].resultText', 'trim', '유리로 코인을 간다. 두 면이 모두 빛난다. 손가락이 조금 베인다.', [], '피 한 방울 꼬리 삭제'],
  // ── 글리치 제단: 사물 → 규칙 ──
  [E + 'EV_glitch_altar.text[1]', 'info-only', '대가는 체력으로 받는다.', ['stale-term', 'anthropo'], '"체력 바를 바라본다" UI 용어 + 의인화'],
  [E + 'EV_glitch_altar.choices[0].resultText', 'rewrite', '코인이 픽셀로 흩어졌다가 희귀한 모양으로 다시 모인다. 네 몸의 픽셀도 몇 개 가져갔다.', ['stale-term'], '"전설" 금지 등급명'],
  [E + 'EV_glitch_altar.choices[1].chance.resultText', 'trim', '제단이 에러를 내며 별빛 조각을 토해 낸다.', [], '로그 꼬리 삭제'],
  [E + 'EV_glitch_altar.choices[1].chance.elseText', 'trim', '제단이 에러 코드 대신 저주 코인을 쥐여 준다.', [], '압축'],
  [E + 'EV_glitch_altar.choices[2].resultText', 'trim', '돌아서는 네 뒤에서 제단이 ‘다음에’ 라고 깜빡인다.', ['punchline'], '"한참 눈에 남는다" 삭제'],
  // ── 핏 보스 사무실(3문장 구조 허용 3/3) ──
  [E + 'EV_pit_boss_office.text[2]', 'trim', '핏 보스는 자리에 없다. 목소리만 있다.', [], '"눈알이 네 주머니를 본다" — text[0] 눈알 묘사와 중복'],
  // ── 뒷골목 딜러 ──
  [E + 'EV_backalley_dealer.choices[0].resultText', 'trim', '납 조각이 손바닥에 떨어진다. 별빛 조각 예순 개가 그 위에 쌓인다.', [], '"다음 손님" 꼬리 삭제'],
  // ── 연체 독촉장 ──
  [E + 'EV_overdue_notice.choices[1].resultText', 'trim', '어두운 코인들이 봉투로 빨려 들어간다. 수금원은 만족한 영수증 얼굴이다.', ['rule-dup'], '"주머니가 가벼워진다" 삭제'],
  [E + 'EV_overdue_notice.choices[2].resultText', 'trim', '“그럼 이자로 하죠.” 봉투가 하나 더 생겼다. 네 것이다.', [], '"별빛 조각이 두둑하다"는 칩이 표시'],
  // ── 저주 코인 사찰 ──
  [E + 'EV_curse_shrine.choices[0].resultText', 'trim', '저주 하나가 풍경이 되어 처마에 걸린다.', ['punchline'], '"나쁘지 않은 소리다" 삭제'],
  [E + 'EV_curse_shrine.choices[1].resultText', 'trim', '승려가 저주를 네 손으로 감싼다. 펴 보니 다른 코인이다.', ['punchline'], '"묻지 않기로 한다" 삭제'],
  // ── 불길한 선물 상자 ──
  [E + 'EV_ominous_gift.choices[2].resultText', 'trim', '상자가 한숨을 쉰다.', ['image-repeat'], '"리본이 손을 흔든다" — 손 흔드는 이미지 한도(2회) 초과'],
  // ── 저주 시장 ──
  [E + 'EV_curse_market.choices[0].resultText', 'trim', '외상 장부를 받자 천막 안쪽이 밝아진다. 하나만 고르라고 한다.', ['rule-dup'], '"장부가 둘이 된단다" 삭제'],
  [E + 'EV_curse_market.choices[2].resultText', 'trim', '나침반 바늘이 한 바퀴 돈다.', ['anthropo', 'punchline'], '"서운한 듯·다음 모퉁이에 또" 삭제'],
  // ── 수금 문어의 밤 ──
  [E + 'EV_debt_octopus.choices[3].resultText', 'trim', '문어가 장부를 덮는다. “다음 보스 뒤에 또 봐.”', ['punchline'], '"네 이름은 그대로다" 삭제'],
  // ── 저주 문신 가게 ──
  [E + 'EV_hex_tattoo.choices[1].resultText', 'trim', '손목에 소금 결정 하나.', ['overhelp'], '효과 느낌 서술 삭제(칩이 표시)'],
];
