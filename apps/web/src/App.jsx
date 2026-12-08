import { useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { session } from './api.js';
import { ROLE_NAME, ShellContext } from './shell.js';
import Login from './pages/Login.jsx';
import Projects from './pages/Projects.jsx';
import Users from './pages/Users.jsx';
import NotificationBell from './components/NotificationBell.jsx';
import ProjectPage from './pages/ProjectPage.jsx';
import Icon, { Logo } from './components/Icon.jsx';
import { useTheme } from './theme.js';

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
const WORKSPACE = { admin: 'Administration', engineer: 'Engineering workspace', investor: 'Investor portal' };

export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button className="icon-btn" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}

function Shell({ children }) {
  const s = session.get();
  const nav = useNavigate();
  const role = s?.user?.role;
  const [slot, setSlot] = useState(null);
  return (
    <ShellContext.Provider value={{ slot }}>
      <div className="app">
        <aside className="side">
          <Link to="/" className="brand" aria-label="SafelyBuild home"><Logo /><span>SafelyBuild</span></Link>
          <div className="side-scroll">
            <nav className="side-nav" aria-label="Main">
              <div className="side-label">Workspace</div>
              <NavLink to="/" end><Icon name="projects" /><span>Projects</span></NavLink>
              {role === 'admin' && <NavLink to="/users"><Icon name="users" /><span>Accounts</span></NavLink>}
            </nav>
            <div className="side-project" ref={setSlot} />
          </div>
          <div className="side-foot">
            <div className="user-chip">
              <span className="avatar" aria-hidden>{initials(s?.user?.full_name)}</span>
              <span className="who"><b>{s?.user?.full_name}</b><span>{ROLE_NAME[role]}</span></span>
            </div>
            <button className="side-signout" aria-label="Sign out" onClick={() => { session.clear(); nav('/login'); }}><Icon name="logout" size={16} /><span>Sign out</span></button>
          </div>
        </aside>
        <div className="main-col">
          <header className="topbar">
            <span className="topbar-ctx"><span className="live-dot" aria-hidden />{WORKSPACE[role]}</span>
            <span className="spacer" />
            <ThemeToggle />
            <NotificationBell />
          </header>
          <main className="page">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}

function Private({ children }) {
  return session.get()?.token ? <Shell>{children}</Shell> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Private><Projects /></Private>} />
      <Route path="/users" element={<Private><Users /></Private>} />
      <Route path="/p/:id/*" element={<Private><ProjectPage /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
