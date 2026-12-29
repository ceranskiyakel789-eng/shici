import { useEffect, useState } from 'react';
import { Icon, go, useRoute } from './components/ui';
import { stopAll } from './lib/audio';
import { useStore } from './lib/store';
import { Home } from './pages/Home';
import { Import } from './pages/Import';
import { Library, WordPage } from './pages/Library';
import { Phonics } from './pages/Phonics';
import { Quiz } from './pages/Quiz';
import { SettingsPage } from './pages/Settings';
import { Stats } from './pages/Stats';
import { Study } from './pages/Study';

const NAV: [string, string, string][] = [['home', 'home', '今日'], ['import', 'plus', '导入'], ['library', 'book', '词库'], ['stats', 'chart', '统计'], ['settings', 'gear', '设置']];

export function App() {
  const { s } = useStore();
  const route = useRoute();
  const sl = route.indexOf('/');
  const page = sl < 0 ? route : route.slice(0, sl), arg = sl < 0 ? '' : route.slice(sl + 1);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => {
    const r = document.documentElement;
    if (s.settings.theme === 'system') { delete r.dataset.theme; localStorage.removeItem('theme'); } else { r.dataset.theme = s.settings.theme; localStorage.setItem('theme', s.settings.theme); }
    if (s.settings.reduceMotion) { r.dataset.motion = 'reduce'; localStorage.setItem('motion', 'reduce'); } else { delete r.dataset.motion; localStorage.removeItem('motion'); }
  }, [s.settings.theme, s.settings.reduceMotion]);
  useEffect(() => () => stopAll(), [route]);

  if (page === 'study') return <Study />;
  let body;
  switch (page) {
    case 'import': body = <Import />; break;
    case 'library': body = <Library tab={arg} />; break;
    case 'word': body = <WordPage key={arg} id={decodeURIComponent(arg)} />; break;
    case 'stats': body = <Stats />; break;
    case 'settings': body = <SettingsPage />; break;
    case 'quiz': body = <Quiz />; break;
    case 'phonics': body = <Phonics />; break;
    default: body = <Home />;
  }
  const cur = page === 'word' ? 'library' : page === 'quiz' || page === 'phonics' ? 'home' : page;
  return <div className="shell">
    <nav className="nav" aria-label="主导航">
      <div className="brand">拾词</div>
      {NAV.map(([k, ic, l]) => <button key={k} className={cur === k ? 'on' : ''} aria-current={cur === k ? 'page' : undefined} onClick={() => go(k === 'library' ? 'library/all' : k)} data-testid={'nav-' + k}><Icon n={ic} size={22} /><span>{l}</span></button>)}
    </nav>
    <main className="main">
      {!online && <div className="offline" role="status">当前离线，已缓存的内容仍可使用</div>}
      {body}
    </main>
  </div>;
}
