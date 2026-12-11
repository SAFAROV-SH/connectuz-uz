import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ShopProvider } from './lib/shop.jsx';
import './index.css';

// Ilova `connectuz.uz/bot/` ostida yashaydi — router shu prefiksdan
// boshlab yo'llarni o'qiydi (Vite ning `base` i bilan bir xil).
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename="/bot">
      <ShopProvider>
        <App />
      </ShopProvider>
    </BrowserRouter>
  </StrictMode>,
);
