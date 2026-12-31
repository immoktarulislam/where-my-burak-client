'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BusFront, UserPlus } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      router.push('/');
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
        <h1>Create your account</h1>
        <p className="muted" style={{ marginBottom: 18 }}>Passenger accounts can save favourite routes and receive updates. Staff accounts are created by an admin.</p>
        {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}
        <form className="stack" style={{ gap: 13 }} onSubmit={submit}>
          <div className="field">
            <label htmlFor="reg-name">Full name</label>
            <input id="reg-name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </div>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input id="reg-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="field">
            <label htmlFor="reg-phone">Phone (optional)</label>
            <input id="reg-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+8801…" />
          </div>
          <div className="field">
            <label htmlFor="reg-password">Password (min 8 characters)</label>
            <input id="reg-password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="reg-confirm">Confirm password</label>
            <input id="reg-confirm" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : <UserPlus size={17} />} Create account
          </button>
        </form>
        <p className="small muted" style={{ marginTop: 14 }}>
          Already registered? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
