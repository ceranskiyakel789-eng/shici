import { useEffect, useMemo, useState } from 'react';
import { Empty, go } from '../components/ui';
import { addDays, dayKey, endOfDay } from '../lib/db';
import { retrievability } from '../lib/srs';
import { useStore } from '../lib/store';
import { LEVEL_LABEL, levelOf, meaningOf, type Level } from '../lib/study';
import type { ReviewLog } from '../lib/types';
import { fmtDur } from './Home';

function acc(ls: ReviewLog[]) { const c = ls.filter((l) => l.correct).length; return { c, n: ls.length }; }
function Acc({ label, v }: { label: string; v: { c: number; n: number } }) {
  return <div className="acc-row"><span>{label}</span>
    <div className="bar"><div style={{ width: v.n ? (v.c / v.n) * 100 + '%' : 0 }} /></div>
    <b>{v.n ? (v.n >= 10 ? Math.round((v.c / v.n) * 100) + '%' : `${v.c}/${v.n}`) : '—'}</b>
    <span className="muted small">{v.n >= 10 ? `${v.c}/${v.n}` : v.n ? '样本少' : '暂无'}</span></div>;
}

export function Stats() {
  const { s } = useStore();
  const [pred, setPred] = useState<number | null>(null);
  const today = dayKey();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const data = useMemo(() => {
    const learned = [...s.words.values()].filter((w) => w.learnedAt);
    const per = days.map((d) => {
      const ls = s.logs.filter((l) => l.day === d);
      const nw = learned.filter((w) => dayKey(w.learnedAt!) === d).length;
      const rv = new Set(ls.filter((l) => { const w = s.words.get(l.wordId); return w?.learnedAt && dayKey(w.learnedAt) !== d; }).map((l) => l.wordId)).size;
      return { d, nw, rv, ms: s.time.get(d) || 0 };
    });
    const first = s.logs.filter((l) => l.first);
    const by = (...m: string[]) => acc(first.filter((l) => m.includes(l.mode)));
    const fut = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i + 1); const a = endOfDay(new Date(d + 'T00:00:00').getTime());
      const cs = [...s.cards.values()].filter((c) => c.due > a - 864e5 && c.due <= a && s.words.has(c.wordId));
      return { d, n: cs.length, w: new Set(cs.map((c) => c.wordId)).size };
    });
    const forget = new Map<string, number>();
    for (const l of s.logs) if (!l.correct && s.words.has(l.wordId)) forget.set(l.wordId, (forget.get(l.wordId) || 0) + 1);
    const top = [...forget.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    return { learned, per, first: acc(first), dict: by('dictation', 'quiz-dictation'), e2z: by('en2zh', 'quiz-en2zh'), z2e: by('zh2en', 'quiz-zh2en'), lis: by('listen'), cloze: by('cloze'), fut, top };
  }, [s]);
  useEffect(() => {
    (async () => {
      const cs = [...s.cards.values()].filter((c) => c.fsrs.reps > 0);
      if (cs.length < 5) { setPred(null); return; }
      let t = 0; for (const c of cs) t += (await retrievability(c, s.settings.retention)) || 0;
      setPred(t / cs.length);
    })();
  }, [s.cards.size, s.logs.length, s.settings.retention]);
  if (!s.words.size) return <div className="page"><h1 className="title">统计</h1><Empty icon="chart" title="还没有学习数据" text="导入并学习单词后，这里会显示你的真实学习记录。" /></div>;
  const maxMs = Math.max(1, ...data.per.map((p) => p.ms));
  const maxN = Math.max(1, ...data.per.map((p) => p.nw + p.rv));
  const maxF = Math.max(1, ...data.fut.map((f) => f.n));
  return <div className="page stats">
    <h1 className="title">统计</h1>
    <div className="kpis">
      <div className="card kpi"><b data-testid="k-learned">{data.learned.length}</b><span>累计学习单词</span></div>
      <div className="card kpi"><b>{fmtDur(s.time.get(today) || 0)}</b><span>今日学习时长</span></div>
      <div className="card kpi"><b>{s.logs.length}</b><span>累计作答次数</span></div>
    </div>
    <section className="card"><h2 className="h2">近 14 天学习时长</h2>
      <div className="chart">{data.per.map((p) => <div key={p.d} className="col" title={`${p.d}：${fmtDur(p.ms)}`}><div className="cbar" style={{ height: (p.ms / maxMs) * 100 + '%' }} /><i>{+p.d.slice(8)}</i></div>)}</div></section>
    <section className="card"><div className="between"><h2 className="h2">每日新增与复习</h2><span className="legend"><i className="c1" />新增 <i className="c2" />复习</span></div>
      <div className="chart">{data.per.map((p) => <div key={p.d} className="col" title={`${p.d}：新增 ${p.nw}，复习 ${p.rv}`}><div className="stackbar" style={{ height: ((p.nw + p.rv) / maxN) * 100 + '%' }}><div className="c2" style={{ flex: p.rv }} /><div className="c1" style={{ flex: p.nw }} /></div><i>{+p.d.slice(8)}</i></div>)}</div></section>
    <section className="card"><h2 className="h2">真实测试正确率</h2><p className="muted small">只统计每轮第一次作答，来自你的实际答题记录。</p>
      <Acc label="首次作答" v={data.first} /><Acc label="听写" v={data.dict} /><Acc label="英译中" v={data.e2z} /><Acc label="中译英" v={data.z2e} /><Acc label="听音辨义" v={data.lis} /><Acc label="例句填空" v={data.cloze} /></section>
    <section className="card"><h2 className="h2">算法预测的记忆保持率</h2>
      <p>{pred === null ? '复习记录不足，暂不预测。' : <>FSRS 估计你此刻大约能回忆起 <b>{Math.round(pred * 100)}%</b> 的已学内容（目标 {Math.round(s.settings.retention * 100)}%）。</>}</p>
      <p className="muted small">这是模型推算值，不是测试成绩。</p></section>
    <section className="card"><h2 className="h2">未来七天预计复习量</h2><p className="muted small">按当前复习计划统计的复习项数（每个词分认读、听辨、拼写三项）。</p>
      <div className="chart fut">{data.fut.map((f) => <div key={f.d} className="col" title={`${f.w} 个词，${f.n} 项`}><em>{f.n || ''}</em><div className="cbar" style={{ height: (f.n / maxF) * 80 + '%' }} /><i>{f.d.slice(5).replace('-', '/')}</i></div>)}</div></section>
    <section className="card"><h2 className="h2">经常遗忘的单词</h2>
      {data.top.length ? <ul className="list">{data.top.map(([id, n]) => { const w = s.words.get(id)!; return <li key={id} onClick={() => go('word/' + encodeURIComponent(id))}><b lang="en">{w.text}</b><span className="muted ell">{meaningOf(w)}</span><span className="tag warn">{n} 次</span></li>; })}</ul> : <p className="muted">暂无。</p>}</section>
    <section className="card"><h2 className="h2">各批次掌握情况</h2><p className="muted small">按三项能力中最弱一项的记忆稳定度分档：较熟悉 ≥ 7 天，较稳固 ≥ 21 天。</p>
      {s.batches.map((b) => { const c: Record<Level, number> = { new: 0, learning: 0, familiar: 0, stable: 0 }; const ws = b.wordIds.map((i) => s.words.get(i)).filter(Boolean); ws.forEach((w) => c[levelOf(s, w!)]++);
        return <div key={b.id} className="bstat"><div className="between"><b>{b.title}</b><span className="muted small">{b.date} · {ws.length} 词</span></div>
          <div className="lvbar">{(Object.keys(c) as Level[]).map((k) => c[k] ? <div key={k} className={'lv-' + k} style={{ flex: c[k] }} /> : null)}</div>
          <div className="muted small">{(Object.keys(c) as Level[]).filter((k) => c[k]).map((k) => `${LEVEL_LABEL[k]} ${c[k]}`).join(' · ')}</div></div>; })}</section>
  </div>;
}
