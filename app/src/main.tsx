import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './lib/store';
import './styles.css';

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).__bip = e; window.dispatchEvent(new Event('bip')); });
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}));
}
createRoot(document.getElementById('root')!).render(<StoreProvider><App /></StoreProvider>);
