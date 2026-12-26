import glob
from PIL import Image
fs = sorted(glob.glob('assets/**/event_*.png', recursive=True))
S = 3
sheet = Image.new('RGBA', (5*64*S, 5*64*S))
for i, f in enumerate(fs[:25]):
    im = Image.open(f).convert('RGBA').resize((64*S, 64*S), Image.NEAREST)
    sheet.paste(im, ((i % 5)*64*S, (i//5)*64*S))
sheet.save('out/rd_pick/events_final.png')
print(len(fs))
