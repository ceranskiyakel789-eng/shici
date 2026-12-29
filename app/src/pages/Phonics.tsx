import { useState } from 'react';
import { PhonemeSheet } from '../components/WordCard';
import { Icon, Seg, back } from '../components/ui';
import { PHONEMES, type Phoneme } from '../lib/phonemes';
import { useStore } from '../lib/store';
import type { Accent } from '../lib/types';

const US_ONLY = new Set(['ɜːr', 'ər', 'oʊ']);
const UK_ONLY = new Set(['ɒ', 'əʊ', 'ɪə', 'eə', 'ʊə', 'ɜː']);
export function Phonics() {
  const { s } = useStore();
  const [acc, setAcc] = useState<Accent>(s.settings.accent);
  const [p, setP] = useState<Phoneme | null>(null);
  const list = PHONEMES.filter((x) => x[acc] && !(acc === 'us' ? UK_ONLY : US_ONLY).has(x.s));
  return <div className="page">
    <button className="link" onClick={() => back()}><Icon n="back" size={16} />返回</button>
    <div className="between"><h1 className="title">音标学习</h1><Seg value={acc} onChange={setAcc} options={[['us', '美式'], ['uk', '英式']]} /></div>
    <p className="muted">点任意音标，听发音并查看口形说明。示范音为合成发音。</p>
    {[[true, '元音'], [false, '辅音']].map(([v, t]) => <section key={String(t)} className="card"><h2 className="h2">{t}</h2>
      <div className="phgrid">{list.filter((x) => x.v === v).map((x) => <button key={x.id} className="phcell" onClick={() => setP(x)}><b>{x.s}</b><span>{x.ex}</span></button>)}</div></section>)}
    {p && <PhonemeSheet p={p} acc={acc} onClose={() => setP(null)} />}
  </div>;
}
