import json, glob
# Which pronunciation variant each heteronym example sentence illustrates (hand-checked).
EXV = {"advocate":"v","appropriate":"a","approximate":"a","articulate":"a","associate":"v","attribute":"v","bass":"a","bow":"v","close":"a","combine":"v","conduct":"n","console":"v","content":"a","contest":"n","contract":"n","convert":"v","decrease":"v","deliberate":"a","desert":"n","dove":"n","elaborate":"v","entrance":"n","excuse":"n","graduate":"v","house":"n","impact":"n","import":"v","increase":"n","invalid":"a","lead":"v","live":"v","minute":"n","moderate":"a","object":"v","perfect":"a","permit":"v","present":"n","produce":"v","progress":"n","project":"n","protest":"v","read":"v","recall":"v","record":"n","refuse":"v","reject":"v","resume":"n","row":"n","separate":"a","subject":"n","suspect":"v","tear":"n","transfer":"n","transport":"v","upset":"a","use":"n","wind":"n","wound":"n"}
REPLACE = {"lead": [2910, "lead"], "wound": [851, "wound"]}
DROP = {"abuse"}
for f in glob.glob("../app/public/data/d/*.json"):
    d = json.load(open(f)); ch = False
    for w, e in d.items():
        if w in DROP and "e" in e: del e["e"]; ch = True
        if w in REPLACE: e["e"] = REPLACE[w]; ch = True
        if w in EXV and "e" in e: e["ev"] = EXV[w]; ch = True
    if ch: json.dump(d, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
