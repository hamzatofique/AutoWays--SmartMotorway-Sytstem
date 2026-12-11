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
    <form onSubmit={submit} style={{ maxWidth: 340, margin: '60px auto', display: 'grid', gap: 12 }}>
      <h2>Sign in to AutoWays</h2>
      <input placeholder="Username" value={username}
             onChange={(e) => setUsername(e.target.value)} autoFocus />
      <input type="password" placeholder="Password" value={password}
             onChange={(e) => setPassword(e.target.value)} />
      {error && <p style={{ color: 'crimson', margin: 0 }}>{error}</p>}
      <button disabled={busy || !username || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
    </form>
  );
}