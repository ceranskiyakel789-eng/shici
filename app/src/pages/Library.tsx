import { useMemo, useState } from 'react';
import { WordView } from '../components/WordCard';
import { Empty, Icon, Seg, back, go } from '../components/ui';
import { SKILL_LABEL, cardId } from '../lib/srs';
import { useStore } from '../lib/store';
import { LEVEL_LABEL, MODE_LABEL, SKILLS, learnBlock, levelOf, makeSession, meaningOf, practiceSession, weakWords } from '../lib/study';
import type { Mode } from '../lib/types';

type Tab = 'all' | 'wrong' | 'fav' | 'batch';
export function Library({ tab: t0 }: { tab: string }) {
  const { s, setSession, toast } = useStore();
  const tab = (['all', 'wrong', 'fav', 'batch'].includes(t0) ? t0 : 'all') as Tab;
  const [q, setQ] = useState('');
  const [batch, setBatch] = useState<string | null>(null);
  const [limit, setLimit] = useState(100);
  const wrong = useMemo(() => weakWords(s, 3650, 10000), [s.logs, s.words]);
  const wmap = new Map(wrong.map((w) => [w.word.id, w.wrong]));
  let list = tab === 'wrong' ? wrong.map((w) => w.word) : [...s.words.values()].sort((a, b) => b.createdAt - a.createdAt);
  if (tab === 'fav') list = list.filter((w) => w.favorite);
  if (batch) { const b = s.batches.find((x) => x.id === batch); list = b ? b.wordIds.map((i) => s.words.get(i)!).filter(Boolean) : []; }
  if (q.trim()) { const k = q.trim().toLowerCase(); list = list.filter((w) => w.id.includes(k) || meaningOf(w).includes(k)); }
  const practice = async (m: Mode) => {
    const sess = practiceSession(s, m, list.filter((w) => w.learnedAt).map((w) => w.id), 30);
    if (!sess.queue.length) { toast('这里没有可练习的已学单词'); return; }
    await setSession(sess); go('study');
  };
  return <div className="page">
    <h1 className="title">词库</h1>
    <Seg value={tab} onChange={(v) => { setBatch(null); go('library/' + v); }} options={[['all', '全部'], ['wrong', '错词本'], ['fav', '收藏夹'], ['batch', '批次']]} label="词库分类" />
    {tab === 'batch' && !batch ? <div className="stack">
      {s.batches.length ? s.batches.map((b) => {
        const ws = b.wordIds.map((i) => s.words.get(i)).filter(Boolean);
        const ln = ws.filter((w) => w!.learnedAt).length;
        return <button key={b.id} className="card batch" onClick={() => setBatch(b.id)}><div><b>{b.title}</b><div className="muted small">{b.date} · {ws.length} 个词 · 已学 {ln}</div></div><Icon n="next" /></button>;
      }) : <Empty icon="layers" title="还没有学习批次" />}
    </div> : <>
      {batch && <div className="between"><button className="link" onClick={() => setBatch(null)}><Icon n="back" size={14} />返回批次</button>
        {list.some((w) => !w.learnedAt) && <button className="link" onClick={async () => { await setSession(makeSession('new', '批次新词', learnBlock(list.filter((w) => !w.learnedAt), s.settings.groupSize))); go('study'); }}>学习本批新词</button>}</div>}
      <div className="search"><Icon n="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索英文或中文" aria-label="搜索" /></div>
      {list.length > 0 && (tab !== 'all' || batch) && <div className="row wrap"><button className="chip" onClick={() => practice('en2zh')}>练习英译中</button><button className="chip" onClick={() => practice('dictation')}>练习听写</button><button className="chip" onClick={() => practice('zh2en')}>练习中译英</button></div>}
      {list.length ? <ul className="card list words">{list.slice(0, limit).map((w) => { const lv = levelOf(s, w); return <li key={w.id} onClick={() => go('word/' + encodeURIComponent(w.id))} data-testid="lib-word">
        <div className="grow"><b lang="en">{w.text}</b>{w.favorite && <span className="favdot">★</span>}<div className="muted small ell">{meaningOf(w)}</div></div>
        {tab === 'wrong' ? <span className="tag warn">错 {wmap.get(w.id)} 次</span> : <span className={'lv ' + lv}>{LEVEL_LABEL[lv]}</span>}
      </li>; })}</ul> : <Empty icon={tab === 'fav' ? 'star' : tab === 'wrong' ? 'flag' : 'book'} title={q ? '没有找到匹配的单词' : tab === 'fav' ? '还没有收藏的单词' : tab === 'wrong' ? '错词本是空的' : '词库还是空的'} action={tab === 'all' && !q ? <button className="btn primary" onClick={() => go('import')}>导入单词</button> : undefined} />}
      {list.length > limit && <button className="btn wide" onClick={() => setLimit(limit + 200)}>显示更多</button>}
    </>}
  </div>;
}

