
import json, collections
for f in ["us_gold","gb_gold"]:
    d=json.load(open(f"data/{f}.json"))
    dicts={k:v for k,v in d.items() if isinstance(v,dict)}
    print(f, len(dicts), collections.Counter(t for v in dicts.values() for t in v))
    for w in "live close wind use object content tear minute bow row desert produce conduct contract permit refuse subject project increase decrease export import rebel wound bass dove sow house excuse separate estimate graduate moderate deliberate alternate associate appropriate duplicate elaborate intimate advocate articulate approximate aggregate delegate console converse digest insult protest progress recall reject survey suspect transfer transport upset convert conflict contest contrast convict extract insert invalid perfect polish resume second does entrance number resign the a to of and is are was were have has do you he she it we they my me I".split():
        print(w, d.get(w), end=" | ")
    print()
    chars=collections.Counter(c for v in d.values() for s in (v.values() if isinstance(v,dict) else [v]) if s for c in s)
    print("".join(sorted(chars)))
    for w in "hair here poor fire car bird go now boy day see sit cat cut father thought book food about water button little".split():
        print(w, d.get(w), end=" | ")
    print()
