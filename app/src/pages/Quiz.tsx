import { useEffect, useRef, useState } from 'react';
import { useSpeak } from '../components/WordCard';
import { Empty, Icon, go, usePlaying } from '../components/ui';
import { stopAll } from '../lib/audio';
import { put, uid } from '../lib/db';
import { isCorrect, target } from '../lib/spell';
import { useStore } from '../lib/store';
import { meaningOf, posMeaning, practiceSession, shuffle } from '../lib/study';
import type { QuizResult } from '../lib/types';
import { DiffView, useStudyTimer } from './Study';

type QM = 'dictation' | 'en2zh' | 'zh2en';
const QL: Record<QM, string> = { dictation: '听写', en2zh: '英译中', zh2en: '中译英' };
interface Q { id: string; mode: QM }

export function Quiz() {
  const { s, record, reload, setSession } = useStore();
  const [sel, setSel] = useState<string[]>(() => s.batches.filter((b) => b.date === s.batches[0]?.date).map((b) => b.id));
  const [modes, setModes] = useState<QM[]>(['dictation', 'en2zh', 'zh2en']);
  const [count, setCount] = useState(20);
  const [limit, setLimit] = useState(0);
  const [qs, setQs] = useState<Q[] | null>(null);
  const [i, setI] = useState(0);
  const [res, setRes] = useState<QuizResult['items']>([]);
  const [report, setReport] = useState<QuizResult | null>(null);
  const [left, setLeft] = useState(0);
  const t0 = useRef(0); const sid = useRef('');
  const resRef = useRef(res); resRef.current = res;
  const pool = [...new Set(s.batches.filter((b) => sel.includes(b.id)).flatMap((b) => b.wordIds))].filter((id) => s.words.has(id));

  const finishing = useRef(false);
  const finish = async (items: QuizResult['items'], all: Q[]) => {
    if (finishing.current) return; finishing.current = true;
    stopAll();
    const rest = all.slice(items.length).map((q) => { const w = s.words.get(q.id)!; return { wordId: q.id, text: w.text, meaning: meaningOf(w), mode: q.mode, answer: '', correct: false }; });
    const full = [...items, ...rest];
    const r: QuizResult = { id: sid.current, at: Date.now(), total: full.length, correct: full.filter((x) => x.correct).length, seconds: Math.round((Date.now() - t0.current) / 1000), batches: sel, items: full };
    await put('quizzes', r); await reload();
    setQs(null); setReport(r);
  };
  useEffect(() => {
    if (!qs || !limit) return;
    const end = t0.current + limit * 60000;
    const id = setInterval(() => { const l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(l); if (l <= 0) { clearInterval(id); finish(resRef.current, qs); } }, 250);
    return () => clearInterval(id);
  }, [qs]);

  const begin = () => {
    const ids = shuffle(pool).slice(0, count);
    const list = ids.map((id, k) => { const w = s.words.get(id)!; let m = modes[k % modes.length]; if (m !== 'dictation' && !meaningOf(w)) m = 'dictation'; return { id, mode: m }; });
    finishing.current = false; t0.current = Date.now(); sid.current = uid(); setLeft(limit * 60); setRes([]); setI(0); setReport(null); setQs(shuffle(list));
  };
  const answer = async (a: string, ok: boolean, ms: number) => {
    if (finishing.current) return;
    const q = qs![i]; const w = s.words.get(q.id)!;
    const items = [...res, { wordId: q.id, text: w.text, meaning: meaningOf(w), mode: q.mode, answer: a, correct: ok }];
    setRes(items);
    await record({ wordId: q.id, skill: q.mode === 'en2zh' ? 'read' : 'spell', mode: ('quiz-' + q.mode) as any, grade: ok ? 3 : 1, correct: ok, first: true, scheduled: false, ms, answer: a, sessionId: sid.current });
    if (i + 1 >= qs!.length) await finish(items, qs!); else setI(i + 1);
  };

  if (qs) return <div className="study">
    <header className="study-top"><button className="icon-btn" aria-label="结束抽查" onClick={() => finish(res, qs)}><Icon n="close" /></button><div className="progress"><div style={{ width: (i / qs.length) * 100 + '%' }} /></div><span className="count">{i + 1}/{qs.length}</span>{limit > 0 && <span className="count timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}</header>
    <div className="mode-line"><span className="mode-pill">{QL[qs[i].mode]}</span></div>
    <div className="stage" key={i}><QItem q={qs[i]} onAnswer={answer} /></div>
  </div>;

  if (report) {
    const wrong = report.items.filter((x) => !x.correct);
    return <div className="page" data-testid="quiz-report">
      <h1 className="title">抽查报告</h1>
      <div className="card"><div className="big">{report.correct} / {report.total}</div><p className="muted">答对题数 · 用时 {Math.floor(report.seconds / 60)} 分 {report.seconds % 60} 秒</p>
        <div className="tags">{(Object.keys(QL) as QM[]).map((m) => { const xs = report.items.filter((x) => x.mode === m); return xs.length ? <span key={m} className="tag">{QL[m]} {xs.filter((x) => x.correct).length}/{xs.length}</span> : null; })}</div></div>
      <div className="card"><h2 className="h2">错题（{wrong.length}）</h2>
        {wrong.length ? wrong.map((x, k) => <div key={k} className="qwrong"><div className="between"><b lang="en">{x.text}</b><span className="tag">{QL[x.mode as QM]}</span></div><div className="muted small">{x.meaning}</div>
          {x.mode !== 'en2zh' && (x.answer ? <DiffView input={x.answer.toLowerCase()} target={s.words.get(x.wordId) ? target(s.words.get(x.wordId)!) : x.text.toLowerCase()} /> : <div className="muted small">未作答</div>)}</div>) : <p className="muted">全部答对了。</p>}
      </div>
      <div className="row">{wrong.some((x) => s.words.get(x.wordId)?.learnedAt) && <button className="btn primary grow" onClick={async () => { await setSession(practiceSession(s, 'dictation', wrong.map((x) => x.wordId).filter((id) => s.words.get(id)?.learnedAt), 50)); go('study'); }}>重练错题听写</button>}<button className="btn grow" onClick={() => setReport(null)}>再来一次</button></div>
    </div>;
  }

  if (!s.batches.length) return <div className="page"><Empty icon="target" title="先导入一些单词" action={<button className="btn primary" onClick={() => go('import')}>导入单词</button>} /></div>;
  return <div className="page">
    <button className="link" onClick={() => go('home')}><Icon n="back" size={16} />返回</button>
    <h1 className="title">模拟老师抽查</h1>
    <div className="card stack">
      <div className="between"><h2 className="h2">选择单词批次</h2><button className="link" onClick={() => setSel(sel.length === s.batches.length ? [] : s.batches.map((b) => b.id))}>{sel.length === s.batches.length ? '全不选' : '全选'}</button></div>
      <div className="row wrap">{[...new Set(s.batches.map((b) => b.date))].slice(0, 7).map((d) => { const ids = s.batches.filter((b) => b.date === d).map((b) => b.id); const on = ids.every((x) => sel.includes(x)); return <button key={d} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => !ids.includes(x)) : [...new Set([...sel, ...ids])])}>{d.slice(5).replace('-', '/')}</button>; })}</div>
      <div className="checks">{s.batches.map((b) => <label key={b.id} className="check"><input type="checkbox" checked={sel.includes(b.id)} onChange={(e) => setSel(e.target.checked ? [...sel, b.id] : sel.filter((x) => x !== b.id))} /><span className="grow">{b.title}</span><span className="muted small">{b.date} · {b.wordIds.length} 词</span></label>)}</div>
      <h2 className="h2">题型</h2>
      <div className="row wrap">{(Object.keys(QL) as QM[]).map((m) => <button key={m} className={'chip' + (modes.includes(m) ? ' on' : '')} aria-pressed={modes.includes(m)} onClick={() => setModes(modes.includes(m) ? modes.filter((x) => x !== m) : [...modes, m])}>{QL[m]}</button>)}</div>
      <div className="row">
        <label className="field grow">题目数量<input type="number" min={1} max={500} value={count} onChange={(e) => setCount(Math.max(1, +e.target.value || 1))} data-testid="q-count" /></label>
        <label className="field grow">限时（分钟，0 为不限）<input type="number" min={0} max={180} value={limit} onChange={(e) => setLimit(Math.max(0, +e.target.value || 0))} data-testid="q-limit" /></label>
      </div>
      {pool.length > 0 && count > pool.length && <p className="muted small">所选批次共 {pool.length} 个单词，本次将全部抽查。</p>}
      <button className="btn primary lg wide" disabled={!pool.length || !modes.length} onClick={begin} data-testid="q-start">开始抽查（{Math.min(count, pool.length)} 题）</button>
    </div>
    {s.quizzes.length > 0 && <div className="card"><h2 className="h2">历史报告</h2><ul className="list">{s.quizzes.slice(0, 10).map((q) => <li key={q.id} onClick={() => setReport(q)}><span className="grow">{new Date(q.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><b>{q.correct}/{q.total}</b></li>)}</ul></div>}
  </div>;
}

function QItem({ q, onAnswer }: { q: Q; onAnswer: (a: string, ok: boolean, ms: number) => void }) {
  const { s } = useStore();
  const w = s.words.get(q.id)!;
  const { speak } = useSpeak();
  const playing = usePlaying();
  const [v, setV] = useState(''); const [show, setShow] = useState(false); const [sent, setSent] = useState(false);
  const t0 = useRef(Date.now());
  useStudyTimer();
  useEffect(() => { if (q.mode === 'dictation') speak(w); }, []);
  const done = (a: string, ok: boolean) => { if (sent) return; setSent(true); onAnswer(a, ok, Date.now() - t0.current); };
  return <>
    <div className="card study-card"><div className="prompt">
      {q.mode === 'dictation' && <button className={'speak xl' + (playing ? ' playing' : '')} onClick={() => speak(w)} aria-label="再听一遍"><Icon n="sound" size={36} /></button>}
      {q.mode === 'en2zh' && <h1 className="word" lang="en">{w.text}</h1>}
      {q.mode === 'zh2en' && <div className="zh-prompt">{posMeaning(w)}</div>}
      {q.mode === 'en2zh' && (show ? <div className="zh-prompt">{posMeaning(w)}</div> : <p className="muted">说出或想出中文意思，再核对</p>)}
      {q.mode !== 'en2zh' && <form className="answer" onSubmit={(e) => { e.preventDefault(); done(v.trim(), isCorrect(v, w)); }}><input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="输入英文" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="输入英文" data-testid="q-answer" /></form>}
    </div></div>
    <div className="actions">
      {q.mode === 'en2zh' ? (show ? <div className="row"><button className="btn lg grow" onClick={() => done('', false)} data-testid="q-no">没想起来</button><button className="btn primary lg grow" onClick={() => done('', true)} data-testid="q-yes">想起来了</button></div> : <button className="btn primary lg wide" onClick={() => setShow(true)} data-testid="q-show">核对答案</button>)
        : <button className="btn primary lg wide" disabled={sent} onClick={() => done(v.trim(), isCorrect(v, w))} data-testid="q-submit">{v.trim() ? '下一题' : '跳过'}</button>}
    </div>
  </>;
}
