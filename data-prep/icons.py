
from PIL import Image, ImageDraw, ImageFont
import os
d="/workspace/vocab-site/app/public/icons"; os.makedirs(d,exist_ok=True)
def make(sz, name, pad=0):
    im=Image.new("RGB",(sz,sz),(38,92,110))
    dr=ImageDraw.Draw(im)
    f=ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", int(sz*(0.5 if pad else 0.6)), index=2)
    dr.text((sz/2,sz/2),"拾",font=f,fill=(246,242,234),anchor="mm")
    im.save(f"{d}/{name}")
make(192,"icon-192.png"); make(512,"icon-512.png"); make(512,"maskable-512.png",1); make(180,"apple-touch-icon.png")
