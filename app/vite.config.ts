import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function serviceWorker(): Plugin {
  return {
    name: 'vocab-sw',
    apply: 'build',
    closeBundle() {
      const dir = path.resolve('dist');
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of fs.readdirSync(d)) {
          const p = path.join(d, f);
          if (fs.statSync(p).isDirectory()) walk(p);
          else files.push(path.relative(dir, p).split(path.sep).join('/'));
        }
      };
      walk(dir);
      const core = files.filter(f => f === 'index.html' || f === 'manifest.webmanifest' || f.startsWith('assets/') || f.startsWith('icons/') || f === 'data/index.json' || f === 'data/sentences.json' || f === 'data/audio.json' || f.startsWith('phonemes/'));
      const h = crypto.createHash('sha1');
      for (const f of core.sort()) h.update(f).update(fs.readFileSync(path.join(dir, f)));
      const dh = crypto.createHash('sha1');
      for (const f of files.filter((f) => /^(data|audio|ocr|tts)\//.test(f)).sort()) { const st = fs.statSync(path.join(dir, f)); dh.update(f + ':' + st.size); if (st.size < 2e6) dh.update(fs.readFileSync(path.join(dir, f))); }
      const tpl = fs.readFileSync('scripts/sw-template.js', 'utf8');
      fs.writeFileSync(path.join(dir, 'sw.js'), tpl.replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__DATA__', dh.digest('hex').slice(0, 12)).replace('__CORE__', JSON.stringify(['./', ...core])));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  build: { chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});
