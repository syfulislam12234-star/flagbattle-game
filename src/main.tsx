import {createRoot} from 'react-dom/client';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

function renderFatalError(title: string, details: string) {
  const rootEl = document.getElementById('root');
  if (!rootEl || rootEl.childElementCount > 0) return;

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;background:#060913;color:#f1f5f9;font-family:system-ui,sans-serif;padding:24px;box-sizing:border-box;';

  const card = document.createElement('div');
  card.style.cssText =
    'max-width:640px;width:100%;background:#0b1120;border:1px solid rgba(244,63,94,0.45);border-radius:16px;padding:24px;box-sizing:border-box;';

  const heading = document.createElement('h1');
  heading.textContent = title;
  heading.style.cssText = 'margin:0 0 12px;font-size:20px;color:#fb7185;';

  const pre = document.createElement('pre');
  pre.textContent = details;
  pre.style.cssText =
    'margin:0;padding:12px;background:#020617;border-radius:8px;color:#cbd5e1;font-size:12px;white-space:pre-wrap;word-break:break-word;max-height:50vh;overflow:auto;';

  card.appendChild(heading);
  card.appendChild(pre);
  wrap.appendChild(card);
  rootEl.appendChild(wrap);
}

window.addEventListener('error', (event) => {
  const details = event.error?.stack || event.message || 'Unknown script error';
  renderFatalError('Startup Error', details);
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const details =
    reason instanceof Error ? reason.stack || reason.message : String(reason);
  renderFatalError('Unhandled Error', details);
});

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    renderFatalError(
      'Mount Error',
      err instanceof Error ? err.stack || err.message : String(err)
    );
  }
}
