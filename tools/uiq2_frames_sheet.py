"""UIQ2: 막 프레임 9-slice 비교 시트(×3). usage: python3 tools/uiq2_frames_sheet.py out.png id [id ...]"""
import sys
from PIL import Image, ImageDraw

SLICE = 8


def nine(src, w, h):
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sw, sh = src.size
    parts = {
        (0, 0): ((0, 0, SLICE, SLICE), (0, 0)), (2, 0): ((sw - SLICE, 0, sw, SLICE), (w - SLICE, 0)),
        (0, 2): ((0, sh - SLICE, SLICE, sh), (0, h - SLICE)), (2, 2): ((sw - SLICE, sh - SLICE, sw, sh), (w - SLICE, h - SLICE)),
    }
    for box, pos in parts.values():
        out.paste(src.crop(box), pos)
    top = src.crop((SLICE, 0, sw - SLICE, SLICE)).resize((w - 2 * SLICE, SLICE), Image.NEAREST)
    bot = src.crop((SLICE, sh - SLICE, sw - SLICE, sh)).resize((w - 2 * SLICE, SLICE), Image.NEAREST)
    lef = src.crop((0, SLICE, SLICE, sh - SLICE)).resize((SLICE, h - 2 * SLICE), Image.NEAREST)
    rig = src.crop((sw - SLICE, SLICE, sw, sh - SLICE)).resize((SLICE, h - 2 * SLICE), Image.NEAREST)
    mid = src.crop((SLICE, SLICE, sw - SLICE, sh - SLICE)).resize((w - 2 * SLICE, h - 2 * SLICE), Image.NEAREST)
    out.paste(top, (SLICE, 0)); out.paste(bot, (SLICE, h - SLICE)); out.paste(lef, (0, SLICE)); out.paste(rig, (w - SLICE, SLICE)); out.paste(mid, (SLICE, SLICE))
    return out


out = sys.argv[1]
ids = sys.argv[2:]
W, H, S = 72, 44, 3
cols = 4
rows = (len(ids) + cols - 1) // cols
sheet = Image.new("RGB", ((W + 8) * cols * S, (H + 14) * rows * S), (20, 14, 40))
d = ImageDraw.Draw(sheet)
for i, fid in enumerate(ids):
    img = Image.open("assets/ui/%s.png" % fid).convert("RGBA")
    p = nine(img, W, H).resize((W * S, H * S), Image.NEAREST)
    x, y = (i % cols) * (W + 8) * S + 4 * S, (i // cols) * (H + 14) * S + 4 * S
    sheet.paste(p, (x, y), p)
    d.text((x, y + H * S + 2), fid.replace("ui_frame_", ""), fill=(255, 255, 255))
sheet.save(out)
print(out, sheet.size)
