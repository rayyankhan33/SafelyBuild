import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, session } from '../api.js';

const PILLARS = [
  ['%', 'Progress you can verify', 'Measured from fixed site cameras, not typed in by hand.'],
  ['₨', 'Cost against budget', 'Planned spend, money spent and value of work done, side by side.'],
  ['!', 'Site safety accountability', 'Hazards are raised and cleared automatically from camera evidence.'],
];

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      session.set(await api('POST', '/auth/login', { email, password }));
      nav('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-hero">
        <div className="brand"><img src="/favicon.svg" alt="" /><span>Safely<b>Build</b></span></div>
        <div>
          <h1>Construction progress, cost and safety in one accountable record.</h1>
          <p>Track progress, spending and site safety on your construction projects.</p>
          <ul className="pillars">
            {PILLARS.map(([icon, title, text]) => (
              <li key={title}><span className="dot" aria-hidden>{icon}</span><div><b>{title}</b><span>{text}</span></div></li>
            ))}
          </ul>
        </div>
        <div className="foot">Evidence-based reporting for engineers, investors and administrators.</div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand"><img src="/favicon.svg" alt="" /><span>SafelyBuild</span></div>
          <h2>Sign in</h2>
          <p className="muted small" style={{ margin: 0 }}>Use the account your administrator created for you.</p>
          <form className="card" onSubmit={submit} aria-busy={busy}>
            <label className="field">Email<input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="field">Password<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <div className="err" role="alert">{error}</div>}
            <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </div>
      </main>
    </div>
  );
}
