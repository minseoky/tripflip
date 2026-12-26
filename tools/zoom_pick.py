import sys
from PIL import Image
spec = [('carapace', [0, 1, 4, 9]), ('echo', [0, 5, 7, 11]), ('glim', [2, 3, 7, 10]),
        ('moog', [3, 5, 6, 9]), ('null', [0, 3, 6, 10]), ('zizi', [0, 5, 6, 11])]
S = 4
W = Image.new('RGB', (4 * 66 * S, 6 * 66 * S), (50, 50, 80))
for r, (n, ks) in enumerate(spec):
    for c, k in enumerate(ks):
        im = Image.open('assets_raw/rd/species_' + n + '_' + str(k) + '.png').convert('RGBA')
        im = im.resize((64 * S, 64 * S), Image.NEAREST)
        W.paste(im, (c * 66 * S, r * 66 * S), im)
W.save('out/tmp/zoom.png')
