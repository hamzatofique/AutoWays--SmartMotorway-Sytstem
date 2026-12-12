import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const tone = (s) =>
  ['Active', 'Completed', 'Paid', 'Valid'].includes(s) ? 'ok'
  : ['Violation', 'Blocked', 'Suspended', 'Unpaid'].includes(s) ? 'bad' : 'warn';
const Badge = ({ s }) => <span className={'badge ' + tone(s)}>{s}</span>;
const fmt = (d) => (d ? new Date(d).toLocaleString() : '-');
const rs = (n) => 'Rs ' + Number(n || 0).toLocaleString();

export default function MotoristPortal() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [motorists, setMotorists] = useState([]);        // admin only
  const [motoristId, setMotoristId] = useState(isAdmin ? '' : user.motorist_id);
  const [data, setData] = useState(null);
  const [amounts, setAmounts] = useState({});            // top-up amount per M-Tag
  const [msg, setMsg] = useState(null);                  // { type, text }

  // admin picks any motorist; a motorist only ever sees their own account
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/motorists').then((r) => {
      setMotorists(r.data);
      if (r.data.length) setMotoristId(r.data[0].motorist_id);
    }).catch((e) => setMsg({ type: 'err', text: e.response?.data?.error || e.message }));
  }, [isAdmin]);

  const load = () => {
    if (!motoristId) return;
    api.get(`/motorists/${motoristId}/summary`)
      .then((r) => setData(r.data))
      .catch((e) => setMsg({ type: 'err', text: e.response?.data?.error || e.message }));
  };
  useEffect(() => { load(); }, [motoristId]);

  const topUp = async (mtagId) => {
    try {
      const r = await api.post(`/mtag/${mtagId}/topup`, { amount: Number(amounts[mtagId]) });
      setMsg({ type: 'ok', text: `Top-up successful. New balance: ${rs(r.data.wallet_balance)}` });
      setAmounts({ ...amounts, [mtagId]: '' });
      load();
    } catch (e) { setMsg({ type: 'err', text: e.response?.data?.error || e.message }); }
  };

  const pay = async (challanId) => {
    try {
      await api.post(`/challans/${challanId}/pay`);
      setMsg({ type: 'ok', text: `Challan #${challanId} paid` });
      load();
    } catch (e) { setMsg({ type: 'err', text: e.response?.data?.error || e.message }); }
  };

  if (!data) return <div className="page"><h1>Motorist Portal</h1>{msg && <p className="error">{msg.text}</p>}</div>;
  const { profile: p, vehicles, trips, challans } = data;

  return (
    <div className="page">
      <h1>Motorist Portal</h1>

      {isAdmin && (
        <div className="toolbar">
          <label>Motorist:</label>
          <select value={motoristId} onChange={(e) => setMotoristId(e.target.value)}>
            {motorists.map((m) => (
              <option key={m.motorist_id} value={m.motorist_id}>
                {m.first_name} {m.last_name}
              </option>
            ))}
          </select>
        </div>
      )}

      {msg && <p className={msg.type === 'ok' ? '' : 'error'}
                 style={msg.type === 'ok' ? { color: 'green' } : undefined}>{msg.text}</p>}

      <div className="section">
        <h2>{p.first_name} {p.last_name}</h2>
        <p>
          Licence {p.license_no} (expires {p.license_expiry ? new Date(p.license_expiry).toLocaleDateString() : '-'}){' '}
          <Badge s={p.license_status} /> | Demerit points: <b>{p.demerit_points}</b> | Phone: {p.phone}
        </p>
      </div>

      <div className="section">
        <h2>My vehicles and M-Tag wallets</h2>
        <table>
          <thead><tr><th>Plate</th><th>Vehicle</th><th>Class</th><th>M-Tag</th>
            <th>Status</th><th>Wallet</th><th>Top up</th></tr></thead>
          <tbody>
            {vehicles.length === 0 && <tr><td colSpan="7">No vehicles.</td></tr>}
            {vehicles.map((v) => (
              <tr key={v.vehicle_id}>
                <td>{v.plate_no}</td><td>{v.make_model}</td><td>{v.class_code}</td>
                <td>{v.rfid_tag_uid || 'No M-Tag'}</td>
                <td>{v.mtag_status && <Badge s={v.mtag_status} />}</td>
                <td>
                  {v.mtag_id && rs(v.wallet_balance)}
                  {v.mtag_id && v.wallet_balance < v.min_balance &&
                    <span style={{ color: 'crimson' }}> (below minimum {rs(v.min_balance)})</span>}
                </td>
                <td>
                  {v.mtag_id && (<>
                    <input type="number" min="1" style={{ width: 90 }} placeholder="Amount"
                           value={amounts[v.mtag_id] || ''}
                           onChange={(e) => setAmounts({ ...amounts, [v.mtag_id]: e.target.value })} />
                    <button disabled={!amounts[v.mtag_id]} onClick={() => topUp(v.mtag_id)}>Add</button>
                  </>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>My trips</h2>
        <table>
          <thead><tr><th>Plate</th><th>Entry</th><th>Exit</th><th>Avg speed</th>
            <th>Toll</th><th>Status</th></tr></thead>
          <tbody>
            {trips.length === 0 && <tr><td colSpan="6">No trips yet.</td></tr>}
            {trips.map((t) => (
              <tr key={t.trip_id}>
                <td>{t.plate_no}</td><td>{fmt(t.entry_time)}</td><td>{fmt(t.exit_time)}</td>
                <td>{t.avg_speed ? t.avg_speed + ' km/h' : '-'}</td>
                <td>{rs(t.toll)}</td><td><Badge s={t.trip_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>My challans</h2>
        <table>
          <thead><tr><th>#</th><th>Plate</th><th>Violation</th><th>Fine</th>
            <th>Issued</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {challans.length === 0 && <tr><td colSpan="7">No challans. Drive safe!</td></tr>}
            {challans.map((c) => (
              <tr key={c.challan_id}>
                <td>{c.challan_id}</td><td>{c.plate_no}</td><td>{c.violation_type}</td>
                <td>{rs(c.fine)}</td><td>{fmt(c.issued_at)}</td>
                <td><Badge s={c.payment_status} /></td>
                <td>{c.payment_status === 'Unpaid' &&
                  <button onClick={() => pay(c.challan_id)}>Pay</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}