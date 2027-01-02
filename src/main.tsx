import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { Safe } from './components/Safe';
import { keepFresh } from './utils/autoUpdate';
import './index.css';

// Clean up any stale dev-mode service worker left from prior sessions so dynamic imports never stall
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister());
  }).catch(() => {});
}

keepFresh();
createRoot(document.getElementById('root')!).render(<Safe><App /></Safe>);
