#!/usr/bin/env python3
"""python3 -m unittest tools/assets/test_build_manifest.py"""
import glob
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_manifest as bm  # noqa: E402

ROOT = bm.ROOT

SAMPLE = """# doc
## 12. 에셋
### 12.3 파서
```
| ID | kind | group | 크기 | 프레임 | source | 설명 |
```
#### 12.4.1 코인 (`coin`)
| ID | kind | group | 크기 | 프레임 | source | 설명 |
|---|---|---|---|---|---|---|
| `coin_body` | coin | coin_body | 32×32 | 13 | code | 몸체 |
| `coin_bas_jab_h` `coin_bas_jab_t` | coin | coin_emblem | 16x16 | 1 | code | 네온 잽 |
| `_coin_<slug>_h` | coin | coin_emblem | 16×16 | 1 | code | (자리) |
| … | coin | coin_emblem | 16×16 | 1 | code | 생략 |

두 번째 표는 읽지 않는다.
| ID | kind | group | 크기 | 프레임 | source | 설명 |
|---|---|---|---|---|---|---|
| `coin_should_not_exist` | coin | coin_emblem | 16×16 | 1 | code | x |

#### 12.4.3 적 (`alien`)
| ID | kind | group | 크기 | 프레임 | source | 설명 |
|---|---|---|---|---|---|---|
| `alien_slime_slot` | alien | alien | 64×64 | 1 | rd | 점액 슬롯 |
| `alien_mush_shaman` | alien | elite | 64×64 | 1 | rd | 버섯 주술사 |
| `alien_reused` | alien | alien | 64×64 | 1 | reuse:alien_slime_slot | 재사용 |
"""


class ParseTests(unittest.TestCase):
    def test_parse_sample(self):
        assets = bm.parse_doc(SAMPLE)
        ids = [a["id"] for a in assets]
        self.assertEqual(ids, ["coin_body", "coin_bas_jab_h", "coin_bas_jab_t", "alien_slime_slot",
                               "alien_mush_shaman", "alien_reused"])
        body = assets[0]
        self.assertEqual((body["w"], body["h"], body["frames"]), (32, 32, 13))
        self.assertEqual(body["file"], "assets/coins/coin_body.png")
        jab_t = assets[2]
        self.assertEqual((jab_t["w"], jab_t["h"], jab_t["frames"]), (16, 16, 1))  # 반각 x 허용
        self.assertEqual(jab_t["desc"], "네온 잽")
        self.assertEqual(assets[3]["file"], "assets/aliens/alien_slime_slot.png")
        self.assertEqual(assets[5]["file"], "assets/aliens/alien_slime_slot.png")  # reuse 는 대상 파일을 가리킴

    def test_build_status(self):
        man = bm.build(SAMPLE, ["#05030f"], {"alien_slime_slot"})
        st = {a["id"]: a["status"] for a in man["assets"]}
        self.assertEqual(st["coin_body"], "todo")
        self.assertEqual(st["alien_slime_slot"], "todo")
        self.assertEqual(st["alien_mush_shaman"], "no_caption")
        self.assertEqual(st["alien_reused"], "reuse")
        elite = [a for a in man["assets"] if a["id"] == "alien_mush_shaman"][0]
        self.assertTrue(elite.get("elite"))
        self.assertNotIn("elite", [a for a in man["assets"] if a["id"] == "alien_slime_slot"][0])
        self.assertEqual(man["palette_name"], "trip32")
        self.assertEqual(man["summary"]["no_caption"], ["alien_mush_shaman"])
        self.assertEqual(man["summary"]["by_source"], {"code": 3, "rd": 2, "reuse": 1})

    def test_errors(self):
        bad_size = SAMPLE.replace("| 32×32 | 13 |", "| 32 | 13 |")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_size)
        bad_kind = SAMPLE.replace("| coin | coin_body |", "| koin | coin_body |")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_kind)
        dup = SAMPLE.replace("`alien_reused`", "`alien_slime_slot`")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(dup)
        bad_src = SAMPLE.replace("| rd | 점액 슬롯", "| ai | 점액 슬롯")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_src)
        bad_reuse = SAMPLE.replace("reuse:alien_slime_slot", "reuse:alien_nope")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_reuse)
        bad_header = SAMPLE.replace("| ID | kind | group | 크기 | 프레임 | source | 설명 |\n|---|---|---|---|---|---|---|\n| `coin_body`",
                                    "| ID | kind | 크기 | 프레임 | source | 설명 |\n|---|---|---|---|---|---|\n| `coin_body`")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_header)


