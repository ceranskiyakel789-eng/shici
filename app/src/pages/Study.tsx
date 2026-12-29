import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { Example, Meaning, More, Pronunciation, WordView, useSpeak } from '../components/WordCard';
import { Empty, Icon, Sheet, go, usePlaying } from '../components/ui';
import { describe, stopAll, type Source } from '../lib/audio';
import { exampleOf, posOf } from '../lib/ipa';
import { checkCloze, cloze, diff, isCorrect, target } from '../lib/spell';
import { GRADES, SKILL_LABEL, cardId, fmtInterval, newCard, preview } from '../lib/srs';
import { useStore } from '../lib/store';
import { MODE_LABEL, meaningOf, requeue } from '../lib/study';
import type { Grade, Session, SessionItem, Word } from '../lib/types';

export function useStudyTimer() {
  const { addTime } = useStore();
  useEffect(() => {
    let last = Date.now(); let active = Date.now();
    const touch = () => { active = Date.now(); };
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - active < 90000) addTime(Math.min(now - last, 15000));
      last = now;
    };
    const id = setInterval(tick, 5000);
    const evs = ['pointerdown', 'keydown', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    return () => { clearInterval(id); tick(); evs.forEach((e) => window.removeEventListener(e, touch)); };
  }, [addTime]);
}

export function Study() {
  const { s, setSession, record, markLearned } = useStore();
  const sess = s.session;
  const [help, setHelp] = useState(false);
  const busy = useRef(false);
  useStudyTimer();
  useEffect(() => () => stopAll(), []);

  if (!sess) return <div className="study"><Empty icon="book" title="当前没有进行中的学习" action={<button className="btn primary" onClick={() => go('home')}>回到首页</button>} /></div>;
  const it = sess.queue[sess.pos];
  const word = it && s.words.get(it.wordId);

  const advance = async (n: Session) => {
    n.pos += 1;
    while (n.pos < n.queue.length && !s.words.has(n.queue[n.pos].wordId)) n.pos++;
    n.revealed = false;
    if (n.pos >= n.queue.length) n.finished = true;
    await setSession(n);
  };
  const onLearned = async () => {
    if (busy.current) return; busy.current = true;
    try { await markLearned(it.wordId); await advance({ ...sess, queue: [...sess.queue] }); } finally { busy.current = false; }
  };
  const onGrade = async (g: Grade, correct: boolean, ms: number, answer?: string) => {
    if (busy.current) return; busy.current = true;
    try {
      if (it.isNew && !s.cards.has(cardId(it.wordId, it.skill))) await markLearned(it.wordId);
      const n: Session = { ...sess, queue: [...sess.queue], wrong: [...sess.wrong] };
      const log = await record({ wordId: it.wordId, skill: it.skill, mode: it.mode, grade: g, correct, first: it.attempt === 0, scheduled: it.scheduled, ms, answer, sessionId: sess.id });
      if (it.attempt === 0) { n.done++; if (correct) n.correct++; }
      if (!correct && !n.wrong.includes(it.wordId)) n.wrong.push(it.wordId);
      const stillLearning = it.scheduled && log.nextDue !== undefined && log.nextDue - log.at < 60 * 60000;
      if ((g === 1 || stillLearning) && it.attempt < 4) requeue(n, it, g === 1 ? 3 : 5);
      await advance(n);
    } finally { busy.current = false; }
  };

  if (sess.finished || !it || !word) {
    return <div className="study">
      <div className="summary card">
        <div className="sum-icon"><Icon n="check" size={32} /></div>
        <h2>{sess.title}完成</h2>
        <p className="muted">本轮共 {sess.done} 次首次作答，答对 {sess.correct} 次。</p>
        {sess.wrong.length > 0 && <div className="sum-wrong"><h4>需要再留意的词</h4><div className="tags">{sess.wrong.map((id) => s.words.get(id)).filter(Boolean).map((w) => <span key={w!.id} className="tag">{w!.text}</span>)}</div></div>}
        <button className="btn primary wide" onClick={async () => { await setSession(null); go('home'); }} data-testid="finish">完成</button>
      </div>
    </div>;
  }

  const pct = Math.round((sess.pos / sess.queue.length) * 100);
  return <div className="study">
    <header className="study-top">
      <button className="icon-btn" onClick={() => go('home')} aria-label="退出并保存" data-testid="exit-study"><Icon n="close" /></button>
      <div className="progress"><div style={{ width: pct + '%' }} /></div>
      <span className="count" data-testid="progress">{sess.pos + 1}/{sess.queue.length}</span>
      <button className="icon-btn" onClick={() => setHelp(true)} aria-label="评分说明"><Icon n="info" /></button>
    </header>
    <div className="mode-line">
      <span className="mode-pill" data-testid="mode" data-mode={it.mode}>{MODE_LABEL[it.mode]}</span>
      {it.attempt > 0 && <span className="mode-pill warn">再练一次</span>}
      {it.mode !== 'learn' && <span className="muted small">{SKILL_LABEL[it.skill]}{it.scheduled ? '' : ' · 自由练习，不改变复习计划'}</span>}
    </div>
    <div className="stage" key={it.key}>
      {it.mode === 'learn' ? <Learn word={word} onNext={onLearned} /> : <Test it={it} word={word} revealed={!!sess.revealed} onReveal={() => setSession({ ...sess, revealed: true })} onGrade={onGrade} />}
    </div>
    {help && <Sheet title="四个评价按钮" onClose={() => setHelp(false)}>
      <div className="help">{GRADES.map((g) => <div key={g.g}><b className={'g' + g.g}>{g.label}</b><span>{g.hint}</span></div>)}</div>
      <p className="muted small">FSRS 会根据你的作答记录和间隔时间计算下一次复习日期。选“忘记”的词会在本轮隔几个词后再次出现。桌面端：空格显示答案，1–4 评分，R 播放发音。</p>
    </Sheet>}
  </div>;
}

