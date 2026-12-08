import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, session } from '../api.js';
import Icon, { Logo } from '../components/Icon.jsx';
import LoginBackdrop from '../components/LoginBackdrop.jsx';
import { gsap, reducedMotion } from '../motion.js';

const PILLARS = [
  ['progress', 'Verified progress', 'Measured by fixed site cameras.'],
  ['budget', 'Cost against budget', 'Planned and actual spend, side by side.'],
  ['safety', 'Site safety', 'Hazards flagged and cleared automatically.'],
];

// [role, label shown on the choice, icon, how the account is named in messages]
const ROLES = [['engineer', 'Engineer', 'design', 'an engineer'], ['investor', 'Investor', 'budget', 'an investor'], ['admin', 'Admin', 'access', 'an administrator']];
const ROLE_KEY = 'sb_last_role';
const lastRole = () => { try { const r = localStorage.getItem(ROLE_KEY); return ROLES.some(([k]) => k === r) ? r : ''; } catch { return ''; } };

// The sign-in page is always light, whatever theme the app uses after sign-in.
// The person first says which kind of account they are signing in with; the choice is checked against the
// account's real role (the server's answer decides what they can see, the choice only guards against mix-ups).
export default function Login() {
  const nav = useNavigate();
  const [role, setRole] = useState(lastRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const root = useRef(null);

  useLayoutEffect(() => {
    if (!root.current || reducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.auth-hero .reveal', { opacity: 0, y: 18, duration: 0.7, ease: 'power3.out', stagger: 0.08, delay: 0.1, clearProps: 'opacity,transform' });
      gsap.from('.auth-card', { opacity: 0, y: 16, duration: 0.7, ease: 'power2.out', delay: 0.25, clearProps: 'opacity,transform' });
    }, root.current);
    return () => ctx.revert();
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!role) { setError('Choose whether you are signing in as an engineer, an investor or an admin.'); return; }
    setBusy(true);
    try {
      const s = await api('POST', '/auth/login', { email, password });
      if (s?.user?.role !== role) {
        const [, label, , chosen] = ROLES.find(([k]) => k === role);
        const actual = ROLES.find(([k]) => k === s?.user?.role);
        setError(actual
          ? `This is ${actual[3]} account, not ${chosen} account. Choose "${actual[1]}" above and sign in again.`
          : `This account cannot sign in as ${label}.`);
        return;
      }
      try { localStorage.setItem(ROLE_KEY, role); } catch { /* not remembered in private mode */ }
      session.set(s);
      nav('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth" ref={root}>
      <LoginBackdrop />
      <section className="auth-hero">
        <div className="brand reveal"><Logo size={34} /><span>SafelyBuild</span></div>
        <div className="auth-copy">
          <h1 className="reveal">Construction progress, cost and safety in one record.</h1>
          <p className="reveal">Evidence from site cameras for engineers, investors and administrators.</p>
          <ul className="pillars">
            {PILLARS.map(([icon, title, text]) => (
              <li key={title} className="reveal"><span className="dot"><Icon name={icon} size={17} /></span><div><b>{title}</b><span>{text}</span></div></li>
            ))}
          </ul>
        </div>
      </section>
      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand"><Logo size={32} /><span>SafelyBuild</span></div>
          <h2>Sign in</h2>
          <p className="muted" style={{ margin: 0 }}>Use the account your administrator gave you.</p>
          <form onSubmit={submit} aria-busy={busy} className="auth-form">
            <fieldset className="role-pick">
              <legend>Sign in as</legend>
              <div className="role-options">
                {ROLES.map(([k, label, icon]) => (
                  <label key={k} className={role === k ? 'role-opt on' : 'role-opt'}>
                    <input type="radio" name="role" value={k} checked={role === k} autoFocus={!role && k === ROLES[0][0]} onChange={() => { setRole(k); setError(''); }} />
                    <Icon name={icon} size={18} /><span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field">Email<input type="email" required autoFocus={!!role} autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></label>
            <label className="field">Password<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <div className="err" role="alert">{error}</div>}
            <button className="primary" disabled={busy}>{busy ? 'Signing in…' : <>Sign in<Icon name="arrow" size={16} /></>}</button>
          </form>
        </div>
      </main>
    </div>
  );
}
