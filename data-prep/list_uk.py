
from commons import *
import collections, re
for cat in ["Category:British English pronunciation","Category:Lingua Libre pronunciation-other (Q7979)"]:
    d=allq(dict(action="query", list="categorymembers", cmtitle=cat, cmlimit=500, cmtype="file"), "categorymembers")
    json.dump([x["title"] for x in d], open("data/"+re.sub(r"\W","_",cat)+".json","w"))
    c=collections.Counter(re.sub(r"-[^-]*$","",x["title"]) if x["title"].startswith("File:LL") else x["title"][:11] for x in d)
    print(cat, len(d), c.most_common(20), flush=True)
d=q(dict(action="query", prop="categoryinfo", titles="Category:Lingua Libre pronunciation by Vealhurl|Category:Lingua Libre pronunciation by I learned some phrases|Category:Lingua Libre pronunciation by Soundguys"))
print(d)