function useKeys(handler: (e: KeyboardEvent) => void) {
  const h = useRef(handler); h.current = handler;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (document.querySelector('.sheet')) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      h.current(e);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
}

function useSwipe(onLeft?: () => void) {
  const st = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { const t = e.touches[0]; st.current = { x: t.clientX, y: t.clientY }; },
    onTouchEnd: (e: TouchEvent) => {
      if (!st.current || !onLeft) return;
      const t = e.changedTouches[0]; const dx = t.clientX - st.current.x, dy = t.clientY - st.current.y; st.current = null;
      if (dx < -70 && Math.abs(dy) < 50) onLeft();
    },
  };
}

function Learn({ word, onNext }: { word: Word; onNext: () => void }) {
  const { s } = useStore();
  const { speak } = useSpeak();
  useEffect(() => { if (s.settings.autoPlay) { const t = setTimeout(() => speak(word), 250); return () => clearTimeout(t); } }, [word.id]);
  useKeys((e) => {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); onNext(); }
    if (e.key.toLowerCase() === 'r') speak(word);
  });
  const sw = useSwipe(onNext);
  return <>
    <div className="card study-card" {...sw} data-testid="learn-card"><WordView word={word} /></div>
    <div className="actions"><button className="btn primary wide lg" onClick={onNext} data-testid="next">学完了，下一个</button><div className="hint"><span className="touch-only">左滑卡片可继续</span><span className="key-only">空格继续 · R 播放发音</span></div></div>
  </>;
}

