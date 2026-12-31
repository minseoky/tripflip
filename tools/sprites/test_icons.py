import os, sys, json, unittest, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import pxlib
import relics_a, relics_b, icons, fx, dissolve

R = pxlib.ROOT
EXC = ('relic_edge_lord', 'relic_mojo_jar', 'relic_moth_wings', 'consum_firecracker', 'icon_node_shop')


def ncolors(p):
    im = Image.open(p).convert('RGBA')
    ink = pxlib.PAL[6]
    return len({(r, g, b) for r, g, b, a in im.getdata() if a and (r, g, b) != ink})


class T(unittest.TestCase):
    def test_counts(self):
        self.assertEqual(len(glob.glob(R + '/assets/relics/relic_*.png')), 60)
        self.assertEqual(len(glob.glob(R + '/assets/consum/consum_*.png')), 15)
        self.assertEqual(len([k for k in icons.ST]), 20)

    def check(self, pattern, w, h, maxc, frames=1):
        files = glob.glob(R + pattern)
        self.assertTrue(files, pattern)
        for p in files:
            self.assertEqual(pxlib.check_png(p, w * frames, h), [], p)
            self.assertTrue(os.path.exists(p[:-4] + '.json'), p)
            lim = 11 if os.path.basename(p).startswith(EXC) else maxc  # 다색 모티프(무지개·폭죽·칩 더미) 예외
            self.assertLessEqual(ncolors(p), lim, p)

    def test_sizes(self):
        self.check('/assets/relics/relic_*.png', 24, 24, 9)
        self.check('/assets/consum/consum_*.png', 24, 24, 9)
        self.check('/assets/icons/icon_status_*.png', 12, 12, 6)
        self.check('/assets/icons/icon_res_*.png', 12, 12, 6)
        self.check('/assets/icons/icon_intent_*.png', 16, 16, 8)
        self.check('/assets/icons/icon_node_*.png', 16, 16, 9)

    def test_lucky_antenna_is_star_tipped(self):
        """CHAR2: 행운 안테나 = 글림 안테나(줄기 둘 + 금별 둘). 라임(네잎클로버) 없음, 금(T26~28) 있음."""
        im = Image.open(R + '/assets/relics/relic_lucky_antenna.png').convert('RGBA')
        cols = {(r, g, b) for r, g, b, a in im.getdata() if a}
        lime = {pxlib.PAL[i] for i in (15, 16, 17, 18)}
        gold = {pxlib.PAL[i] for i in (26, 27, 28)}
        self.assertFalse(cols & lime)
        self.assertTrue(cols & gold)
        # 멱등: 생성기를 다시 돌려도 같은 픽셀
        again = relics_a.R['lucky_antenna']().finish()
        self.assertEqual(list(again.getdata()), list(im.getdata()))

    def test_fx(self):
        for id_, (f, t, loop) in fx.FX.items():
            p = R + '/assets/fx/%s.png' % id_
            m = json.load(open(p[:-4] + '.json'))
            self.assertEqual(pxlib.check_png(p, m['size'][0] * m['frames'], m['size'][1]), [], id_)

    def test_dissolve(self):
        im = Image.open(R + '/assets/relics/relic_neon_heart.png')
        fr = dissolve.dissolve_frames(im)
        self.assertEqual(len(fr), 36)
        self.assertEqual(len({f.size for f in fr}), 1)
        a = dissolve.mask_frames(12, 64)
        self.assertFalse(a[-1].any())


if __name__ == '__main__':
    unittest.main()
