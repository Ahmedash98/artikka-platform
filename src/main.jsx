import React from 'react';
import ReactDOM from 'react-dom/client';
import { isConfigured } from './lib/supabase';
import { AppProvider } from './lib/store';
import { NotConfigured } from './pages/Login';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isConfigured ? <AppProvider><App /></AppProvider> : <NotConfigured />}
  </React.StrictMode>,
);
