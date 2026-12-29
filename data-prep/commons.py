
import json, sys, time
from urllib import request, parse
UA="VocabSiteBuilder/1.0 (https://example.org; vocab@example.org)"
def q(params):
    url = "https://commons.wikimedia.org/w/api.php?" + parse.urlencode(dict(params, format="json", formatversion=2))
    for i in range(6):
        try:
            req = request.Request(url, headers={"User-Agent": UA})
            d = json.load(request.urlopen(req, timeout=60))
            time.sleep(0.3)
            return d
        except Exception as e:
            print(e, file=sys.stderr, flush=True); time.sleep(5*(i+1))
    raise RuntimeError("fail")
def allq(params, key):
    out=[]; cont={}
    while True:
        d=q(dict(params, **cont))
        out += d.get("query",{}).get(key,[])
        if "continue" not in d: return out
        cont=d["continue"]
