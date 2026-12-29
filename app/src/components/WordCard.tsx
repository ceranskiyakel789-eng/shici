import { useEffect, useRef, useState, type ReactNode } from 'react';
import { compare, describe, playRecording, playSentence, playUrl, playWord, stopAll, type Source } from '../lib/audio';
import { lookup, similarWords } from '../lib/dict';
import { exampleOf, posOf, pronSource, pronunciations, syllabify, sylText, tokenize } from '../lib/ipa';
import { PHONEME_MAP, type Phoneme } from '../lib/phonemes';
import { useStore } from '../lib/store';
import type { Accent, Word } from '../lib/types';
import { Icon, Sheet, usePlaying } from './ui';

export function useSpeak() {
  const { s, toast } = useStore();
  const [engine, setEngine] = useState<string | null>(null);
  const speak = async (w: Word, acc: Accent = s.settings.accent, o: { rate?: number; times?: number; tag?: string } = {}) => {
    try { const r = await playWord(w, acc, { ...o, settings: s.settings }); setEngine(r.kind === 'human' ? '真人发音' : '合成发音 · ' + r.engine); return r; }
    catch (e: any) { toast(e?.message || '发音播放失败'); return null; }
  };
  return { speak, engine };
}

export function PhonemeSheet({ p, acc, onClose }: { p: Phoneme; acc: Accent; onClose: () => void }) {
  const { toast } = useStore();
  const a: Accent = p[acc] ? acc : p.us ? 'us' : 'uk';
  const play = (w = false) => playUrl(`phonemes/${a}/${p.id}${w ? 'w' : ''}.mp3`, 'ph').catch((e) => toast(e.message));
  useEffect(() => { play(); }, [p.id]);
  return <Sheet title={`/${p.s}/ 怎么读`} onClose={onClose}>
    <div className="ph-sheet">
      <div className="ph-big">{p.s}</div>
      <p className="ph-guide">{p.g}</p>
      <div className="row wrap">
        <button className="btn primary" onClick={() => play()}><Icon n="sound" />听这个音</button>
        <button className="btn" onClick={() => play(true)}><Icon n="sound" />例词 {p.ex}</button>
      </div>
      <p className="muted small">音素示范和例词均为合成发音（Kokoro）。{!p.v && '辅音很难单独发出，示范时会带一个很轻的元音。'}</p>
    </div>
  </Sheet>;
}

export function IpaLine({ m, acc }: { m: string; acc: Accent }) {
  const [sel, setSel] = useState<Phoneme | null>(null);
  const words = syllabify(tokenize(m, acc));
  return <>
    <div className="ipa" aria-label="音标">
      <span className="slash">/</span>
      {words.map((ws, wi) => <span key={wi} className="ipa-word">
        {ws.map((sy, si) => <span key={si} className={'syl' + (sy.st === 1 && ws.length > 1 ? ' stress' : '')}>
          {ws.length > 1 && sy.st > 0 && <span className="st">{sy.st === 1 ? 'ˈ' : 'ˌ'}</span>}
          {sy.ph.map((p, pi) => <button key={pi} className={'ph' + (p.v ? ' v' : '')} onClick={() => { const x = PHONEME_MAP.get(p.s); if (x) setSel(x); }} title={`查看 /${p.s}/ 的读法`}>{p.s}</button>)}
        </span>)}
      </span>)}
      <span className="slash">/</span>
    </div>
    {sel && <PhonemeSheet p={sel} acc={acc} onClose={() => setSel(null)} />}
  </>;
}

export function Syllables({ m, acc }: { m: string; acc: Accent }) {
  const words = syllabify(tokenize(m, acc));
  const total = words.reduce((a, w) => a + w.length, 0);
  if (total <= 1) return <div className="sylls"><span className="muted">单音节词</span></div>;
  return <div className="sylls" aria-label="音节与重音">
    {words.map((ws, wi) => <span key={wi} className="syll-word">
      {ws.map((sy, si) => <span key={si} className={'syll' + (sy.st === 1 ? ' s1' : sy.st === 2 ? ' s2' : '')}>{sylText(sy, false)}</span>)}
    </span>)}
    <span className="muted small">{total} 个音节{words.some((w) => w.length > 1 && w.some((x) => x.st === 1)) ? '，加粗处重读' : ''}</span>
  </div>;
}

