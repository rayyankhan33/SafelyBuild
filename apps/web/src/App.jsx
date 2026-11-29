import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { session } from './api.js';
import Login from './pages/Login.jsx';
import Projects from './pages/Projects.jsx';
import Users from './pages/Users.jsx';
import NotificationBell from './components/NotificationBell.jsx';
import ProjectPage from './pages/ProjectPage.jsx';

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

function Shell({ children }) {
  const s = session.get();
  const nav = useNavigate();
  const roleName = { admin: 'Administrator', engineer: 'Site engineer', investor: 'Investor' }[s?.user?.role];
  const navClass = ({ isActive }) => (isActive ? 'on' : '');
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand" aria-label="SafelyBuild home">
          <img src="/favicon.svg" alt="" />
          <span>Safely<b>Build</b></span>
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end className={navClass}>Projects</NavLink>
          {s?.user?.role === 'admin' && <NavLink to="/users" className={navClass}>Accounts</NavLink>}
        </nav>
        <span className="spacer" />
        <NotificationBell />
        <div className="user-chip">
          <span className="avatar" aria-hidden>{initials(s?.user?.full_name)}</span>
          <span className="who"><b>{s?.user?.full_name}</b><span>{roleName}</span></span>
        </div>
        <button onClick={() => { session.clear(); nav('/login'); }}>Sign out</button>
      </header>
      <main className="page">{children}</main>
    </>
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
