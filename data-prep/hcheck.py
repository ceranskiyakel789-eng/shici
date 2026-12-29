
import json
from hetero import H
us=json.load(open("data/us_gold.json")); gb=json.load(open("data/gb_gold.json"))
for w,vs in H.items():
    for acc,d,i in (("us",us,4),("uk",gb,5)):
        g=d.get(w); vals=set(g.values()) if isinstance(g,dict) else {g}
        for v in vs:
            if v[i] not in vals: print(w,acc,v[i],"gold:",g)
