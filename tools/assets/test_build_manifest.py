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
        bad_header = SAMPLE.replace("| ID | kind | group | 크기 | 프레임 | source | 설명 |\n|---|---|---|---|---|---|---|\n| `coin_body`",
                                    "| ID | kind | 크기 | 프레임 | source | 설명 |\n|---|---|---|---|---|---|\n| `coin_body`")
        with self.assertRaises(bm.ParseError):
            bm.parse_doc(bad_header)


class RealDocTests(unittest.TestCase):
    """실제 ART_BIBLE §12.4 와 캡션 파일에 대한 정합성."""

    @classmethod
    def setUpClass(cls):
        cls.text = open(os.path.join(ROOT, "docs", "ART_BIBLE.md"), encoding="utf-8").read()
        cls.assets = bm.parse_doc(cls.text)
        cls.caps = {}
        for f in sorted(glob.glob(os.path.join(ROOT, "data", "rd", "captions_*.json"))):
            cls.caps[os.path.basename(f)] = json.load(open(f, encoding="utf-8"))

    def test_counts(self):
        by_group = {}
        for a in self.assets:
            by_group[a["group"]] = by_group.get(a["group"], 0) + 1
        self.assertEqual(by_group["coin_emblem"], 180)
        self.assertEqual(by_group["coin_body"], 2)
        self.assertEqual(by_group["relic"], 60)
        self.assertEqual(by_group["consum"], 15)
        self.assertEqual(by_group["alien"], 30)
        self.assertEqual(by_group["elite"], 12)
        self.assertEqual(by_group["boss"], 7)
        self.assertGreaterEqual(by_group["boss_sat"], 7)
        self.assertEqual(by_group["species"], 6)
        self.assertEqual(by_group["portrait"], 21)
        self.assertEqual(by_group["event"], 25)
        self.assertEqual(by_group["intent"], 8)
        self.assertEqual(by_group["node"], 7)
        self.assertEqual(by_group["face"], 3)
        self.assertGreaterEqual(by_group["status"], 16)
        self.assertEqual(by_group["logo"], 1)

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
                self.assertTrue(120 <= len(v["caption"].split()) <= 200, (name, k, len(v["caption"].split())))
                self.assertNotIn(k, cap_ids, "캡션 ID 중복 " + k)
                cap_ids.add(k)
        self.assertEqual(rd_ids - cap_ids, set(), "캡션 없는 RD 에셋")
        self.assertEqual(cap_ids - rd_ids, set(), "매니페스트에 없는 캡션")

    def test_group_to_caption_file(self):
        file_of = {"alien": "captions_aliens.json", "elite": "captions_aliens.json", "boss": "captions_bosses.json",
                   "boss_sat": "captions_bosses.json", "species": "captions_species.json",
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

    def test_manifest_json_written(self):
        p = os.path.join(ROOT, "data", "assets_manifest.json")
        self.assertTrue(os.path.exists(p), "python3 tools/assets/build_manifest.py 를 먼저 실행")
        man = json.load(open(p, encoding="utf-8"))
        self.assertEqual(len(man["palette"]), 32)
        self.assertEqual(len(man["assets"]), len(self.assets))
        self.assertEqual(man["summary"]["no_caption"], [])
        for a in man["assets"]:
            for k in ("id", "kind", "group", "size", "frames", "source", "desc", "file", "status"):
                self.assertIn(k, a)


if __name__ == "__main__":
    unittest.main()