export function Recorder({ word, acc }: { word: Word; acc: Accent }) {
  const { s, toast } = useStore();
  const [state, setState] = useState<'idle' | 'rec'>('idle');
  const [rec, setRec] = useState<Blob | null>(null);
  const mr = useRef<MediaRecorder | null>(null);
  useEffect(() => { setRec(null); return () => { mr.current?.stream.getTracks().forEach((t) => t.stop()); }; }, [word.id]);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { toast('当前浏览器不支持录音（需要 HTTPS 或本机地址）'); return; }
    try {
      stopAll();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream); const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(new Blob(chunks, { type: r.mimeType })); setState('idle'); };
      mr.current = r; r.start(); setState('rec');
      setTimeout(() => { if (r.state === 'recording') r.stop(); }, 8000);
    } catch { toast('无法使用麦克风，请在浏览器设置中允许录音权限'); }
  };
  return <div className="recorder">
    {state === 'rec'
      ? <button className="chip danger" onClick={() => mr.current?.stop()}><Icon n="stop" size={16} />停止录音</button>
      : <button className="chip" onClick={start}><Icon n="mic" size={16} />{rec ? '重新跟读' : '跟读录音'}</button>}
    {rec && state === 'idle' && <>
      <button className="chip" onClick={() => playRecording(rec).catch((e) => toast(e.message))}><Icon n="play" size={16} />我的录音</button>
      <button className="chip" onClick={() => compare(word, acc, rec, s.settings).catch((e) => toast(e.message))}><Icon n="swap" size={16} />原音对比</button>
      <span className="muted small">请自己对比听感，本应用不提供发音评分。</span>
    </>}
  </div>;
}

export function Pronunciation({ word, compact }: { word: Word; compact?: boolean }) {
  const { s, updateWord } = useStore();
  const [acc, setAcc] = useState<Accent>(s.settings.accent);
  const [src, setSrc] = useState<Source | null>(null);
  const { speak, engine } = useSpeak();
  const playing = usePlaying();
  const { list, current } = pronunciations(word, acc);
  useEffect(() => { let on = true; describe(word, acc).then((x) => on && setSrc(x)); return () => { on = false; }; }, [word.id, word.variant, acc, word.dict]);
  const other: Accent = acc === 'us' ? 'uk' : 'us';
  const [fell, setFell] = useState<string | null>(null);
  const say = async (w: Word, a: Accent, o: { rate?: number; times?: number } = {}) => {
    const r = await speak(w, a, o);
    if (r) setFell(r.kind === 'synth' ? a + (w.variant || '') : null);
  };
  const shown: Source | null = src && src.kind === 'human' && fell === acc + (word.variant || '') ? { kind: 'synth', label: '合成发音', detail: '真人录音加载失败，已改用合成发音' } : src;
  const isPlaying = playing === word.id;
  return <div className="pron">
    <div className="pron-main">
      <button className={'speak' + (isPlaying ? ' playing' : '')} onClick={() => say(word, acc)} aria-label="播放发音" data-testid="speak"><Icon n="sound" size={26} /></button>
      <div className="pron-ipa">
        {current ? <IpaLine m={current.m} acc={acc} /> : word.teacherIpa ? <div className="ipa plain">/{word.teacherIpa}/<span className="muted small">（导入时提供）</span></div> : <div className="muted small">暂无可靠的{acc === 'us' ? '美式' : '英式'}音标</div>}
        <div className="pron-meta">
          <button className="acc" onClick={() => { setAcc(other); say(word, other); }} aria-label="切换口音" data-testid="accent">{acc === 'us' ? '美' : '英'}<Icon n="swap" size={12} /></button>
          {shown && (shown.url ? <a className={'src ' + shown.kind} href={shown.url} target="_blank" rel="noreferrer" title={shown.detail} data-testid="audio-src">{shown.label}</a> : <span className={'src ' + shown.kind} title={shown.detail} data-testid="audio-src">{shown.label}</span>)}
        </div>
      </div>
    </div>
    {current && <Syllables m={current.m} acc={acc} />}
    {list.length > 1 && <div className="variants">
      <span className="muted small">多音词</span>
      {list.map((v) => <button key={v.id} className={'chip sm' + (v.id === current?.id ? ' on' : '')} onClick={() => { const n = { ...word, variant: v.id }; updateWord(n); say(n, acc); }}>{v.label}</button>)}
    </div>}
    {!compact && <div className="row wrap pron-tools">
      <button className="chip" onClick={() => say(word, acc, { rate: 0.75 })} data-testid="slow"><Icon n="slow" size={16} />慢速 0.75×</button>
      <button className="chip" onClick={() => say(word, acc, { times: Math.max(2, s.settings.repeat) })} data-testid="repeat"><Icon n="repeat" size={16} />重复 {Math.max(2, s.settings.repeat)} 遍</button>
      <button className="chip" onClick={() => { setAcc(other); say(word, other); }} data-testid="other-accent">{other === 'us' ? '听美音' : '听英音'}</button>
      <Recorder word={word} acc={acc} />
    </div>}
    {engine && !compact && <div className="muted small engine" data-testid="engine">刚才播放：{engine}</div>}
  </div>;
}

export function Example({ word }: { word: Word }) {
  const { s, toast } = useStore();
  const playing = usePlaying();
  const ex = exampleOf(word);
  if (!ex) return null;
  const [en, zh, , tok] = ex;
  const i = en.search(new RegExp(`\\b${tok.replace(/[^A-Za-z']/g, '')}\\b`));
  return <div className="example">
    <div className="ex-en">
      {i >= 0 ? <>{en.slice(0, i)}<b>{tok}</b>{en.slice(i + tok.length)}</> : en}
    </div>
    <div className="ex-zh">{zh}</div>
    <button className={'link' + (playing === 'ex' ? ' on' : '')} onClick={() => playSentence(en, s.settings.accent, { settings: s.settings, tag: 'ex' }).catch((e) => toast(e.message))} data-testid="speak-ex"><Icon n="sound" size={16} />朗读例句<span className="muted">（合成发音）</span></button>
  </div>;
}

