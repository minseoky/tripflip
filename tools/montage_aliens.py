import json,glob,os
from PIL import Image
ids=list(json.load(open('data/rd/picks_aliens.json'))['picks'])
fs=[]
for i in ids:
    g=glob.glob('assets/**/%s.png'%i,recursive=True)
    if g: fs.append(g[0])
W=7;S=3
sh=Image.new('RGBA',(W*64*S,((len(fs)+W-1)//W)*64*S),(40,40,70,255))
for n,f in enumerate(fs):
    im=Image.open(f).convert('RGBA');im=im.resize((im.width*S,im.height*S),0)
    sh.alpha_composite(im,((n%W)*64*S,(n//W)*64*S))
sh.save('out/aliens_final.png');print(len(fs))