export function WordPage({ id }: { id: string }) {
  const { s, updateWord, deleteWord, refreshDict, toast } = useStore();
  const w = s.words.get(id);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ teacher: w?.teacher || '', pos: w?.pos || '', note: w?.note || '' });
  if (!w) return <div className="page"><Empty icon="book" title="找不到这个单词" action={<button className="btn" onClick={() => go('library/all')}>返回词库</button>} /></div>;
  const logs = s.logs.filter((l) => l.wordId === id).slice(-12).reverse();
  return <div className="page">
    <div className="between"><button className="link" onClick={() => back('library/all')}><Icon n="back" size={16} />返回</button><button className="link" onClick={() => { setF({ teacher: w.teacher, pos: w.pos, note: w.note || '' }); setEdit(!edit); }}><Icon n="edit" size={16} />编辑</button></div>
    {edit && <form className="card manual" onSubmit={async (e) => { e.preventDefault(); await updateWord({ ...w, teacher: f.teacher.trim(), pos: f.pos.trim(), note: f.note.trim() }); setEdit(false); toast('已保存'); }}>
      <label>词性<input value={f.pos} onChange={(e) => setF({ ...f, pos: e.target.value })} /></label>
      <label>老师要求的释义<input value={f.teacher} onChange={(e) => setF({ ...f, teacher: e.target.value })} /></label>
      <label>我的笔记<textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <button className="btn primary">保存</button>
    </form>}
    <div className="card"><WordView word={w} /></div>
    <div className="card">
      <h2 className="h2">记忆状态</h2>
      <div className="skills">{SKILLS.map((k) => { const c = s.cards.get(cardId(id, k)); return <div key={k} className="skill"><b>{SKILL_LABEL[k]}</b>
        {c && c.fsrs.reps ? <><span>下次复习 {new Date(c.due).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</span><span className="muted small">复习 {c.fsrs.reps} 次 · 遗忘 {c.fsrs.lapses} 次</span></> : <span className="muted">尚未测试</span>}</div>; })}</div>
      {logs.length > 0 && <ul className="loglist">{logs.map((l) => <li key={l.id}><span className={l.correct ? 'okc' : 'badc'}>{l.correct ? '✓' : '✗'}</span>{(MODE_LABEL as any)[l.mode] || '模拟抽查'}<span className="muted small">{new Date(l.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></li>)}</ul>}
      <p className="muted small">所属批次：{w.batchIds.map((b) => s.batches.find((x) => x.id === b)?.title).filter(Boolean).join('、')}</p>
    </div>
    <div className="row"><button className="btn grow" onClick={() => refreshDict(id).then(() => toast('词典信息已更新')).catch(() => toast('词典加载失败'))}>刷新词典信息</button>
      <button className="btn danger" onClick={async () => { if (confirm(`确定删除“${w.text}”及其复习计划吗？`)) { await deleteWord(id); go('library/all'); } }}>删除</button></div>
  </div>;
}
