import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import RoadScene from '../components/RoadScene';

const HOME = { admin: '/admin', supervisor: '/toll', dispatcher: '/patrol', motorist: '/motorist' };

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const user = await login(username, password);
      navigate(HOME[user.role] || '/');
    } catch (err) {
      setError(err.response?.data?.error || 'Cannot reach the server');
    } finally { setBusy(false); }
  };

  return (
    <div className="login-stage">
      {/* floating dots + moving road behind the card */}
      <div className="bubbles" aria-hidden="true">
        {Array.from({ length: 14 }).map((_, i) => (
          <i key={i} style={{ left: `${(i * 7.3) % 100}%`, '--s': `${8 + (i % 5) * 6}px`, '--t': `${9 + (i % 6) * 2}s`, '--dl': `${-(i * 1.7)}s` }} />
        ))}
      </div>
      <div className="login-copy">
        <span className="eyebrow">AutoWays</span>
        <h1><span>Welcome</span> <span className="hl">back.</span></h1>
        <p>Sign in to manage tolls, patrols and enforcement on the M-2 motorway.</p>
      </div>

      <form className="auth-card login-card" onSubmit={submit}>
        <div>
          <h2>Sign in</h2>
          <p className="hint">Smart motorway operations, M-Tag tolling and patrol management</p>
        </div>
        <div className="field">
          <label htmlFor="u">Username</label>
          <input id="u" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
        </div>
        <div className="field">
          <label htmlFor="p">Password</label>
          <div className="pw">
            <input id="p" type={show ? 'text' : 'password'} value={password}
                   onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            <button type="button" className="secondary small" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        {error && <p className="error shake" role="alert" style={{ margin: 0 }} key={error}>{error}</p>}
        <button disabled={busy || !username || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>

      <div className="login-road"><RoadScene /></div>
    </div>
  );
}
