import json, sys, time
from urllib import request, parse
def q(params):
    url = "https://commons.wikimedia.org/w/api.php?" + parse.urlencode(dict(params, format="json"))
    for i in range(5):
        try:
            req = request.Request(url, headers={"User-Agent": "VocabSiteBuilder/1.0 (personal educational project)"})
            return json.load(request.urlopen(req, timeout=60))
        except Exception as e:
            print(e, file=sys.stderr); time.sleep(3*(i+1))
for prefix in ["En-us-", "En-uk-", "En-gb-"]:
    out = []
    cont = {}
    while True:
        d = q(dict(action="query", list="allimages", aiprefix=prefix, ailimit=500, aiprop="url|size|user", **cont))
        out += d["query"]["allimages"]
        if "continue" not in d: break
        cont = d["continue"]
    json.dump(out, open(f"data/{prefix}.json","w"))
    print(prefix, len(out), sum(x.get("size",0) for x in out))
