import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { Badge, Spinner, Empty, useToast, rs, fmt, fmtDate, errText } from '../components/ui';

export default function MotoristPortal() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';

  const [motorists, setMotorists] = useState([]);        // admin only
  const [motoristId, setMotoristId] = useState(isAdmin ? '' : user.motorist_id);
  const [data, setData] = useState(null);
  const [amounts, setAmounts] = useState({});            // top-up amount per M-Tag
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [noMotorists, setNoMotorists] = useState(false);

  // admin picks any motorist; a motorist only ever sees their own account
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/motorists').then((r) => {
      setMotorists(r.data);
      if (r.data.length) setMotoristId(r.data[0].motorist_id); else setNoMotorists(true);
    }).catch((e) => setError(errText(e)));
  }, [isAdmin]);

  const load = () => {
    if (!motoristId) return;
    setError('');
    api.get(`/motorists/${motoristId}/summary`)
      .then((r) => setData(r.data))
      .catch((e) => setError(errText(e)));
  };
  useEffect(() => { setData(null); load(); }, [motoristId]); // eslint-disable-line

  const topUp = async (mtagId, value) => {
    const amount = Number(value ?? amounts[mtagId]);
    setBusy(true);
    try {
      const r = await api.post(`/mtag/${mtagId}/topup`, { amount });
      toast(`Top-up successful. New balance: ${rs(r.data.wallet_balance)}`);
      setAmounts({ ...amounts, [mtagId]: '' });
      load();
    } catch (e) { toast(errText(e), 'err'); }
    finally { setBusy(false); }
  };

  const pay = async (challanId) => {
    setBusy(true);
    try {
      await api.post(`/challans/${challanId}/pay`);
      toast(`Challan #${challanId} paid`);
      load();
    } catch (e) { toast(errText(e), 'err'); }
    finally { setBusy(false); }
  };

  if (error && !data) return <div className="page"><h1>Motorist portal</h1><div className="error">{error}</div></div>;
  if (noMotorists) return <div className="page"><h1>Motorist portal</h1><div className="section"><Empty>No motorists in the database yet.</Empty></div></div>;
  if (!data) return <div className="page"><h1>Motorist portal</h1><Spinner /></div>;

  const { profile: p, vehicles, trips, challans } = data;
  const unpaid = challans.filter((c) => c.payment_status === 'Unpaid');
  const unpaidTotal = unpaid.reduce((a, c) => a + c.fine, 0);
  const initials = `${p.first_name?.[0] || ''}${p.last_name?.[0] || ''}`.toUpperCase();

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Motorist portal</h1><p>Your vehicles, wallets, trips and fines</p></div>
        {isAdmin && (
          <div className="toolbar" style={{ margin: 0 }}>
            <label>Motorist</label>
            <select value={motoristId} onChange={(e) => setMotoristId(e.target.value)}>
              {motorists.map((m) => <option key={m.motorist_id} value={m.motorist_id}>{m.first_name} {m.last_name}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="section">
        <div className="profile">
          <div className="avatar">{initials}</div>
          <div className="meta"><b style={{ fontSize: '1.2rem' }}>{p.first_name} {p.last_name}</b><span style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.85rem' }}>{p.phone || ''}</span></div>
          <div className="meta"><span>Licence</span><b>{p.license_no || '-'}</b></div>
          <div className="meta"><span>Expires</span><b>{fmtDate(p.license_expiry)}</b></div>
          <div className="meta"><span>Status</span><Badge s={p.license_status} /></div>
          <div className="meta"><span>Demerit points</span><b>{p.demerit_points} / 20</b></div>
          <div className="meta"><span>Unpaid fines</span><b style={{ color: unpaidTotal ? 'var(--red)' : 'inherit' }}>{rs(unpaidTotal)}</b></div>
        </div>
        {p.demerit_points >= 15 && (
          <p className="notice" style={{ marginTop: 14, marginBottom: 0 }}>
            Careful: the licence is suspended automatically at 20 demerit points.
          </p>
        )}
      </div>

      <h2>My vehicles and M-Tag wallets</h2>
      {vehicles.length === 0 ? <div className="section"><Empty>No vehicles.</Empty></div> : (
        <div className="wallets" style={{ marginBottom: 20 }}>
          {vehicles.map((v) => {
            const low = v.mtag_id && v.wallet_balance < v.min_balance;
            return (
              <div key={v.vehicle_id} className={'wallet' + (low ? ' low' : '')}>
                <div className="plate">{v.plate_no}</div>
                <div>{v.make_model} · {v.class_code}</div>
                {v.mtag_id ? (<>
                  <div className="tag">{v.rfid_tag_uid} · {v.mtag_status}</div>
                  <div className="bal">{rs(v.wallet_balance)}</div>
                  <div className="min">{low ? `Below the minimum of ${rs(v.min_balance)}: the barrier will not open` : `Minimum to enter: ${rs(v.min_balance)}`}</div>
                  <div className="topup">
                    <input type="number" min="1" placeholder="Amount (Rs)" value={amounts[v.mtag_id] || ''}
                           onChange={(e) => setAmounts({ ...amounts, [v.mtag_id]: e.target.value })} />
                    <button disabled={busy || !amounts[v.mtag_id]} onClick={() => topUp(v.mtag_id)}>Add</button>
                  </div>
                  <div className="quick">
                    {[500, 1000, 2000].map((a) => (
                      <button key={a} disabled={busy} onClick={() => topUp(v.mtag_id, a)}>+{a}</button>
                    ))}
                  </div>
                </>) : <div className="tag" style={{ marginTop: 10 }}>No M-Tag on this vehicle</div>}
              </div>
            );
          })}
        </div>
      )}

      <div className="section">
        <h2>My trips</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Plate</th><th>Entry</th><th>Exit</th><th>Avg speed</th><th>Toll</th><th>Status</th></tr></thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.trip_id}>
                  <td>{t.plate_no}</td><td className="nowrap">{fmt(t.entry_time)}</td><td className="nowrap">{fmt(t.exit_time)}</td>
                  <td>{t.avg_speed ? t.avg_speed + ' km/h' : '-'}</td><td>{rs(t.toll)}</td><td><Badge s={t.trip_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {trips.length === 0 && <Empty>No trips yet.</Empty>}
        </div>
      </div>

      <div className="section">
        <h2>My challans</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Plate</th><th>Violation</th><th>Fine</th><th>Issued</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {challans.map((c) => (
                <tr key={c.challan_id}>
                  <td>{c.challan_id}</td><td>{c.plate_no}</td><td>{c.violation_type}</td>
                  <td>{rs(c.fine)}</td><td className="nowrap">{fmt(c.issued_at)}</td>
                  <td><Badge s={c.payment_status} /></td>
                  <td>{c.payment_status === 'Unpaid' && <button className="small" disabled={busy} onClick={() => pay(c.challan_id)}>Pay</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {challans.length === 0 && <Empty>No challans. Drive safe!</Empty>}
        </div>
      </div>
    </div>
  );
}
