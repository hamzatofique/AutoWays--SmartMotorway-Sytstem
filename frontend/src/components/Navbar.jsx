import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
// import { useAuth } from '../context/useAuth';
 import { useAuth } from '../context/AuthContext';
import NavRoad from './NavRoad';

const LINKS = [
  { to: '/motorist', label: 'Motorist', roles: ['motorist', 'admin'] },
  { to: '/toll', label: 'Toll', roles: ['supervisor', 'admin'] },
  { to: '/patrol', label: 'Patrol', roles: ['dispatcher', 'admin'] },
  { to: '/admin', label: 'Admin', roles: ['admin'] },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('theme') === 'dark'; } catch { return false; }
  });

  // apply + remember the theme
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }, [dark]);
  useEffect(() => setOpen(false), [loc.pathname]);   // close mobile menu after a click

  const links = user ? LINKS.filter((l) => l.roles.includes(user.role)) : [];

  return (
    <header className={'topbar' + (open ? ' open' : '')}>
      <NavLink to="/" className="brand"><span className="dot">A</span>AutoWays</NavLink>
      <button className="iconbtn menubtn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>

      <nav className="navlinks">
        <NavLink to="/" end>Home</NavLink>
        {links.map((l) => <NavLink key={l.to} to={l.to}>{l.label}</NavLink>)}
        {!user && <NavLink to="/login">Sign in</NavLink>}
      </nav>

      <div className="navright">
        <button className="iconbtn" onClick={() => setDark(!dark)} title="Light / dark mode">
          {dark ? '☀ Light' : '🌙 Dark'}
        </button>
        {user && (
          <div className="navuser">
            <NavLink to="/account" className="acct" title="My account"><strong>{user.full_name}</strong></NavLink>
            <span className="role-chip">{user.role}</span>
            <button className="iconbtn" onClick={() => { logout(); navigate('/login'); }}>Log out</button>
          </div>
        )}
      </div>
      <NavRoad />
    </header>
  );
}
