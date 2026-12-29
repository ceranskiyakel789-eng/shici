
import json, collections, pickle, re
from urllib.parse import unquote
entries,_,_=pickle.load(open("data/dict.pkl","rb"))
rows=[json.loads(l) for l in open("hf/metadata.jsonl")]
print(collections.Counter(t for r in rows for t in r["audio_tags"]).most_common(40))
print(collections.Counter(r["ipa_audio_pairing"] for r in rows))
US={"US","General-American","GA","American","United-States"}
UK={"UK","Received-Pronunciation","RP","British","Southern-England","England","Standard-Southern-British","SSB","London","Berkshire"}
def acc(r):
    t=set(r["audio_tags"])
    u=bool(t&US); k=bool(t&UK)
    if u and not k: return "us"
    if k and not u: return "uk"
print(collections.Counter(acc(r) for r in rows))
by=collections.defaultdict(dict)
for r in rows:
    a=acc(r)
    if a: by[a].setdefault(r["word"].lower(),[]).append(r)
for a in by:
    ks=[k for k in by[a] if k in entries]
    print(a,len(by[a]),len(ks), sum(1 for k in ks if entries[k].get("r",99999)<=6000 or any(t in entries[k].get("g","").split() for t in ("zk","gk","cet4"))))
sample="survive brave sail animal internet science act shower airline extremely sell plant video but happen during sneaker chore republic horrible range judge race fine suspect madam atm greedy pumpkin arrange abandon ability accurate".split()
for a in by: print(a,[w for w in sample if w in by[a]])
for w in "record present lead read live close wind use object content tear minute".split():
    for a in by:
        for r in by[a].get(w,[]): print(w,a,r["pos"],r["ipa"],r["audio_filename"],r["ipa_audio_pairing"], r["audio_raw_tags"])
print(collections.Counter(re.sub(r"-[^-]*$","",r["audio_filename"])[:30] for k in by["uk"].values() for r in k).most_common(10))
print(collections.Counter(r["audio_filename"][:6] for k in by["us"].values() for r in k).most_common(10))
