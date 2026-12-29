import { useEffect, useState, type ReactNode } from 'react';
import { Icon, Seg, Toggle, go } from '../components/ui';
import { loadNeural, manifest, neuralCached, prefetchWords } from '../lib/audio';
import { dayKey, exportBackup, restoreBackup, validateBackup, wipeAll } from '../lib/db';
import { asset, cachedFetch, loadIndex, loadSentences } from '../lib/dict';
import { runOcr } from '../lib/ocr';
import { FSRS_INFO } from '../lib/srs';
import { useStore } from '../lib/store';

function Row({ t, d, children }: { t: string; d?: string; children: ReactNode }) {
  return <div className="srow"><div className="grow"><div>{t}</div>{d && <div className="muted small">{d}</div>}</div><div className="sctl">{children}</div></div>;
}
function Num({ v, min, max, step = 1, on, label }: { v: number; min: number; max: number; step?: number; on: (n: number) => void; label: string }) {
  return <div className="stepper"><button aria-label={'减少' + label} onClick={() => on(Math.max(min, v - step))}>−</button><span>{v}</span><button aria-label={'增加' + label} onClick={() => on(Math.min(max, v + step))}>+</button></div>;
}

export function SettingsPage() {
  const { s, setSettings, reload, toast } = useStore();
  const st = s.settings;
  const [neural, setNeural] = useState(false);
  const [job, setJob] = useState<string | null>(null);
  const [usage, setUsage] = useState('');
  const [install, setInstall] = useState<any>((window as any).__bip || null);
  const [counts, setCounts] = useState<[number, number] | null>(null);
  useEffect(() => {
    neuralCached().then(setNeural);
    navigator.storage?.estimate?.().then((e) => setUsage(((e.usage || 0) / 1048576).toFixed(1) + ' MB'));
    manifest().then((m) => setCounts([Object.keys(m.us).length, Object.keys(m.uk).length])).catch(() => {});
    const f = () => setInstall((window as any).__bip);
    window.addEventListener('bip', f); return () => window.removeEventListener('bip', f);
  }, []);
  const exp = async () => {
    const b = await exportBackup();
    const blob = new Blob([JSON.stringify(b)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `shici-backup-${dayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('备份已导出');
  };
  const imp = async (f: File) => {
    try {
      const b = validateBackup(JSON.parse(await f.text()));
      if (!confirm(`将用备份（${b.words.length} 个单词，${b.logs.length} 条作答记录）覆盖当前数据，确定吗？`)) return;
      await restoreBackup(b); await reload(); toast('已恢复备份');
    } catch (e: any) { toast('恢复失败：' + (e?.message || e)); }
  };
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setJob(label);
    try { await fn(); toast('完成'); } catch (e: any) { toast('失败：' + (e?.message || e)); } finally { setJob(null); }
  };
  return <div className="page">
    <h1 className="title">设置</h1>
    <section className="card group"><h2 className="h2">发音</h2>
      <Row t="默认口音"><Seg value={st.accent} onChange={(v) => setSettings({ accent: v })} options={[['us', '美式'], ['uk', '英式']]} label="默认口音" /></Row>
      <Row t="自动播放" d="进入新词或显示答案时自动朗读"><Toggle on={st.autoPlay} onChange={(v) => setSettings({ autoPlay: v })} label="自动播放" /></Row>
      <Row t="重复播放次数"><Num v={st.repeat} min={2} max={5} on={(v) => setSettings({ repeat: v })} label="重复次数" /></Row>
      <Row t="合成语音" d="没有真人录音时使用。自动：已下载离线语音则优先使用，否则用系统语音。"><Seg value={st.tts} onChange={(v) => setSettings({ tts: v })} options={[['auto', '自动'], ['neural', '离线'], ['system', '系统']]} label="合成语音" /></Row>
      <Row t="离线合成语音" d={neural ? '已下载，可离线使用' : 'Kokoro 神经网络语音，约 90MB'}><button className="btn sm" disabled={!!job} onClick={() => run('正在下载语音模型…', async () => { await loadNeural((p) => setJob(`正在下载语音模型 ${Math.round(p * 100)}%`)); setNeural(true); })} data-testid="dl-tts">{neural ? '已就绪' : '下载'}</button></Row>
      <Row t="音标学习"><button className="btn sm" onClick={() => go('phonics')}>打开</button></Row>
    </section>
    <section className="card group"><h2 className="h2">学习与复习</h2>
      <Row t={`目标记忆保持率 ${Math.round(st.retention * 100)}%`} d="越高复习越频繁。默认 90%。"><input type="range" min={0.8} max={0.97} step={0.01} value={st.retention} onChange={(e) => setSettings({ retention: +e.target.value })} aria-label="目标记忆保持率" data-testid="retention" /></Row>
      <Row t="每组新词数量" d="学完一组后进行一轮回忆测试"><Num v={st.groupSize} min={3} max={15} on={(v) => setSettings({ groupSize: v })} label="每组数量" /></Row>
      <Row t="每次最多新词"><Num v={st.dailyNew} min={5} max={200} step={5} on={(v) => setSettings({ dailyNew: v })} label="新词上限" /></Row>
      <Row t="每次最多复习项"><Num v={st.dailyReview} min={20} max={1000} step={20} on={(v) => setSettings({ dailyReview: v })} label="复习上限" /></Row>
      <Row t="复习中加入例句填空"><Toggle on={st.clozeInReview} onChange={(v) => setSettings({ clozeInReview: v })} label="例句填空" /></Row>
      <p className="muted small">复习算法：{FSRS_INFO.model}（{FSRS_INFO.lib}）</p>
    </section>
    <section className="card group"><h2 className="h2">外观</h2>
      <Row t="主题"><Seg value={st.theme} onChange={(v) => setSettings({ theme: v })} options={[['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']]} label="主题" /></Row>
      <Row t="减少动态效果"><Toggle on={st.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} label="减少动态效果" /></Row>
    </section>
    <section className="card group"><h2 className="h2">离线与安装</h2>
      <Row t="添加到主屏幕" d={install ? '安装为独立应用' : 'iPhone：Safari 分享按钮 → 添加到主屏幕；电脑：浏览器地址栏的安装图标'}>{install && <button className="btn sm" onClick={async () => { await install.prompt(); (window as any).__bip = null; setInstall(null); }}>安装</button>}</Row>
      <Row t="缓存离线资源" d="下载完整词典和已导入单词的发音"><button className="btn sm" disabled={!!job} onClick={() => run('正在缓存…', async () => { const ix = await loadIndex(); await loadSentences(); await manifest();
        const ks = [...ix.shards];
        for (let n = 0; n < ks.length; n++) { setJob(`正在缓存词典 ${n + 1}/${ks.length}`); const r = await cachedFetch(`data/d/${ks[n]}.json`); if (!r.ok) throw new Error('词典下载失败'); await r.arrayBuffer(); }
        setJob('正在缓存发音…');
        const failed = await prefetchWords([...s.words.values()]);
        if (failed) throw new Error(`有 ${failed} 个音频包未能缓存，请联网后重试`); })}>缓存</button></Row>
      <Row t="图片识别模型" d="约 45MB，下载后可离线识别"><button className="btn sm" disabled={!!job} onClick={() => run('正在下载识别模型…', () => runOcr(null, (p) => setJob(`正在下载识别模型 ${Math.round(p * 100)}%`)))}>下载</button></Row>
      {job && <p className="muted small" role="status">{job}</p>}
      {usage && <p className="muted small">本机已用存储约 {usage}</p>}
    </section>
    <section className="card group"><h2 className="h2">数据</h2>
      <p className="muted small">学习数据只保存在这台设备的浏览器里。换设备或清理浏览器前请先导出备份。</p>
      <div className="row wrap">
        <button className="btn" onClick={exp} data-testid="export"><Icon n="download" size={18} />导出备份</button>
        <label className="btn"><Icon n="upload" size={18} />恢复备份<input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) imp(f); e.target.value = ''; }} data-testid="restore" /></label>
        <button className="btn danger" onClick={async () => { if (confirm('确定清空全部学习数据吗？此操作无法撤销。')) { await wipeAll(); await reload(); toast('已清空'); } }} data-testid="wipe">清空数据</button>
      </div>
    </section>
    <section className="card group"><h2 className="h2">数据来源</h2>
      <ul className="sources small">
        <li>中文释义与词形：ECDICT（MIT）</li>
        <li>音标：Misaki（Apache-2.0）、CMUdict（BSD）、Britfone（MIT）</li>
        <li>真人发音：Wikimedia Commons{counts ? `，美式 ${counts[0]} 条、英式 ${counts[1]} 条` : ''}，各文件按其 CC 许可使用，<a href={asset('data/audio-credits.txt')} target="_blank" rel="noreferrer">查看署名清单</a></li>
        <li>例句：Tatoeba（CC BY 2.0 FR）</li>
        <li>派生词：Princeton WordNet 3.0</li>
        <li>合成语音：Kokoro-82M（Apache-2.0）</li>
        <li>图片识别：PP-OCRv6 / RapidOCR（Apache-2.0），ONNX Runtime Web（MIT）</li>
        <li>复习算法：ts-fsrs（MIT）</li>
      </ul>
    </section>
  </div>;
}
