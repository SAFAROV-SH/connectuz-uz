/**
 * Kirish oynasi.
 *
 * Parolni panel tekshirmaydi — `vazifa` ichki tizimi tekshiradi. Shuning
 * uchun bu yerda faqat forma va xato matni bor.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeadset, faLock, faSpinner, faUser } from '@fortawesome/free-solid-svg-icons';
import { login } from '../lib/api';

export default function Login({ onDone }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [xato, setXato] = useState('');
  const [yuborilmoqda, setYuborilmoqda] = useState(false);

  const yubor = async (e) => {
    e.preventDefault();
    setXato('');
    setYuborilmoqda(true);
    try {
      await login(username, password);
      onDone();
    } catch (err) {
      setXato(err.message);
    } finally {
      setYuborilmoqda(false);
    }
  };

  return (
    <div className="flex h-full items-center justify-center p-4">
      <form
        onSubmit={yubor}
        className="w-full max-w-sm rounded-2xl border p-6"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="mb-6 text-center">
          <div
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl text-white"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            <FontAwesomeIcon icon={faHeadset} className="text-xl" />
          </div>
          <h1 className="text-lg font-semibold">Operator CRM</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-dim)' }}>
            Qo‘ng‘iroq taxtasiga kirish
          </p>
        </div>

        <label className="mb-3 block">
          <span className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-dim)' }}>Login</span>
          <div className="relative">
            <FontAwesomeIcon
              icon={faUser}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm"
              style={{ color: 'var(--text-dim)' }}
            />
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              autoComplete="username"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>
        </label>

        <label className="mb-4 block">
          <span className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-dim)' }}>Parol</span>
          <div className="relative">
            <FontAwesomeIcon
              icon={faLock}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm"
              style={{ color: 'var(--text-dim)' }}
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>
        </label>

        {xato && (
          <p
            className="mb-4 rounded-lg px-3 py-2 text-sm"
            style={{ background: 'oklch(0.55 0.19 25 / 0.12)', color: 'oklch(0.55 0.19 25)' }}
          >
            {xato}
          </p>
        )}

        <button
          type="submit"
          disabled={yuborilmoqda || !username || !password}
          className="w-full rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-50"
          style={{ background: 'oklch(0.52 0.13 256)' }}
        >
          {yuborilmoqda ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Kirish'}
        </button>
      </form>
    </div>
  );
}
