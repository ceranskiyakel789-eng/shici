
import pickle
U,UV,K,KV=pickle.load(open("data/audio_sel.pkl","rb"))
for k in [("record","noun"),("record","verb"),("present","adjective"),("present","verb"),("lead","guide"),("lead","metal"),("suspect","verb"),("use","noun")]: print(UV[k]["name"])
for k in [("suspect","noun"),("suspect","verb"),("content","noun"),("content","verb"),("export","noun"),("project","verb"),("contract","noun")]: print(KV[k]["name"])
print(K["animal"][1]["url"])
print(U["survive"][1]["url"])