export function Meaning({ word }: { word: Word }) {
  const t = word.dict?.t || [];
  const pos = posOf(word);
  return <div className="meaning">
    {word.teacher ? <>
      <div className="m-label">老师要求掌握</div>
      <div className="m-main">{word.pos && <span className="pos">{word.pos}</span>}{word.teacher}</div>
      {t.length > 0 && <div className="m-sub"><div className="m-label">词典核心释义</div>{t.slice(0, 2).map(([p, m], i) => <div key={i}><span className="pos">{p}</span>{m}</div>)}</div>}
    </> : t.length ? <>
      <div className="m-main">{pos && <span className="pos">{t[0][0] || pos}</span>}{t[0][1]}</div>
      {t.length > 1 && <div className="m-sub">{t.slice(1, 3).map(([p, m], i) => <div key={i}><span className="pos">{p}</span>{m}</div>)}</div>}
    </> : <div className="muted">词典中没有这个词的释义，可以在词库里补充。</div>}
  </div>;
}

export function More({ word }: { word: Word }) {
  const [open, setOpen] = useState(false);
  const [sim, setSim] = useState<[string, string][]>([]);
  const d = word.dict;
  useEffect(() => {
    if (!open) return;
    let on = true;
    (async () => {
      const ws = await similarWords(word.text).catch(() => []);
      const r = await Promise.all(ws.map(async (w) => [w, (await lookup(w))?.t[0]?.[1] || ''] as [string, string]));
      if (on) setSim(r);
    })();
    return () => { on = false; };
  }, [open, word.id]);
  const forms = d?.x ? Object.entries(d.x).filter(([, v], i, a) => a.findIndex((x) => x[1] === v) === i) : [];
  const FL: Record<string, string> = { p: '过去式', d: '过去分词', i: '现在分词', 3: '第三人称单数', s: '复数', r: '比较级', t: '最高级' };
  return <div className="more">
    <button className="more-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '收起' : '展开更多'}<Icon n="down" size={16} /></button>
    {open && <div className="more-body">
      {d?.c?.length ? <Sec t="常见搭配">{d.c.map(([a, b]) => <div key={a} className="kv"><b>{a}</b><span>{b}</span></div>)}</Sec> : null}
      {d?.d?.length ? <Sec t="派生词">{d.d.map(([a, b]) => <div key={a} className="kv"><b>{a}</b><span>{b}</span></div>)}</Sec> : null}
      {d?.f?.length ? <Sec t="易混淆词">{d.f.map(([a, b]) => <div key={a} className="kv"><b>{a}</b><span>{b}</span></div>)}</Sec> : null}
      {sim.length ? <Sec t="拼写相近">{sim.map(([a, b]) => <div key={a} className="kv"><b>{a}</b><span>{b}</span></div>)}</Sec> : null}
      {d?.m ? <Sec t="构词与记忆"><p>{d.m}</p></Sec> : null}
      {forms.length ? <Sec t="词形变化"><div className="forms">{forms.map(([k, v]) => <span key={k}><i>{FL[k]}</i> {v}</span>)}</div></Sec> : null}
      {d?.t && d.t.length > 2 ? <Sec t="全部释义">{d.t.map(([p, m], i) => <div key={i}><span className="pos">{p}</span>{m}</div>)}</Sec> : null}
      {word.note ? <Sec t="我的笔记"><p>{word.note}</p></Sec> : null}
      <p className="muted small">释义：ECDICT{exampleOf(word) ? <> · 例句：<a href={'https://tatoeba.org/zh-cn/sentences/show/' + d!.ex![2]} target="_blank" rel="noreferrer">Tatoeba #{d!.ex![2]}</a></> : ''} · 音标：{pronSource(d, 'us') || '无'} / {pronSource(d, 'uk') || '无'} · 音节按音标规则划分</p>
    </div>}
  </div>;
}
function Sec({ t, children }: { t: string; children: ReactNode }) { return <div className="sec"><h4>{t}</h4>{children}</div>; }

export function FavButton({ word }: { word: Word }) {
  const { updateWord } = useStore();
  return <button className={'icon-btn fav' + (word.favorite ? ' on' : '')} aria-label={word.favorite ? '取消收藏' : '收藏'} aria-pressed={word.favorite} onClick={() => updateWord({ ...word, favorite: !word.favorite })}><Icon n="star" fill={word.favorite} /></button>;
}

export function WordView({ word, compact }: { word: Word; compact?: boolean }) {
  return <div className="wordview">
    <div className="wv-head"><h1 className="word" lang="en" data-testid="word">{word.text}</h1><FavButton word={word} /></div>
    <Pronunciation word={word} compact={compact} />
    <Meaning word={word} />
    <Example word={word} />
    <More word={word} />
  </div>;
}
