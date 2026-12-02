import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter as Router } from 'react-router-dom';

import App from './App';
import { SessionProvider } from './global/session';
import './main.css';

createRoot(document.getElementById('app') as HTMLElement).render(
  <StrictMode>
    <Router basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </Router>
  </StrictMode>
);
