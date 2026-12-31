'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BusFront, LogIn } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { User } from '@/lib/types';

const demoAccounts = [
  { label: 'Super Admin', email: 'admin@smartbus.local', password: 'Admin@123' },
  { label: 'Dispatcher', email: 'dispatcher@smartbus.local', password: 'Dispatch@123' },
  { label: 'Driver (active trip)', email: 'driver@smartbus.local', password: 'Driver@123' },
  { label: 'Driver 2 (scheduled)', email: 'driver2@smartbus.local', password: 'Driver@123' },
  { label: 'Passenger', email: 'passenger@smartbus.local', password: 'Passenger@123' },
];

function destinationFor(user: User): string {
  if (user.role === 'super_admin' || user.role === 'dispatcher') return '/admin';
  if (user.role === 'driver') return '/driver';
  return '/';
}

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setError('');
    setBusy(true);
    try {
      const user = await login(loginEmail, loginPassword);
      router.push(destinationFor(user));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="row" style={{ marginBottom: 14 }}>
          <span className="brand-mark"><BusFront size={18} /></span>
          <strong>SmartBus</strong>
        </div>
        <h1>Welcome back</h1>
        <p className="muted" style={{ marginBottom: 18 }}>Sign in to track buses, manage operations or drive a trip.</p>
        {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}
        <form
          className="stack"
          style={{ gap: 13 }}
          onSubmit={(event) => {
            event.preventDefault();
            void doLogin(email, password);
          }}
        >
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <LogIn size={17} />} Sign in
          </button>
        </form>
        <p className="small muted" style={{ marginTop: 14 }}>
          New passenger? <Link href="/register">Create an account</Link>
        </p>

        <div className="demo-accounts">
          <strong className="small">Local demo accounts (click to sign in)</strong>
          <div className="demo-grid">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                className="demo-btn"
                disabled={busy}
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  void doLogin(account.email, account.password);
                }}
              >
                <strong>{account.label}</strong>
                <br />
                <span className="muted">{account.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
