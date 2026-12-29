import { Icon, Seg, go } from '../components/ui';
import { useStore } from '../lib/store';
import { dailySession, dueCards, learnBlock, makeSession, meaningOf, newWords, practiceSession, reviewBlock, todayStats, weakWords } from '../lib/study';
import type { Mode } from '../lib/types';

const MODES: [Mode, string, string][] = [['en2zh', 'eye', '英译中'], ['zh2en', 'pen', '中译英'], ['listen', 'ear', '听音辨义'], ['dictation', 'edit', '听写'], ['cloze', 'blank', '例句填空']];

export function fmtDur(ms: number) {
  const m = Math.round(ms / 60000);
  if (ms <= 0) return '0 分钟';
  if (m < 1) return '不到 1 分钟';
  if (m < 60) return `${m} 分钟`;
  return `${Math.floor(m / 60)} 小时 ${m % 60} 分`;
}

export function Home() {
  const { s, setSession, setSettings, toast } = useStore();
  const st = todayStats(s);
  const weak = weakWords(s);
  const active = s.session && !s.session.finished && s.session.pos < s.session.queue.length ? s.session : null;
  const hasTask = st.dueCards > 0 || st.pendingNew > 0;
  const start = async (sess = dailySession(s)) => {
    if (!sess.queue.length) { toast('暂时没有可学习的内容'); return; }
    await setSession(sess); go('study');
  };
  const d = new Date();
  const learned = [...s.words.values()].filter((w) => w.learnedAt).length;
  return <div className="page home">
    <div className="hello"><div className="muted">{d.getMonth() + 1}月{d.getDate()}日 · 星期{'日一二三四五六'[d.getDay()]}</div><h1 className="title">今日学习</h1></div>
    <section className="card hero">
      {s.words.size === 0 ? <>
        <h2>从今天的单词开始</h2>
        <p className="muted">把老师布置的单词粘贴进来，或者直接上传单词表截图。</p>
        <button className="btn primary lg wide" onClick={() => go('import')} data-testid="go-import"><Icon n="plus" />导入今日单词</button>
      </> : <>
        <div className="hero-top">
          <div><div className="muted small">预计剩余学习时间</div><div className="big" data-testid="est">{fmtDur(st.est)}</div>
            <div className="muted small">{st.estFromHistory ? '按你最近的作答速度估算' : '记录较少，按默认速度粗略估算'}</div></div>
        </div>
        <div className="metrics">
          <M n={st.added} l="今日新增" id="m-added" />
          <M n={st.dueWords} l="今日待复习" id="m-due" />
          <M n={st.done} l="今日已完成" id="m-done" />
          <M n={st.dictation} l="今日待听写" id="m-dict" />
        </div>
        <div className="order"><span className="muted small">学习顺序</span><Seg value={s.settings.order} onChange={(v) => setSettings({ order: v })} options={[['review', '先复习'], ['new', '先学新词']]} label="学习顺序" /></div>
        <div className="hero-actions">
          {active ? <button className="btn primary lg wide" onClick={() => go('study')} data-testid="continue">继续学习 · {active.pos}/{active.queue.length}</button>
            : <button className="btn primary lg wide" disabled={!hasTask} onClick={() => start()} data-testid="start">{hasTask ? '开始今日学习' : '今天的任务都完成了'}</button>}
          <div className="row">
            <button className="btn grow" onClick={() => go('import')} data-testid="go-import"><Icon n="plus" size={18} />导入今日单词</button>
            {active && <button className="btn" onClick={() => start()} data-testid="restart">重新安排</button>}
          </div>
        </div>
        {(st.pendingNew > 0 || st.dueCards > 0) && <div className="row wrap quick">
          {st.pendingNew > 0 && <button className="link" onClick={() => start(makeSession('new', '新词学习', learnBlock(newWords(s).slice(0, s.settings.dailyNew), s.settings.groupSize)))} data-testid="only-new">只学新词（{st.pendingNew}）</button>}
          {st.dueCards > 0 && <button className="link" onClick={() => start(makeSession('review', '复习', reviewBlock(s, dueCards(s).slice(0, s.settings.dailyReview))))} data-testid="only-review">只复习（{st.dueCards} 项）</button>}
        </div>}
      </>}
    </section>

    <section>
      <h2 className="sec-title">专项练习</h2>
      <div className="modes">
        {MODES.map(([m, ic, l]) => <button key={m} className="mode" disabled={!learned} onClick={() => start(practiceSession(s, m))} data-testid={'mode-' + m}><Icon n={ic} /><span>{l}</span></button>)}
        <button className="mode" disabled={!s.words.size} onClick={() => go('quiz')} data-testid="mode-quiz"><Icon n="target" /><span>模拟抽查</span></button>
      </div>
      {!learned && <p className="muted small pad">学完第一组新词后即可进行专项练习。</p>}
    </section>

    <section className="card">
      <div className="between"><h2 className="h2">近期常错的词</h2><button className="link" onClick={() => go('library/wrong')}>错词本<Icon n="next" size={14} /></button></div>
      {weak.length ? <ul className="list">{weak.map((w) => <li key={w.word.id} onClick={() => go('word/' + encodeURIComponent(w.word.id))}><b lang="en">{w.word.text}</b><span className="muted ell">{meaningOf(w.word)}</span><span className="tag warn">错 {w.wrong} 次</span></li>)}</ul>
        : <p className="muted">最近两周还没有答错的记录。</p>}
    </section>

    <div className="links">
      <button className="card linkcard" onClick={() => go('library/wrong')}><Icon n="flag" />错词本</button>
      <button className="card linkcard" onClick={() => go('library/fav')}><Icon n="star" />收藏夹</button>
      <button className="card linkcard" onClick={() => go('library/all')}><Icon n="book" />历史单词库</button>
      <button className="card linkcard" onClick={() => go('phonics')}><Icon n="sound" />音标学习</button>
    </div>
  </div>;
}
function M({ n, l, id }: { n: number; l: string; id: string }) { return <div className="metric"><b data-testid={id}>{n}</b><span>{l}</span></div>; }
