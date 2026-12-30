# SLOP3 적용 내역 (검수관 1라운드 판정 → 실제 문구)

생성: `node tools/slop3/report.mjs` (정본 `tools/slop3/edits.json`, 적용 `node tools/slop3/apply.mjs`, 가드 `test/tools/slop3_retired.test.js`). 판정 원본 `out/slop2/verdicts.json`, 해설 `docs/playtest/slop_review_round1.md`.

대체안이 둘이면 VOICE·TERMS·화자 말투에 맞고 더 짧은 쪽을 택했다. 예외는 "비고"에 근거를 적었다. 삭제는 새 문구 칸에 `(삭제)`.

| UID | 판정 | 출처 | 옛 문구 | 새 문구 | 비고 |
|---|---|---|---|---|---|
| R0033 | ✎ | v2/coins.json NUL_void_drum · flavor | 두드리면 아무 소리도 안 난다. 정확히 그만큼 시끄럽다. | 두드리면 아무 소리도 안 난다. |  |
| R0039 | ✎ | v2/coins.json ECH_twin_coin · flavor | 둘 중 어느 쪽이 진짜냐고? 맞아 보면 알아. 둘 다 진짜더라. | 두 장이 한 장값. 거스름돈은 없다. |  |
| R0049 | ✎ | v2/coins.json COM_mushroom_tea · flavor | 따뜻하다. 색이 바뀐다. 컵이 이쪽을 본다. | 따뜻하다. 두 모금째에 색이 바뀐다. |  |
| R0057 | ✎ | v2/coins.json COM_side_bell · flavor | 종이 옆으로 서면 소리가 안 난다. 대신 종지기가 운다. | 종이 옆으로 서면 소리가 안 난다. |  |
| R0074 | ✎ | v2/coins.json RAR_phoenix · flavor | 타오르고, 사라지고, 다음 런에 돌아온다. 이 전투에는 안 돌아온다. | 타고 나면 재. 다음 런에 다시 난다. |  |
| R0084 | ✎ | v2/coins.json CUR_salt_wound · flavor | 터진 자리에 소금. 소금통은 항상 가득하다. | 터진 자리에 소금. |  |
| R0086 | ✎ | v2/coins.json CUR_shadow_debt · flavor | 눌의 그림자는 반 박자 늦게 온다. 외상을 긋고 오느라. | 눌의 그림자는 늦게 온다. 외상을 긋고 오느라. |  |
| R0102 | ✎ | v2/relics.json REL_neon_heart · flavor | 어두운 데서도 잘 뛴다. 가끔 깜빡이는 건 접촉 불량이다. 심장도 그럴 수 있다. | 어두운 데서도 잘 뛴다. 가끔 깜빡이는 건 접촉 불량이다. |  |
| R0116 | ✎ | v2/relics.json REL_void_dial · flavor | 왼쪽 끝까지 돌리면 아무것도 안 나온다. 그 ‘아무것도’가 은근히 아프다. | 왼쪽 끝까지 돌리면 아무것도 안 나온다. |  |
| R0118 | ✎ | v2/relics.json REL_edge_lord · flavor | 앞도 뒤도 아닌 쪽의 왕. 왕관에 자주 벤다. | 옆면의 왕. 왕관에 자주 벤다. |  |
| R0125 | ✎ | v2/relics.json REL_lucky_sevens · flavor | 7에서 멈추면 잭팟. 6은 아쉽고 8은 욕심이다. 7은 가끔 온다. | 7에서 멈추면 잭팟. 7은 가끔 온다. |  |
| R0146 | ✎ | v2/items.json ITM_clone_jelly · flavor | 반으로 쪼개면 둘 다 자기가 원본이라고 우긴다. | 반으로 쪼개도 무게가 안 준다. |  |
| R0148 | ✎ | v2/enemies.json EN_slime_slot · flavor | 슬롯머신 안쪽에 점액이 스며들어서 생겼다. 릴 세 개가 전부 자기 얼굴을 보여 주니 매번 당첨이고, 매번 환불이다. | 슬롯머신 안쪽에 점액이 스며들어서 생겼다. 릴 세 개가 전부 자기 얼굴이라 매번 당첨이다. |  |
| R0162 | ✎ | v2/enemies.json EN_sand_scorp · flavor | 모래시계 유리로 만든 꼬리. 독 대신 시간을 주입한다. | 모래시계 유리로 만든 꼬리. 찔리면 모래가 들어온다. |  |
| R0165 | ✎ | v2/enemies.json EN_mirage_fox · flavor | 꼬리가 아홉… 처럼 보이지만 세어 보면 두 개다. 의도를 숨기는 게 취미, 운을 훔치는 게 직업. | 꼬리 둘이 아홉으로 보인다. 의도도 그렇게 숨긴다. |  |
| R0177 | ✎ | v2/enemies.json EN_pixel_monk · flavor | 깨진 픽셀로 짠 가사를 입은 수도승. | (삭제) |  |
| R0178 | ✎ | v2/enemies.json EN_pixel_monk · quote | 집착을 버리면 피해도 줄어든다. 네 쪽만. | 집착을 버려. 코인부터. |  |
| R0201 | ✎ | v2/enemies.json EL_slot_golem · quote | 잭팟은 하우스 것이지만, 터짐은 네 것이지. | 레버는 네가 당겨. 잭팟은 내가 가져. |  |
| R0215 | ✎ | v2/enemies.json EL_dune_colossus · flavor | 말수가 적고 패턴은 셋뿐이다. | 말이 없다. 발자국 세 번이면 한 바퀴다. |  |
| R0222 | ✎ | v2/enemies.json EL_choir_master_b · flavor | 지휘자가 둘인 이유를 아무도 모른다. 둘 다 자기가 진짜라고 한다. | 지휘자가 둘이다. 박자도 둘이다. |  |
| R0244 | ✎ | v2/bosses.json BOSS_sand_dealer · quote | 시간은 내 편이야. 모래는 언제든 뒤집을 수 있거든. | 내 모래는 언제든 뒤집혀. 네 모래는 한 번뿐이고. | 짧은 대체안(모래는 언제든 뒤집을 수 있거든)은 S44 의 나쁜 예 그 자체라 구체 사물이 있는 첫째 안을 택함 |
| R0268 | ✎ | v2/species.json SP_carapace · flavor | 카라파스의 등껍질 안쪽에는 작은 책상과 의자가 있다고 한다. 직접 본 사람은 없고, 본 사람은 껍질에 부딪혔다고만 말한다. | 등껍질 안쪽에 작은 책상과 의자가 있다. 문은 없다. |  |
| R0291 | ✎ | v2/species.json SP_echo · lines[2] | 복제? 그냥 한 번 더 말하는 거야. 한 번 더. 한 번 더. | 복제? 그냥 두 번 말하는 거야. (두 번 말하는 거야.) |  |
| R0298 | ✎ | v2/events.json EV_coin_well · choices[2].resultText | 물에 비친 네 얼굴 뒤로 소원 하나가 떠올랐다가 가라앉는다. | 물에 네 얼굴이 비친다. 바닥의 코인은 그대로다. | 짧은 안(‘퐁’ 소리만)은 같은 이벤트 첫 선택지 결과의 ‘퐁’ 과 겹쳐 첫째 안을 택함 |
| R0305 | ✎ | v2/events.json EV_street_flipper · choices[2].resultText | “던져 보지도 않고 운 탓은 하지 마.” 눈 셋 중 세 번째 것만 이쪽을 끝까지 본다. | “구경값은 안 받아.” 눈 셋 중 세 번째 것만 이쪽을 본다. |  |
| R0325 | ✎ | v2/events.json EV_vending_alien · choices[2].resultText | 투입구가 너를 끝까지 바라본다. | 투입구가 깜빡이기를 멈춘다. |  |
| R0335 | ✎ | v2/events.json EV_pawn_shop · choices[2].resultText | 진열장 구석에 낯익은 안테나가 놓여 있다. 가격표가 세 번 고쳐 적혀 있다. | 진열장 구석에 안테나가 하나 놓여 있다. 가격표가 세 번 고쳐 적혀 있다. |  |
| R0351 | ✎ | v2/events.json EV_coin_collector · choices[2].resultText | 수집가가 네 주머니를 오래 쳐다본다. | 수집가가 네 주머니 쪽으로 손을 뻗다 만다. |  |
| R0359 | ✎ | v2/events.json EV_gacha_machine · text[1] | 캡슐 속 코인이 유리 너머로 네 쪽을 본다. | 캡슐 속에 코인이 한 장씩 들어 있다. |  |
| R0396 | ✎ | v2/events.json EV_sand_oracle · choices[2].chance.resultText | 모래 속에 칩. 스핑크스가 “그것도 점괘”라고 한다. | 모래 속에 칩이 묻혀 있다. 스핑크스는 못 본 척한다. |  |
| R0412 | ✎ | v2/events.json EV_confession_booth · choices[1].resultText | 칩이 쏟아지고 뒤따라 어두운 코인 하나가 굴러 나온다. “욕심에는 세금이 붙어.” | 칩이 쏟아지고 뒤따라 어두운 코인 하나가 굴러 나온다. |  |
| R0419 | ✎ | v2/events.json EV_broken_stained_glass · choices[2].resultText | 유리 위로 발자국 없이 지나간다. 뒤에서 조각들이 ‘겁쟁이’라고 반짝인다. | 유리 위로 발자국 없이 지나간다. 뒤에서 조각들이 달그락거린다. |  |
| R0470 | ✎ | v2/events.json EV_hex_tattoo · choices[2].resultText | 벽의 도안은 전부 보라색이다. 문신사가 “다음에” 하고 바늘을 닦는다. | 벽의 도안은 전부 보라색이다. 문신사가 바늘을 닦는다. |  |
| R0556 | ✂ | v2/acts.json ACT_2 · subtitle | 거울 모래 위의 여섯 겹 태양 | (삭제) |  |
| R0558 | ✂ | v2/acts.json ACT_3 · subtitle | 깨진 스테인드글라스와 스캔라인 성가 | (삭제) |  |
| R0560 | ✂ | v2/acts.json ACT_4 · subtitle | 검은 벨벳과 네온 룰렛 | (삭제) |  |
| R0577 | ✎ | flavor.json shop · shop.greet[2] | 코인은 다섯, 유물은 둘, 캔디는 셋. 팔은 여덟. 계산은 내가 할게. | 코인은 다섯, 유물은 둘. 계산은 내가 할게. |  |
| R0581 | ✎ | flavor.json shop · shop.browse[2] | 구경은 공짜야. 만지는 건 사는 거고. 지난주에 어떤 손님이 유물을 만지작거리다가 주머니에 넣고 갔는데, 영수증은 나중에 오는 거라고 하더라. 그 손님 이름은 이미 장부에 있어. | 구경은 공짜야. 만지는 건 사는 거고. |  |
| R0587 | ✎ | flavor.json shop · shop.buy[1] | 영수증은 먹물로 썼어. 비 오는 날엔 번지고 더운 날엔 말라붙어서 제대로 읽은 사람이 아직 없어. 그래도 반품할 땐 꼭 들고 오라더라, 하우스가. | 영수증은 먹물로 썼어. 비 오면 번지고 더우면 말라붙어. 그래도 반품할 땐 들고 오래, 하우스가. |  |
| R0589 | ✎ | flavor.json shop · shop.buy[3] | 이걸로 하우스를 이기면 내 이름을 말해 줘. 이름은 없지만. | 이걸로 하우스를 이기면 내 가게 얘기를 해 줘. |  |
| R0594 | ✎ | flavor.json shop · shop.remove[0] | 코인 하나 내놔. 먹물 통에 넣으면 끝이야. 코인은 아무것도 못 느낀다고 들었는데, 통 안에서 가끔 소리가 나긴 해. 통이 오래돼서 그럴 거야. | 코인 하나 내놔. 먹물 통에 넣으면 끝이야. 통에서 가끔 소리가 나는데, 통이 오래돼서 그래. |  |
| R0597 | ✎ | flavor.json shop · shop.remove[3] | 이건 하우스 몰래 하는 거야. 하우스는 주머니가 무거운 걸 좋아하거든. | 이건 하우스 몰래 하는 거야. 장부엔 ‘분실’로 적어. |  |
| R0600 | ✎ | flavor.json shop · shop.upgrade[1] | 망치질 한 번. 팔 하나로. 나머지 일곱은 귀 막고. | 망치질 한 번. 귀 막아. |  |
| R0601 | ✎ | flavor.json shop · shop.upgrade[2] | 이 코인은 이제 한 면이 더 무거워. 어느 쪽이 나올지는 그대로라서, 무거워진 면이 안 나오면 억울한 건 네 몫이야. | 한 면이 세졌어. 어느 면이 나올지는 그대로야. |  |
| R0605 | ✎ | flavor.json shop · shop.merge[2] | 이거 하우스는 못 해. 하우스는 나누기만 하거든. | 이거 하우스는 못 해. |  |
| R0611 | ✎ | flavor.json shop · shop.leave[1] | 하우스한테 안부 전해. 아니, 전하지 마. 그냥 이겨. | 그냥 이겨. 안부는 됐어. |  |
| R0615 | ✎ | flavor.json shop · shop.discount[1] | 회원 손님. 가격표 위에 줄 그을게. 팔 하나로. | 회원 손님. 가격표 위에 줄 그을게. |  |
| R0629 | ✎ | flavor.json ACT_1 · actIntro.ACT_1.byBoss.BOSS_slime_croupier | 1막 지배인은 슬라임 크루피에다. 느리고, 끈적하고, 웃고 있다. | 1막 지배인은 슬라임 크루피에다. |  |
| R0634 | ✎ | flavor.json ACT_2 · actIntro.ACT_2.byBoss.BOSS_mirage_twins | 2막 지배인은 신기루 쌍둥이다. 한쪽은 그림자만 길다. | 2막 지배인은 신기루 쌍둥이다. |  |
| R0639 | ✎ | flavor.json ACT_3 · actIntro.ACT_3.byBoss.BOSS_bishop_404 | 3막 지배인은 주교다. 404, 찾을 수 없다. 그래도 설교는 들린다. | 3막 지배인은 주교 404다. 찾을 수 없는데 설교는 들린다. |  |
| R0648 | ✎ | flavor.json SP_zizi · speciesVictory.SP_zizi | 지지의 불꽃이 멈추지 않는다. 지지는 ‘끝’이라는 말을 찾아본 적이 없다. | 지지의 불꽃이 멈추지 않는다. |  |
| R0687 | ✎ | flavor.json deathLines · deathLines.byBoss.BOSS_choir_static | (마지막 화음이 네 이름 자리에서 끊긴다) | (세 성부가 동시에 지직거리다 끊긴다) |  |
| R0690 | ✎ | flavor.json deathLines · deathLines.byElite[1] | 정예 한 마리에 런 하나. 상점에서 흥정하던 문어가 알면 혀를 찰 것이다. | 정예 한 마리에 런 하나. |  |
| R0693 | ✂ | flavor.json deathLines · deathLines.byAct.ACT_2[0] | 모래가 발자국을 지운다. 거울에는 아직 네가 비친다. | (삭제) |  |
| R0695 | ✎ | flavor.json deathLines · deathLines.byAct.ACT_2[2] | 해가 여섯이라 그늘이 없다. 쓰러진 자리마다 그림자가 여섯 개 생긴다. | 쓰러진 자리에 그림자가 여섯 개 생긴다. |  |
| R0698 | ✎ | flavor.json deathLines · deathLines.byAct.ACT_4[0] | 벨벳이 조용하다. 하우스가 의자를 당겨 앉는다. 네 자리엔 온기가 남았다. | 벨벳이 조용하다. 하우스가 의자를 당겨 앉는다. |  |
| R0700 | ✎ | flavor.json deathLines · deathLines.bySpecies.SP_glim[0] | “예언도 틀려.” 글림이 말한다. “틀린 것도 기록이 돼.” | “예언도 틀려.” 글림이 말한다. |  |
| R0702 | ✎ | flavor.json deathLines · deathLines.bySpecies.SP_moog[1] | 포자가 바닥에 내려앉는다. 한 계절 쉬고 나면 같은 자리에서 같은 얼굴이 올라올 것이다. | 포자가 바닥에 내려앉는다. 한 계절 뒤 같은 자리에서 버섯이 올라온다. | 둘째 안(문장 삭제)은 무그의 재생 정보를 지우므로 정보를 보존하는 첫째 안을 택함 |
| R0706 | ✎ | flavor.json deathLines · deathLines.bySpecies.SP_echo[0] | “다음 생에. 다음 생에.” 두 번째는 메아리다. | “또 졌어.” (또 졌어.) |  |
| R0733 | ✎ | lore.json octo_dealer · npcs.octo_dealer | 상점을 운영하는 문어 딜러. 팔 여덟 개로 코인·유물·캔디·흥정을 동시에 한다. 하우스와는 사이가 나쁘다. 월급이 석 달째 결재 대기라고 한다. | 상점을 운영하는 문어 딜러. 팔 여덟 개로 코인·유물·캔디·흥정을 동시에 한다. 하우스와는 사이가 나쁘다. |  |
| X22 | ✎ | v2/bosses.json BOSS_slime_croupier · lines.phase2 | 쪼개졌네. 딜러가 둘이면 판이 두 배로 빨라져. | 쪼개졌네. 딜러가 둘이면 두 배로 빨라져. |  |

합계 61건(삭제 5건). 주인님 확인 대기 10건은 `docs/playtest/FIXES.md` `## SLOP3` 표.
