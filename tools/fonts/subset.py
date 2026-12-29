#!/usr/bin/env python3
"""UIQ5: Pretendard(SIL OFL 1.1) → assets/fonts/Pretendard{Regular,SemiBold}.woff2 서브셋.

사용: python3 -I tools/fonts/subset.py <pretendard-1.3.9.tgz>   (npm pack pretendard 로 받은 tgz, 임시 폴더에 풀어 쓴다)
글자 집합 = ASCII + KS X 1001 한글 2,350자 + 게임 데이터·소스에서 실제 쓰는 모든 글자 + 기호.
레이아웃 기능은 tnum(숫자 폭 고정)·kern 만 남긴다. 번들 증가 ≤ 700KB 가 목표.
"""
import io, os, re, sys, tarfile
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'fonts')
WEIGHTS = {'Regular': 'Pretendard-Regular.otf', 'SemiBold': 'Pretendard-SemiBold.otf'}


def ksx1001():
    s = set()
    for hi in range(0xB0, 0xC9):
        for lo in range(0xA1, 0xFF):
            try:
                s.add(bytes([hi, lo]).decode('euc-kr'))
            except UnicodeDecodeError:
                pass
    return s


def used_chars():
    s = set()
    pat = re.compile(r'[^\x00-\x7f]')
    for sub in ('data', 'src', 'assets/lang'):
        for dp, dn, fn in os.walk(os.path.join(ROOT, sub)):
            for f in fn:
                if f.endswith(('.json', '.js', '.mjs', '.html', '.md')):
                    try:
                        t = open(os.path.join(dp, f), encoding='utf-8').read()
                    except Exception:
                        continue
                    s.update(pat.findall(t))
    return s


def bake_tnum(font):
    """canvas 는 font-feature-settings 를 못 켠다 → tnum(숫자 폭 고정) 대체 글리프를 기본 cmap 에 굽는다."""
    gsub = font['GSUB'].table
    lookups = set()
    for fr in gsub.FeatureList.FeatureRecord:
        if fr.FeatureTag == 'tnum':
            lookups.update(fr.Feature.LookupListIndex)
    sub = {}
    for i in sorted(lookups):
        for st in gsub.LookupList.Lookup[i].SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if hasattr(st, 'mapping'):
                sub.update(st.mapping)
    n = 0
    for table in font['cmap'].tables:
        for cp, gname in list(table.cmap.items()):
            if gname in sub:
                table.cmap[cp] = sub[gname]
                n += 1
    return n


def main():
    tgz = sys.argv[1]
    want = set(chr(c) for c in range(0x20, 0x7f)) | ksx1001() | used_chars() | set('×·☀☾◆▶★☆…→←↑↓±−–—「」『』“”‘’△▽○●■□♥♡✓✕')
    os.makedirs(OUT, exist_ok=True)
    with tarfile.open(tgz) as tf:
        for name, member in WEIGHTS.items():
            data = tf.extractfile('package/dist/public/static/' + member).read()
            if name == 'Regular':
                lic = tf.extractfile('package/dist/LICENSE.txt').read()
                open(os.path.join(OUT, 'LICENSE-Pretendard.txt'), 'wb').write(lic)
            font = TTFont(io.BytesIO(data))
            if name == 'SemiBold':
                print('tnum baked', bake_tnum(font))
            cmap = set(font.getBestCmap().keys())
            keep = sorted(ord(c) for c in want if ord(c) in cmap)
            opts = subset.Options()
            opts.flavor = 'woff2'
            opts.layout_features = ['tnum', 'kern', 'ccmp', 'locl']
            opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
            opts.notdef_outline = True
            opts.hinting = False
            opts.desubroutinize = True
            sub = subset.Subsetter(opts)
            sub.populate(unicodes=keep)
            sub.subset(font)
            dst = os.path.join(OUT, f'Pretendard{name}.woff2')
            font.flavor = 'woff2'
            font.save(dst)
            print(name, len(keep), 'glyphs', os.path.getsize(dst), 'bytes')


main()
