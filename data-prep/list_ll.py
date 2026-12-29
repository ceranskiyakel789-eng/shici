
from commons import *
for sp in ["Vealhurl","Soundguys","I learned some phrases"]:
    d=allq(dict(action="query", list="allimages", aiprefix=f"LL-Q1860 (eng)-{sp}-", ailimit=500, aiprop="url|size|user"), "allimages")
    json.dump(d, open(f"data/LL-{sp}.json","w")); print(sp,len(d),flush=True)
for sp in ["Soundguys","Jellyman305"]:
    d=allq(dict(action="query", list="allimages", aiprefix=f"LL-Q7979-{sp}-", ailimit=500, aiprop="url|size|user"), "allimages")
    json.dump(d, open(f"data/LL7979-{sp}.json","w")); print(sp,len(d),flush=True)
