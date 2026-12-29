
import json, os, numpy as np
from kokoro import synth, save
us=json.load(open("data/us_gold.json")); gb=json.load(open("data/gb_gold.json"))
P=json.load(open("phon.json"))
def trim(a):
    idx=np.where(np.abs(a)>0.01)[0]
    if len(idx)==0: return a
    a=a[max(0,idx[0]-1200):idx[-1]+2400]
    m=np.abs(a).max(); return a*(0.7/m) if m>0 else a
for acc,g in (("us",us),("uk",gb)):
    d=f"../app/public/phonemes/{acc}"; os.makedirs(d,exist_ok=True)
    for p in P:
        if p["s"] in ("ɛ","ɔ") or not p[acc]: continue
        ph=p[acc]
        if "ˈ" not in ph and ph[0] not in "əiu": ph=ph.replace("ə","ˈə") if not ph.startswith("ə") else "ˈ"+ph
        elif "ˈ" not in ph: ph="ˈ"+ph
        a=trim(synth(ph+".",acc,0.85))
        save(a,f"{d}/{p['id']}.mp3","32k")
        e=g.get(p["ex"]); e=e["DEFAULT"] if isinstance(e,dict) else e
        if e: save(trim(synth(e+".",acc,0.95)),f"{d}/{p['id']}w.mp3","32k")
        else: print("missing",p["ex"])
print("ok")
