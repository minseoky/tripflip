import json
picks = {"species_glim": 3, "species_moog": 6, "species_carapace": 1, "species_zizi": 5, "species_null": 3, "species_echo": 5}
notes = {"species_glim": "별 동공은 둥글게 보이나 코인·펜던트·안테나가 선명",
         "species_moog": "넓은 갓·점 선명, 실루엣 깔끔",
         "species_carapace": "둥근 갑각·가시·집게 대칭, 눈 선명",
         "species_zizi": "S 몸·스파크·지그재그 줄 읽힘",
         "species_null": "마젠타 눈·뒤집힌 코인 뚜렷, 초승달 표식은 흐림",
         "species_echo": "머리 2개와 작은 종 뚜렷, 귀여움"}
json.dump({"round": 0, "picks": picks, "notes": notes}, open('data/rd/picks_species.json', 'w'), ensure_ascii=False, indent=1)
print(json.load(open('data/rd/picks_species.json'))["picks"])
