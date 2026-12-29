import { useEffect, useRef, useState } from 'react';
import { Icon, Seg, go } from '../components/ui';
import { dayKey, uid } from '../lib/db';
import { checkSpelling, lookup, norm } from '../lib/dict';
import { ocrToItems, runOcr } from '../lib/ocr';
import { decodeText, normalizePos, parseCSV, parseRows, parseText, tidyWord, type Parsed } from '../lib/parse';
import { useStore } from '../lib/store';

interface Row { key: string; on: boolean; text: string; pos: string; teacher: string; ipa: string; auto: string; autoPos: string; dup: 'none' | 'list' | 'lib'; sugg: string[]; unknown: boolean }
type Tab = 'text' | 'image' | 'file' | 'manual';

export function Import() {
  const { s, importWords, toast } = useStore();
  const [tab, setTab] = useState<Tab>('text');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [prog, setProg] = useState(0);
  const [img, setImg] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(dayKey());
  const [mw, setMw] = useState(''); const [mm, setMm] = useState(''); const [mp, setMp] = useState('');
  const prevRef = useRef<HTMLDivElement>(null);

  const enrich = async (p: { text: string; pos: string; teacher: string; ipa: string }, key = uid()): Promise<Row> => {
    const t = tidyWord(p.text);
    const d = await lookup(t).catch(() => null);
    const sp = await checkSpelling(t).catch(() => ({ ok: true, suggestions: [] as string[] }));
    return { key, on: true, text: t, pos: p.pos, teacher: p.teacher, ipa: p.ipa, auto: d?.t[0]?.[1] || '', autoPos: d?.t[0]?.[0] || '', dup: 'none', sugg: sp.suggestions, unknown: !sp.ok };
  };
  const mark = (rs: Row[]) => {
    const seen = new Set<string>();
    return rs.map((r) => {
      const k = norm(r.text);
      const dup: Row['dup'] = seen.has(k) ? 'list' : s.words.has(k) ? 'lib' : 'none';
      seen.add(k);
      return { ...r, dup };
    });
  };
  const preview = async (items: Parsed[], sk: string[], append = false) => {
    if (!items.length) { toast('没有识别到英文单词，请检查内容'); setSkipped(sk); return; }
    setBusy('正在查询词典…'); setProg(0);
    try {
      const out: Row[] = [];
      for (const it of items) out.push(await enrich(it));
      const all = mark([...(append && rows ? rows : []), ...out]);
      setRows(all.map((r) => (r.dup === 'list' ? { ...r, on: false } : r)));
      setSkipped(sk);
      setTimeout(() => prevRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } finally { setBusy(null); }
  };
  const onText = () => { const r = parseText(text); preview(r.items, r.skipped); };
  const onImage = async (f: File) => {
    if (img) URL.revokeObjectURL(img);
    setImg(URL.createObjectURL(f)); setBusy('正在准备识别…'); setProg(0);
    try {
      const r = await runOcr(f, (p, t) => { setProg(p); setBusy(t); });
      const o = await ocrToItems(r.lines);
      setBusy(null);
      await preview(o.items, o.skipped);
    } catch (e: any) { setBusy(null); toast('图片识别失败：' + (e?.message || e)); }
  };
  const onFile = async (f: File) => {
    const name = f.name.toLowerCase();
    if (f.type.startsWith('image/')) { setTab('image'); return onImage(f); }
    try {
      const buf = await f.arrayBuffer();
      if (/\.(xlsx|xls|ods)$/.test(name)) {
        const X = await import('xlsx');
        const wb = X.read(buf, { type: 'array' });
        const all: string[][] = [];
        for (const sn of wb.SheetNames) all.push(...(X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' }) as string[][]));
        const r = parseRows(all); await preview(r.items, r.skipped);
      } else if (/\.(csv|tsv)$/.test(name)) { const r = parseRows(parseCSV(decodeText(buf))); await preview(r.items, r.skipped); }
      else { const r = parseText(decodeText(buf)); await preview(r.items, r.skipped); }
      if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''));
    } catch (e: any) { toast('文件读取失败：' + (e?.message || e)); }
  };
  const onManual = async () => {
    if (!mw.trim()) return;
    await preview([{ text: mw, pos: normalizePos(mp) || mp, teacher: mm.trim(), ipa: '', raw: mw }], [], true);
    setMw(''); setMm(''); setMp('');
  };
  useEffect(() => {
    const h = (e: ClipboardEvent) => { const f = Array.from(e.clipboardData?.files || []).find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); setTab('image'); onImage(f); } };
    window.addEventListener('paste', h); return () => window.removeEventListener('paste', h);
  });

  const upd = (key: string, p: Partial<Row>) => setRows((rs) => rs && mark(rs.map((r) => (r.key === key ? { ...r, ...p } : r))));
  const recheck = async (r: Row, text = r.text) => { const n = await enrich({ ...r, text }, r.key); setRows((rs) => rs && mark(rs.map((x) => (x.key === r.key ? { ...n, on: x.on } : x)))); };
  const chosen = rows?.filter((r) => r.on && r.text.trim()) || [];
  const commit = async () => {
    setBusy('正在保存…');
    try {
      const b = await importWords(chosen.map((r) => ({ text: r.text, pos: r.pos, teacher: r.teacher.trim(), ipa: r.ipa })), title.trim(), date);
      toast(`已导入 ${b.wordIds.length} 个单词`);
      setRows(null); setText(''); go('home');
    } catch (e: any) { toast('保存失败：' + e.message); } finally { setBusy(null); }
  };

  return <div className="page">
    <h1 className="title">导入单词</h1>
    <div className="card">
      <Seg value={tab} onChange={setTab} label="导入方式" options={[['text', '粘贴'], ['image', '图片'], ['file', '文件'], ['manual', '手动']]} />
      <div className="tabbody">
        {tab === 'text' && <>
          <textarea className="paste" value={text} onChange={(e) => setText(e.target.value)} placeholder={'把老师发的单词粘贴到这里，例如：\n1. abandon 放弃\n2. ability n. 能力\nlook after 照顾'} aria-label="单词文本" data-testid="paste" />
          <button className="btn primary wide" disabled={!text.trim() || !!busy} onClick={onText} data-testid="parse">识别并预览</button>
        </>}
        {tab === 'image' && <>
          <label className="drop">
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ''; }} data-testid="image-input" />
            <Icon n="image" size={30} /><b>选择单词表或聊天截图</b><span className="muted small">在本机识别，图片不会上传。首次使用需下载约 45MB 识别模型。</span>
          </label>
          {img && <img className="ocr-img" src={img} alt="待识别图片" />}
        </>}
        {tab === 'file' && <label className="drop">
          <input type="file" accept=".txt,.csv,.tsv,.xlsx,.xls,.ods,text/plain,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} data-testid="file-input" />
          <Icon n="file" size={30} /><b>选择 TXT、CSV 或 Excel 文件</b><span className="muted small">表格每行一个单词，可包含序号、词性和中文释义。</span>
        </label>}
        {tab === 'manual' && <form className="manual" onSubmit={(e) => { e.preventDefault(); onManual(); }}>
          <input value={mw} onChange={(e) => setMw(e.target.value)} placeholder="英文单词或短语" autoCapitalize="off" aria-label="英文" data-testid="m-word" />
          <div className="row"><input className="posin" value={mp} onChange={(e) => setMp(e.target.value)} placeholder="词性" aria-label="词性" /><input className="grow" value={mm} onChange={(e) => setMm(e.target.value)} placeholder="中文释义（可留空自动补全）" aria-label="中文释义" data-testid="m-mean" /></div>
          <button className="btn primary wide" disabled={!mw.trim() || !!busy} data-testid="m-add">加入预览</button>
        </form>}
      </div>
      {busy && <div className="busy" role="status"><div className="progress"><div style={{ width: Math.max(6, prog * 100) + '%' }} /></div><span>{busy}</span></div>}
    </div>

    {rows && <div className="card preview" ref={prevRef} data-testid="preview">
      <div className="pv-head"><h2>预览与校对</h2><span className="muted">{chosen.length}/{rows.length} 个将导入</span></div>
      <div className="row wrap pv-meta">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || dayKey())} aria-label="批次日期" />
        <input className="grow" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="批次名称（可选）" aria-label="批次名称" />
      </div>
      <Summary rows={rows} />
      <div className="pv-list">
        {rows.map((r) => <div key={r.key} className={'pv-row' + (r.on ? '' : ' off')} data-testid="pv-row">
          <input type="checkbox" checked={r.on} onChange={(e) => upd(r.key, { on: e.target.checked })} aria-label={'导入 ' + r.text} />
          <div className="pv-fields">
            <div className="row">
              <input className="pv-word grow" value={r.text} onChange={(e) => upd(r.key, { text: e.target.value })} onBlur={() => recheck(r)} autoCapitalize="off" spellCheck={false} aria-label="英文" data-testid="pv-word" />
              <input className="pv-pos" value={r.pos} placeholder={r.autoPos || '词性'} onChange={(e) => upd(r.key, { pos: e.target.value })} aria-label="词性" />
            </div>
            <input className="pv-mean" value={r.teacher} placeholder={r.auto ? '自动补全：' + r.auto : '请填写中文释义'} onChange={(e) => upd(r.key, { teacher: e.target.value })} aria-label="中文释义" data-testid="pv-mean" />
            {(r.dup !== 'none' || r.unknown || (!r.teacher && !r.auto)) && <div className="pv-flags">
              {r.dup === 'list' && <span className="flag warn">列表内重复</span>}
              {r.dup === 'lib' && <span className="flag info">已在词库，保留原有记忆记录</span>}
              {r.unknown && <span className="flag warn">词典未收录，可能拼写有误</span>}
              {r.sugg.map((x) => <button key={x} className="chip sm" onClick={() => recheck(r, x)}>改为 {x}</button>)}
              {!r.teacher && !r.auto && <span className="flag warn">缺少释义</span>}
            </div>}
          </div>
          <button className="icon-btn" aria-label="删除" onClick={() => setRows((rs) => rs && mark(rs.filter((x) => x.key !== r.key)))}><Icon n="trash" size={18} /></button>
        </div>)}
      </div>
      <button className="link" onClick={() => setRows((rs) => [...(rs || []), { key: uid(), on: true, text: '', pos: '', teacher: '', ipa: '', auto: '', autoPos: '', dup: 'none', sugg: [], unknown: false }])}><Icon n="plus" size={16} />添加一行</button>
      {skipped.length > 0 && <details className="skipped"><summary>已忽略 {skipped.length} 行无法识别的内容</summary>{skipped.map((x, i) => <div key={i}>{x}</div>)}</details>}
      <div className="pv-actions"><button className="btn" onClick={() => setRows(null)}>取消</button><button className="btn primary grow" disabled={!chosen.length || !!busy} onClick={commit} data-testid="commit">确认导入 {chosen.length} 个</button></div>
    </div>}
  </div>;
}
function Summary({ rows }: { rows: Row[] }) {
  const c = (f: (r: Row) => boolean) => rows.filter(f).length;
  const a = c((r) => r.dup === 'list'), b = c((r) => r.dup === 'lib'), u = c((r) => r.unknown), f = c((r) => !r.teacher && !!r.auto);
  return <div className="tags">
    {a > 0 && <span className="tag warn">列表重复 {a}</span>}
    {b > 0 && <span className="tag info">已在词库 {b}</span>}
    {u > 0 && <span className="tag warn">疑似拼写错误 {u}</span>}
    {f > 0 && <span className="tag">自动补全释义 {f}</span>}
  </div>;
}
