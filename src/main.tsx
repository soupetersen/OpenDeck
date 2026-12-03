import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './components/App';

function mount() {
  let rootEl = document.getElementById('opendeck-root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'opendeck-root';
    document.body.appendChild(rootEl);
  }
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}
