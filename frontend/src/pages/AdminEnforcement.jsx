import { useEffect, useState } from 'react';
import api from '../api';
import AdminTabs from '../components/AdminTabs';
import DbTrace from '../components/DbTrace';
import { Badge, Empty, useToast, rs, fmt, errText } from '../components/ui';

const SUGGEST = { 'Lane Violation': 2000, Seatbelt: 1500, 'Illegal Parking': 1000, 'Reckless Driving': 5000, 'Expired Documents': 2500, Other: 1000 };

export default function AdminEnforcement() {
  const toast = useToast();
  const [opt, setOpt] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState('');

  // weighbridge form
  const [w, setW] = useState({ wb_id: '', vehicle_id: '', measured_weight_kg: '' });
  const [wRes, setWRes] = useState(null);
  const [wErr, setWErr] = useState('');
  // officer challan form
  const [c, setC] = useState({ vehicle_id: '', officer_id: '', violation_type: 'Lane Violation', fine_amount: 2000, demerit_added: 2 });
  const [cRes, setCRes] = useState(null);
  const [cErr, setCErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [trace, setTrace] = useState([]);
  const [traceFor, setTraceFor] = useState('');

  const loadLog = () => api.get('/admin/weigh-log').then((r) => setLog(r.data)).catch(() => {});
  useEffect(() => {
    api.get('/admin/enforcement/options').then((r) => {
      setOpt(r.data);
      const active = r.data.stations.find((s) => s.status === 'Active');
      setW((x) => ({ ...x, wb_id: active?.wb_id || '', vehicle_id: r.data.vehicles[0]?.vehicle_id || '' }));
      setC((x) => ({ ...x, vehicle_id: r.data.vehicles[0]?.vehicle_id || '', officer_id: r.data.officers[0]?.officer_id || '' }));
    }).catch((e) => setError(errText(e)));
    loadLog();
  }, []);

  const veh = opt?.vehicles.find((v) => String(v.vehicle_id) === String(w.vehicle_id));

  const weigh = async (e) => {
    e.preventDefault(); setWErr(''); setWRes(null); setBusy(true);
    try {
      const { data } = await api.post('/admin/weigh', w);
      setWRes(data); loadLog();
      setTraceFor('w');
      setTrace([
        { kind: 'sql', title: 'API inserts one weighing', detail: `INSERT INTO Axle_Weight_Log (wb_id, vehicle_id, measured_weight_kg)\nVALUES (${w.wb_id}, ${w.vehicle_id}, ${w.measured_weight_kg});` },
        { kind: 'trigger', title: 'BEFORE INSERT trigger trg_weight ran', detail: `Looked up the vehicle class limit${veh ? ` (${veh.max_gross_weight_kg.toLocaleString()} kg)` : ''}. overload_kg = GREATEST(measured - limit, 0) = ${data.overload_kg.toLocaleString()}.` },
        data.overload_kg > 0
          ? { kind: 'block', title: `Challan #${data.challan?.challan_id ?? ''} inserted`, detail: `Fine = 5000 + 2 x ${data.overload_kg.toLocaleString()} = ${rs(data.challan?.fine_amount)}. action_taken = '${data.action_taken}'.` }
          : { kind: 'ok', title: 'No challan', detail: `action_taken = '${data.action_taken}'.` },
        { kind: 'row', title: `Row saved in Axle_Weight_Log (#${data.weight_log_id})` },
      ]);
      toast(data.overload_kg > 0 ? 'Overloaded: challan issued' : 'Weight is within the limit');
    } catch (err) { setWErr(errText(err)); } finally { setBusy(false); }
  };

  const issue = async (e) => {
    e.preventDefault(); setCErr(''); setCRes(null); setBusy(true);
    try {
      const { data } = await api.post('/admin/officer-challan', c);
      setCRes(data); toast(`Challan #${data.challan_id} issued`);
      setTraceFor('c');
      setTrace([
        { kind: 'sql', title: 'API opens a transaction (BEGIN)' },
        { kind: 'row', title: 'INSERT INTO E_Challan_Ticket', detail: `officer_id = ${c.officer_id}, camera_id = NULL, violation = '${c.violation_type}', fine = ${rs(c.fine_amount)}` },
        { kind: 'row', title: 'UPDATE Motorist SET demerit_points', detail: `+${c.demerit_added || 0} points, so the total is now ${data.demerit_points}. Suspended at 20.` },
        data.license_status !== 'Valid' ? { kind: 'block', title: `Licence status = ${data.license_status}` } : { kind: 'ok', title: 'Licence still Valid' },
        { kind: 'ok', title: 'COMMIT', detail: 'Both changes are saved together, or neither is.' },
      ]);
    } catch (err) { setCErr(errText(err)); } finally { setBusy(false); }
  };

  if (error) return <div className="page"><AdminTabs /><div className="error">{error}</div></div>;
  if (!opt) return <div className="page"><AdminTabs /><div className="spinner" /></div>;

  return (
    <div className="page">
      <div className="page-head"><div><h1>Enforcement desk</h1>
        <p>Weigh a vehicle or issue an officer challan. The database applies the rules.</p></div></div>
      <AdminTabs />

      <div className="grid-2">
        <form className="card stack" onSubmit={weigh}>
          <h3 style={{ margin: 0 }}>⚖️ Weighbridge reading</h3>
          <p className="muted" style={{ margin: 0 }}>
            Inserts into <code>Axle_Weight_Log</code>. The trigger <code>trg_weight</code> calculates the overload
            and creates the challan (Rs 5,000 + Rs 2 per extra kg).
          </p>
          <div className="field"><label>Weighbridge</label>
            <select value={w.wb_id} onChange={(e) => setW({ ...w, wb_id: e.target.value })}>
              {opt.stations.map((s) => <option key={s.wb_id} value={s.wb_id}>{s.station_code} ({s.status})</option>)}
            </select></div>
          <div className="field"><label>Vehicle</label>
            <select value={w.vehicle_id} onChange={(e) => setW({ ...w, vehicle_id: e.target.value })}>
              {opt.vehicles.map((v) => <option key={v.vehicle_id} value={v.vehicle_id}>{v.plate_no} · {v.class_code} · {v.motorist}</option>)}
            </select>
            {veh && <small>Legal limit for this class: {veh.max_gross_weight_kg.toLocaleString()} kg</small>}</div>
          <div className="field"><label>Measured weight (kg)</label>
            <input type="number" min="1" value={w.measured_weight_kg} onChange={(e) => setW({ ...w, measured_weight_kg: e.target.value })} required />
            {veh && <div className="btn-row">
              <button type="button" className="secondary small" onClick={() => setW({ ...w, measured_weight_kg: veh.max_gross_weight_kg - 1000 })}>Legal</button>
              <button type="button" className="secondary small" onClick={() => setW({ ...w, measured_weight_kg: veh.max_gross_weight_kg + 3000 })}>Overload +3000</button>
            </div>}</div>
          {wErr && <div className="error">{wErr}</div>}
          {wRes && (
            <div className={'result' + (wRes.overload_kg > 0 ? ' bad' : '')} style={{ marginTop: 0 }}>
              <b>{wRes.action_taken}</b>
              <ul>
                <li>Measured: {wRes.measured_weight_kg.toLocaleString()} kg</li>
                <li>Overload: {wRes.overload_kg.toLocaleString()} kg</li>
                {wRes.challan && <li>Challan #{wRes.challan.challan_id}: fine {rs(wRes.challan.fine_amount)}</li>}
              </ul>
            </div>)}
          {traceFor === 'w' && <DbTrace steps={trace} />}
          <div><button disabled={busy || !w.measured_weight_kg}>Record weighing</button></div>
        </form>

        <form className="card stack" onSubmit={issue}>
          <h3 style={{ margin: 0 }}>👮 Officer challan</h3>
          <p className="muted" style={{ margin: 0 }}>
            Issued by a patrol officer (not by a camera). Demerit points are added to the motorist and the
            licence is suspended at 20.
          </p>
          <div className="field"><label>Vehicle</label>
            <select value={c.vehicle_id} onChange={(e) => setC({ ...c, vehicle_id: e.target.value })}>
              {opt.vehicles.map((v) => <option key={v.vehicle_id} value={v.vehicle_id}>{v.plate_no} · {v.motorist}</option>)}
            </select></div>
          <div className="field"><label>Officer</label>
            <select value={c.officer_id} onChange={(e) => setC({ ...c, officer_id: e.target.value })}>
              {opt.officers.map((o) => <option key={o.officer_id} value={o.officer_id}>{o.badge_no} · {o.name}</option>)}
            </select></div>
          <div className="field"><label>Violation</label>
            <select value={c.violation_type}
                    onChange={(e) => setC({ ...c, violation_type: e.target.value, fine_amount: SUGGEST[e.target.value] })}>
              {opt.types.map((t) => <option key={t}>{t}</option>)}
            </select></div>
          <div className="form-grid">
            <div className="field"><label>Fine (Rs)</label>
              <input type="number" min="0" max="100000" value={c.fine_amount} onChange={(e) => setC({ ...c, fine_amount: e.target.value })} /></div>
            <div className="field"><label>Demerit points</label>
              <input type="number" min="0" max="10" value={c.demerit_added} onChange={(e) => setC({ ...c, demerit_added: e.target.value })} /></div>
          </div>
          {cErr && <div className="error">{cErr}</div>}
          {cRes && (
            <div className={'result' + (cRes.license_status !== 'Valid' ? ' bad' : '')} style={{ marginTop: 0 }}>
              <b>Challan #{cRes.challan_id} issued</b>
              <ul><li>Motorist now has {cRes.demerit_points} demerit points</li>
                <li>Licence: {cRes.license_status}</li></ul>
            </div>)}
          {traceFor === 'c' && <DbTrace steps={trace} />}
          <div><button disabled={busy}>Issue challan</button></div>
        </form>
      </div>

      <div className="card">
        <h3>Recent weighbridge readings</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Plate</th><th>Station</th><th>Weight (kg)</th><th>Overload (kg)</th><th>Result</th><th>When</th></tr></thead>
            <tbody>
              {log.map((l) => (
                <tr key={l.weight_log_id}>
                  <td>{l.weight_log_id}</td><td><b>{l.plate_no}</b></td><td>{l.station_code}</td>
                  <td>{l.measured_weight_kg.toLocaleString()}</td><td>{l.overload_kg.toLocaleString()}</td>
                  <td><Badge s={l.overload_kg > 0 ? 'Violation' : 'Completed'} /> {l.action_taken}</td>
                  <td className="nowrap">{fmt(l.weighed_at)}</td>
                </tr>))}
            </tbody>
          </table>
          {log.length === 0 && <Empty>No readings yet.</Empty>}
        </div>
      </div>
    </div>
  );
}
