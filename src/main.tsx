import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Auto-update service worker for seamless offline & kiosk reliability
registerSW({
  immediate: true,
  onRegisterError() {
    // Preview iframes or restricted browsers may block SW registration
  },
});

createRoot(document.getElementById('root')!).render(<App />);