function Test({ it, word, revealed, onReveal, onGrade }: { it: SessionItem; word: Word; revealed: boolean; onReveal: () => void; onGrade: (g: Grade, c: boolean, ms: number, a?: string) => void }) {
  const { s } = useStore();
  const { speak, engine } = useSpeak();
  const playing = usePlaying();
  const t0 = useRef(Date.now());
  const [shown, setShown] = useState(revealed && !(it.mode === 'zh2en' || it.mode === 'dictation' || it.mode === 'cloze'));
  const [input, setInput] = useState('');
  const [result, setResult] = useState<null | { ok: boolean; note?: string; answer: string }>(null);
  const [retry, setRetry] = useState('');
  const [retried, setRetried] = useState(false);
  const [retryBad, setRetryBad] = useState(false);
  const [hintOn, setHintOn] = useState(false);
  const [iv, setIv] = useState<Record<number, number> | null>(null);
  const [src, setSrc] = useState<Source | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  const typed = it.mode === 'zh2en' || it.mode === 'dictation' || it.mode === 'cloze';
  const audioOnly = it.mode === 'listen' || it.mode === 'dictation';
  const cz = useMemo(() => (it.mode === 'cloze' ? cloze(word) : null), [word.id, it.mode]);
  const tgt = cz ? cz.form.toLowerCase() : target(word);

  useEffect(() => {
    if (audioOnly) { describe(word, s.settings.accent).then(setSrc); const t = setTimeout(() => speak(word), 250); return () => clearTimeout(t); }
  }, []);
  useEffect(() => { if (typed && !result) inp.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!it.scheduled) return;
    (async () => {
      const c = s.cards.get(cardId(word.id, it.skill)) || await newCard(word.id, it.skill, s.settings.retention);
      setIv(await preview(c, s.settings.retention));
    })();
  }, []);

  const reveal = () => { setShown(true); onReveal(); if (s.settings.autoPlay && !audioOnly) speak(word); };
  const submit = (giveUp = false) => {
    if (result) return;
    const a = giveUp ? '' : input.trim();
    if (!giveUp && !a) return;
    let ok = false; let note: string | undefined;
    if (cz) { const r = checkCloze(a, word, cz.form); ok = r !== 'wrong'; if (r === 'inflected') note = `词形不同，原句用的是 ${cz.form}`; }
    else ok = isCorrect(a, word);
    setResult({ ok, note, answer: a }); setShown(true);
    if (s.settings.autoPlay && it.mode !== 'dictation') speak(word);
  };
  const grade = (g: Grade) => onGrade(g, typed ? !!result?.ok && g > 1 : g > 1, Date.now() - t0.current, result?.answer);
  const allowed: Grade[] = !typed ? [1, 2, 3, 4] : result?.ok ? (hintOn ? [2, 3] : [2, 3, 4]) : [1];
  const needRetry = typed && result && !result.ok && !retried;

  useKeys((e) => {
    const k = e.key.toLowerCase();
    if (k === 'r') { speak(word); return; }
    if (!shown && !typed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); return; }
    if (shown && !needRetry) {
      const n = Number(e.key) as Grade;
      if (allowed.includes(n)) { e.preventDefault(); grade(n); }
      else if ((e.key === ' ' || e.key === 'Enter') && typed) { e.preventDefault(); grade(result?.ok ? 3 : 1); }
    }
  });
  const sw = useSwipe(!shown && !typed ? reveal : undefined);

  return <>
    <div className="card study-card" {...sw} data-testid="test-card">
      {it.mode === 'en2zh' && !shown && <div className="prompt"><h1 className="word" lang="en" data-testid="word">{word.text}</h1><p className="muted">先在心里想出它的中文意思</p></div>}
      {audioOnly && !shown && <div className="prompt">
        <button className={'speak xl' + (playing === word.id ? ' playing' : '')} onClick={() => speak(word)} aria-label="再听一遍" data-testid="speak"><Icon n="sound" size={36} /></button>
        <div className="row center"><button className="chip" onClick={() => speak(word, s.settings.accent, { rate: 0.75 })}><Icon n="slow" size={16} />慢速</button>{src && (engine?.startsWith('合成') ? <span className="src synth">合成发音</span> : <span className={'src ' + src.kind}>{src.label}</span>)}</div>
        <p className="muted">{it.mode === 'listen' ? '听发音，想出中文意思' : '听发音，拼出这个单词'}</p>
        {it.mode === 'dictation' && tgt.includes(' ') && <p className="muted small">这是一个短语</p>}
      </div>}
      {it.mode === 'zh2en' && !shown && <div className="prompt">
        <div className="zh-prompt">{posOf(word) && <span className="pos">{posOf(word)}</span>}{meaningOf(word) || '（暂无释义）'}</div>
        {hintOn ? <p className="muted small">首字母 {tgt[0]} · {tgt.length} 个字符</p> : <button className="link" onClick={() => setHintOn(true)}>给我一点提示</button>}
        {exampleOf(word) && <p className="ctx">{(() => { const c = cloze(word); return c ? <>{c.before}<span className="gap">____</span>{c.after}</> : null; })()}</p>}
      </div>}
      {it.mode === 'cloze' && cz && !shown && <div className="prompt">
        <p className="cloze" lang="en">{cz.before}<span className="gap">{input || '　　　'}</span>{cz.after}</p>
        <p className="muted">{cz.zh}</p>
      </div>}
      {typed && !result && <form className="answer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input ref={inp} value={input} onChange={(e) => setInput(e.target.value)} placeholder="输入英文" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" aria-label="输入英文" data-testid="answer" />
      </form>}
      {shown && <div className="reveal">
        {result && <div className={'verdict ' + (result.ok ? 'ok' : 'bad')} data-testid="verdict">
          <b>{result.ok ? '拼写正确' : result.answer ? '拼写有误' : '没有作答'}</b>
          {result.note && <span className="small">{result.note}</span>}
          {!result.ok && result.answer && <DiffView input={result.answer.toLowerCase()} target={tgt} />}
        </div>}
        {needRetry && <form className="retry" onSubmit={(e) => { e.preventDefault(); if (retry.trim().toLowerCase() === tgt || (!cz && isCorrect(retry, word))) setRetried(true); else setRetryBad(true); }}>
          <label>请再正确拼写一遍：<b lang="en">{tgt}</b></label>
          <div className="row"><input autoFocus value={retry} onChange={(e) => { setRetry(e.target.value); setRetryBad(false); }} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="重新拼写" data-testid="retry" /><button className="btn">确认</button></div>
          {retryBad && <span className="badc small" role="alert">还不正确，请对照上面的拼写再输入一次。</span>}
          <button type="button" className="link" onClick={() => speak(word)}><Icon n="sound" size={16} />再听原音</button>
        </form>}
        {cz && <p className="cloze done" lang="en">{cz.before}<b>{cz.form}</b>{cz.after}</p>}
        <h1 className="word" lang="en" data-testid="word">{word.text}</h1>
        <Pronunciation word={word} compact />
        <Meaning word={word} />
        {!cz && <Example word={word} />}
        <More word={word} />
        {engine && audioOnly && <div className="muted small">{engine}</div>}
      </div>}
    </div>
    {!needRetry && <div className="actions">
      {!shown && !typed && <button className="btn primary wide lg" onClick={reveal} data-testid="reveal">显示答案</button>}
      {!shown && typed && <div className="row"><button className="btn lg" onClick={() => submit(true)} data-testid="giveup">不会</button><button className="btn primary lg grow" disabled={!input.trim()} onClick={() => submit()} data-testid="submit">提交</button></div>}
      {shown && !needRetry && (typed && !result ? <button className="btn primary wide lg" onClick={() => grade(1)} data-testid="grade-1">继续</button> :
        <div className={'grades n' + allowed.length}>{GRADES.filter((g) => allowed.includes(g.g)).map((g) =>
          <button key={g.g} className={'grade g' + g.g} onClick={() => grade(g.g)} title={g.hint} data-testid={'grade-' + g.g}>
            <b>{typed && !result?.ok ? '记住了，继续' : g.label}</b>
            <span>{iv ? fmtInterval(iv[g.g] - Date.now()) : it.scheduled ? '…' : '自由练习'}</span>
          </button>)}</div>)}
      {shown && !typed && <div className="hint">忘记：想不起来 · 困难：很费劲 · 记得：正常想起 · 简单：立刻想起</div>}
      {shown && typed && result?.ok && <div className="hint">{hintOn ? '用了提示：困难或记得' : '困难：拼得很费劲 · 记得：正常拼出 · 简单：立刻拼出'}</div>}
    </div>}
  </>;
}

export function DiffView({ input, target }: { input: string; target: string }) {
  const ops = diff(input, target);
  return <div className="diff" data-testid="diff">
    <div className="diff-row" aria-label="你的拼写">{ops.map((o, i) => <span key={i} className={'d-' + o.t} title={{ ok: '正确', sub: '错误', miss: '遗漏', extra: '多余' }[o.t]}>{o.t === 'miss' ? o.b : o.a === ' ' ? '␣' : o.a}</span>)}</div>
    <div className="diff-legend"><span className="d-sub">错</span>错误 <span className="d-miss">漏</span>遗漏 <span className="d-extra">多</span>多余</div>
  </div>;
}
