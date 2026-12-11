import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { BASE } from './lib/api.js';
import { AuthProvider } from './lib/auth.jsx';
import { LiveProvider } from './lib/live.jsx';
import { PushProvider } from './lib/push.jsx';
import { ToastProvider } from './components/Toast.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={BASE}>
      <ToastProvider>
        <AuthProvider>
          <LiveProvider>
            <PushProvider>
              <App />
            </PushProvider>
          </LiveProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);
