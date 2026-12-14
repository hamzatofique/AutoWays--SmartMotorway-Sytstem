import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const HOME = { admin: '/admin', supervisor: '/toll', dispatcher: '/patrol', motorist: '/motorist' };

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div>
          <h2>Sign in to AutoWays</h2>
          <p className="hint">Smart motorway operations, M-Tag tolling and patrol management</p>
        </div>
        <label htmlFor="u">Username</label>
        <input id="u" value={username} onChange={(e) => setUsername(e.target.value)}
               autoFocus autoComplete="username" />
        <label htmlFor="p">Password</label>
        <input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
               autoComplete="current-password" />
        {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <button disabled={busy || !username || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </div>
  );
}