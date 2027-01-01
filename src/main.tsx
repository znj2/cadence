import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/overview.css';
import './styles/pages.css';
import './styles/companion.css';
import './styles/planning.css';
import './styles/study.css';
import './styles/fitness.css';
import './styles/goals.css';
import './styles/stats.css';
import './styles/billing.css';
import './styles/landing.css';
import './styles/demo.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app still works without offline shell caching.
    });
  });
}
