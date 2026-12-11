import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import './index.css';

/**
 * So'rov qatlamining sozlamasi.
 *
 * `staleTime: 0` — taxta ma'lumoti tez eskiradi: boshqa operator istalgan
 * lahzada kartani ko'chirishi mumkin. Shuning uchun har ko'rsatilganda
 * yangilanadi; ortiqcha so'rovlarning oldini `refetchInterval` va SSE
 * oladi.
 *
 * `retry: 1` — yiqilgan so'rovni uzoq qayta urinish operatorga yordam
 * bermaydi: ekranda "yuklanmoqda" uzoq turgandan ko'ra, xatoni va
 * "Qayta urinish" tugmasini ko'rsatgan yaxshi.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 0, retry: 1, refetchOnReconnect: true },
    mutations: { retry: 0 },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