class RealDocTests(unittest.TestCase):
    """실제 ART_BIBLE §12.4 와 캡션 파일에 대한 정합성."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, "docs", "ART_BIBLE.md"), encoding="utf-8") as f:
            cls.text = f.read()
        cls.assets = bm.parse_doc(cls.text)
        cls.caps = {}
        canon = {"captions_aliens.json", "captions_bosses.json", "captions_species.json", "captions_portraits.json", "captions_events.json"}
        for p in sorted(glob.glob(os.path.join(ROOT, "data", "rd", "captions_*.json"))):
            if os.path.basename(p) not in canon:  # INT1: r1/r2 등 RD 라운드 사본은 정본이 아니다
                continue
            with open(p, encoding="utf-8") as f:
                cls.caps[os.path.basename(p)] = json.load(f)

    def test_counts(self):
        by_group = {}
        for a in self.assets:
            by_group[a["group"]] = by_group.get(a["group"], 0) + 1
        self.assertEqual(by_group["coin_emblem"], 180)
        self.assertEqual(by_group["relic"], 60)
        self.assertEqual(by_group["consum"], 15)
        self.assertEqual(by_group["alien"], 30)
        self.assertEqual(by_group["elite"], 12)
        self.assertEqual(by_group["boss"], 7)
        self.assertEqual(by_group["boss_sat"], 14)
        self.assertEqual(by_group["boss_entity"], 5)  # 신기루 l/r + 성가대 sop/alto/bass (l·sop 는 reuse)
        self.assertEqual(by_group["species"], 6)
        self.assertEqual(by_group["portrait"], 21)
        self.assertEqual(by_group["event"], 25)
        self.assertEqual(by_group["intent"], 8)
        self.assertEqual(by_group["node"], 7)
        self.assertEqual(by_group["node_state"], 21)
        self.assertEqual(by_group["face"], 3)
        self.assertEqual(by_group["status"], 20)  # UIQ6: + icon_status_ember
        self.assertEqual(by_group["bg"], 29)
        self.assertEqual(by_group["logo"], 2)  # logo_main · logo_small (INT1: 문서 기준 정정)
        self.assertEqual(by_group["coin_body"], 4)
        rd = sum(1 for a in self.assets if a["source"] == "rd")
        self.assertEqual(rd, 30 + 12 + 7 + 14 + 3 + 6 + 21 + 25)
        reuse = [a["id"] for a in self.assets if a["source"].startswith("reuse:")]
        self.assertEqual(sorted(reuse), ["boss_choir_static_sop", "boss_mirage_twins_l"])

    def test_ids_valid_and_unique(self):
        ids = [a["id"] for a in self.assets]
        self.assertEqual(len(ids), len(set(ids)))
        for i in ids:
            self.assertRegex(i, r"^[a-z]+_[a-z0-9_]+$")

    def test_rd_captions_one_to_one(self):
        rd_ids = {a["id"] for a in self.assets if a["source"] == "rd"}
        cap_ids = set()
        for name, d in self.caps.items():
            for k, v in d.items():
                self.assertIn("caption", v, (name, k))
                self.assertIn("note", v, (name, k))
                self.assertTrue(120 <= len(v["caption"].split()) <= 220,  # INT1: 실측 최대 219 단어
                                 (name, k, len(v["caption"].split())))
                self.assertNotIn(k, cap_ids, "캡션 ID 중복 " + k)
                cap_ids.add(k)
        self.assertEqual(rd_ids - cap_ids, set(), "캡션 없는 RD 에셋")
        self.assertEqual(cap_ids - rd_ids, set(), "매니페스트에 없는 캡션")

    def test_group_to_caption_file(self):
        file_of = {"alien": "captions_aliens.json", "elite": "captions_aliens.json", "boss": "captions_bosses.json",
                   "boss_sat": "captions_bosses.json", "boss_entity": "captions_bosses.json", "species": "captions_species.json",
                   "portrait": "captions_portraits.json", "event": "captions_events.json"}
        for a in self.assets:
            if a["source"] != "rd":
                continue
            f = file_of[a["group"]]
            self.assertIn(a["id"], self.caps.get(f, {}), (a["id"], f))
            cap = self.caps[f][a["id"]]["caption"].lower()
            if a["group"] == "event":
                self.assertNotIn("transparent", cap, a["id"])
            else:
                self.assertIn("background is transparent", cap, a["id"])

    def test_content_ids_have_assets(self):
        """GDD/data 의 콘텐츠 ID(코인·유물·소모품·적·보스·종족·이벤트)마다 에셋 ID 가 표에 있어야 한다."""
        ids = {a["id"] for a in self.assets}

        def load(name, key):
            return [x["id"] for x in json.load(open(os.path.join(ROOT, "data", name), encoding="utf-8"))[key]]

        def rows(name, key):
            with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
                return json.load(f)[key]

        missing = []
        for c in rows("coins.json", "coins"):  # art: coin_<slug> → _h/_t 엠블럼 + 슬러그 = ID 소문자
            self.assertEqual(c["art"], "coin_" + c["id"].lower(), c["id"])
            for side in ("h", "t"):
                if "%s_%s" % (c["art"], side) not in ids:
                    missing.append(c["id"])
        for key, name, prefix in (("relics", "relics.json", "relic_"), ("items", "items.json", "consum_"),
                                  ("enemies", "enemies.json", "alien_"), ("events", "events.json", "event_")):
            for r in rows(name, key):
                self.assertTrue(r["art"].startswith(prefix), (r["id"], r["art"]))
                if r["art"] not in ids:
                    missing.append(r["id"])
        for b in rows("bosses.json", "bosses"):  # art + portrait + satellites[].art (party 개체 포함)
            for art in [b["art"], b.get("portrait")] + [s["art"] for s in b.get("satellites", [])]:
                if art and art not in ids:
                    missing.append("%s:%s" % (b["id"], art))
        for s in rows("species.json", "species"):
            slug = s["id"][3:].lower()
            if "species_" + slug not in ids or "portrait_" + slug not in ids:
                missing.append(s["id"])
        self.assertEqual(missing, [])

    def test_code_assets_match_disk(self):
        """source=code 항목은 assets/<dir>/<id>.png 가 있어야 하고(크기·프레임은 메타와 일치), 디스크의 PNG 는 전부 표에 있어야 한다."""
        table = {a["id"]: a for a in self.assets if a["source"] == "code"}
        on_disk = {}
        for png in glob.glob(os.path.join(ROOT, "assets", "*", "*.png")):
            if png.split(os.sep)[-2].endswith(("_candidates", "_legacy")):  # INT1: 시안·legacy 폴더는 배포 에셋이 아니다
                continue
            on_disk[os.path.basename(png)[:-4]] = png
        # INT1: v2 에셋(코인 엠블럼 등)은 ART_BIBLE 표 밖에서 data/assets_manifest.json 에 직접 추가된다 — 문서 표 + 매니페스트의 합집합을 정본으로 본다.
        known = {a["id"] for a in self.assets}  # RD 로 납품된 PNG 도 디스크에 있다
        with open(os.path.join(ROOT, "data", "assets_manifest.json"), encoding="utf-8") as f:
            for a in json.load(f)["assets"]:
                if a["source"] == "code" and not a.get("pending"):  # pending = 아트 미납(절차적 폴백으로 표시)
                    table.setdefault(a["id"], a)
                known.add(a["id"])
        self.assertEqual(sorted(set(on_disk) - known - set(table)), [], "표에 없는 PNG")
        self.assertEqual(sorted(set(table) - set(on_disk)), [], "디스크에 없는 code 에셋")
        for aid, a in table.items():
            self.assertEqual(os.path.relpath(on_disk[aid], ROOT), a["file"], aid)
            mp = on_disk[aid][:-4] + ".json"
            if not os.path.exists(mp):
                continue
            with open(mp, encoding="utf-8") as f:
                m = json.load(f)
            if m.get("size"):
                self.assertEqual(list(m["size"]), [a["w"], a["h"]], aid)
                self.assertEqual(m.get("frames", 1), a["frames"], aid)

    def test_manifest_json_written(self):
        p = os.path.join(ROOT, "data", "assets_manifest.json")
        self.assertTrue(os.path.exists(p), "python3 tools/assets/build_manifest.py 를 먼저 실행")
        with open(p, encoding="utf-8") as f:
            man = json.load(f)
        self.assertEqual(len(man["palette"]), 32)
        # INT1: 문서 표(§12.4)는 v1 기준선 — 매니페스트는 그 상위집합(v2 코인·저주·유물 등 스크립트 추가분 포함)
        self.assertGreaterEqual(len(man["assets"]), len(self.assets))
        self.assertEqual({a["id"] for a in self.assets} - {a["id"] for a in man["assets"]}, set())
        self.assertEqual(man["summary"]["no_caption"], [])
        for a in man["assets"]:
            for k in ("id", "kind", "group", "size", "frames", "source", "desc", "file", "status"):
                self.assertIn(k, a)
        # 초상화 seed = 전신 seed + 1 (rd_jobs.py 가 읽는 선택 필드)
        caps = self.caps["captions_portraits.json"]
        for sid in ("glim", "slime_croupier"):
            self.assertIn("seed", caps["portrait_" + sid])
            self.assertEqual(caps["portrait_" + sid]["seed"] % 10, 1)


if __name__ == "__main__":
    unittest.main()
