
from rapidocr import RapidOCR
import sys
e = RapidOCR()
r = e("../wordlist.png")
for b,t,s in zip(r.boxes, r.txts, r.scores):
    print(int(b[0][0]), int(b[0][1]), t, round(float(s),2))
