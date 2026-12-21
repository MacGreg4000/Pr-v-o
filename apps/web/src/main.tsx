import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@preveo/ui/ui.css';
import './app.css';
import './i18n/index.ts';
import { App } from './App.tsx';
import { SessionProvider } from './lib/session.tsx';
import { applyTheme } from './lib/theme.ts';

applyTheme();
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><SessionProvider><App /></SessionProvider></BrowserRouter></StrictMode>,
);
