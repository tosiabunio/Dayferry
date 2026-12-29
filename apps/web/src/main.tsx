import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PublicView } from './Sharing.tsx';
import { prepareCapture } from './Capture.tsx';
import { App } from './App.tsx';
import './styles.css';

prepareCapture();
createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.pathname === '/share' ? <PublicView /> : <App />}</StrictMode>,
);

// Keeps the app's files on the device, so that it opens offline (service-worker.js). Not while
// developing, where the files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
