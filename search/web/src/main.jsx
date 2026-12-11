import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';
import { AuthProvider } from './hooks/useAuth.jsx';
import './styles/index.css';

// `basename` — ilova nginx orqasida `/search/` ostida turadi.
// Vite'ning `base` qiymatidan olinadi, ya'ni prefiks bir joyda boshqariladi.
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <ThemeProvider>
        {/* Sozlamalar provayderi ATAYLAB bu yerda emas, <App> ichida:
            u serverdan sozlamalarni so'raydi, kirilmagan holatda esa
            bu so'rov 401 qaytaradi. Kirish oynasi hech nima so'ramasin. */}
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
