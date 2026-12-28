import { useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast, errText } from '../components/ui';

export default function Account() {
  const { user } = useAuth();
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (next !== again) return setError('The two new passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { current_password: cur, new_password: next });
      toast('Password changed');
      setCur(''); setNext(''); setAgain('');
    } catch (err) { setError(errText(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <div className="page-head"><div><h1>My account</h1><p>Signed in as <b>{user.username}</b> <span className="role-chip">{user.role}</span></p></div></div>
      <form className="card stack" onSubmit={submit}>
        <h3 style={{ margin: 0 }}>Change password</h3>
        <div className="field"><label>Current password</label>
          <input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></div>
        <div className="field"><label>New password</label>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} required />
          <small>At least 8 characters</small></div>
        <div className="field"><label>Repeat new password</label>
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required /></div>
        {error && <div className="error">{error}</div>}
        <div><button disabled={busy || !cur || !next || !again}>{busy ? 'Saving...' : 'Change password'}</button></div>
      </form>
    </div>
  );
}
