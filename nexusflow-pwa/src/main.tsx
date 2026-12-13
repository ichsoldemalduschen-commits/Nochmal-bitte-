import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppErrorBoundary, installUpdateReload } from './components/AppErrorBoundary';
import { IS_PREVIEW } from './config/previewScope';
import { PreviewBadge } from './components/PreviewBadge';
import './index.css';

installUpdateReload();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
    {IS_PREVIEW && <PreviewBadge />}
  </React.StrictMode>
);