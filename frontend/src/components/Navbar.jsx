import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

// roles: who sees the link (undefined = everyone, including logged-out visitors)
const links = [
  { to: '/', label: 'Home' },
  { to: '/motorist', label: 'Motorist', roles: ['motorist', 'admin'] },
  { to: '/toll', label: 'Toll Supervisor', roles: ['supervisor', 'admin'] },
  { to: '/patrol', label: 'Patrol Dispatch', roles: ['dispatcher', 'admin'] },
  { to: '/admin', label: 'Admin', roles: ['admin'] },
];

export default function Navbar() {
  const { user } = useAuth();
  const visible = links.filter((l) => !l.roles || (user && l.roles.includes(user.role)));
  const cls = ({ isActive }) => (isActive ? 'active' : '');

  return (
    <nav className="nav">
      <span className="brand">AutoWays</span>
      {visible.map((l) => (
        <NavLink key={l.to} to={l.to} end={l.to === '/'} className={cls}>{l.label}</NavLink>
      ))}
      {!user && <NavLink to="/login" className={cls}>Login</NavLink>}
    </nav>
  );
}
