
import json, numpy as np, onnxruntime as ort, wave, subprocess, os
D=os.path.dirname(os.path.abspath(__file__))+"/kokoro/"
tok=json.load(open(D+"tokenizer.json"))
vocab=tok["model"]["vocab"]
sess=ort.InferenceSession(D+"model.onnx", providers=["CPUExecutionProvider"])
voices={"us":np.fromfile(D+"af_heart.bin",dtype=np.float32).reshape(-1,1,256),"uk":np.fromfile(D+"bf_emma.bin",dtype=np.float32).reshape(-1,1,256)}
def synth(ph, acc="us", speed=1.0):
    ids=[vocab[c] for c in ph if c in vocab][:510]
    style=voices[acc][len(ids)]
    out=sess.run(None, {"input_ids":np.array([[0,*ids,0]],dtype=np.int64),"style":style.astype(np.float32),"speed":np.array([speed],dtype=np.float32)})[0]
    return out.reshape(-1)
def save(a, path, br="40k"):
    pcm=(np.clip(a,-1,1)*32767).astype(np.int16).tobytes()
    subprocess.run(["ffmpeg","-y","-loglevel","error","-f","s16le","-ar","24000","-ac","1","-i","-","-b:a",br,path],input=pcm,check=True)
if __name__=="__main__":
    print([(i.name,i.shape,i.type) for i in sess.get_inputs()])
    a=synth("səɹvˈIv.","us"); print(len(a)/24000, float(np.abs(a).max()))
    save(a,"/tmp/k.mp3")
    b=synth("ɹəkˈɔɹd.","us",0.9); print(len(b)/24000)
