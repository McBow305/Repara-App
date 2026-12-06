import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { AuthProvider } from './context/AuthContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';

import { initRumObserver } from './utils/rum.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>,
);

const scheduleRum = () => {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(() => initRumObserver(), { timeout: 2500 });
  } else {
    window.setTimeout(() => initRumObserver(), 1200);
  }
};

if (document.readyState === 'complete') {
  scheduleRum();
} else {
  window.addEventListener('load', scheduleRum, { once: true });
}
