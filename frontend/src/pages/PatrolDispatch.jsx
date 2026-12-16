import { useEffect, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';

const UNIT_TONE = { Available: 'ok', Dispatched: 'warn' };      // anything else -> bad
const INCIDENT_TONE = { Cleared: 'ok', Dispatched: 'warn' };    // 'Open' -> bad

export default function PatrolDispatch() {
  const [units, setUnits] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [unitId, setUnitId] = useState({});   // chosen unit per incident
  const [msg, setMsg] = useState(null);       // { type, text }

  const [tick, setTick] = useState(0);       // bump to refetch units and incidents
  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    Promise.all([api.get('/patrol/units'), api.get('/patrol/incidents')])
      .then(([u, i]) => { setUnits(u.data); setIncidents(i.data); })
      .catch((e) => setMsg({ type: 'err', text: e.response?.data?.error || e.message }));
  }, [tick]);

  const dispatch = async (incident_id) => {
    try {
      await api.post('/patrol/dispatch', { incident_id, unit_id: unitId[incident_id] });
      setMsg({ type: 'ok', text: 'Unit dispatched' });
    } catch (e) {
      setMsg({ type: 'err', text: e.response?.data?.error || 'Failed' });  // trigger message
    }
    reload();
  };

  const clear = async (id) => {
    try {
      await api.patch(`/patrol/incidents/${id}/clear`);
      setMsg({ type: 'ok', text: 'Incident cleared, units freed' });
    } catch (e) {
      setMsg({ type: 'err', text: e.response?.data?.error || 'Could not clear incident' });
    }
    reload();
  };

  return (
    <div className="page">
      <h1>Patrol Dispatch</h1>
      {msg && <p className={msg.type === 'ok' ? 'msg-ok' : 'msg-error'}>{msg.text}</p>}

      <div className="section">
        <h2>Fleet</h2>
        <table>
          <thead><tr><th>Call sign</th><th>Type</th><th>Status</th><th>Odometer</th></tr></thead>
          <tbody>
            {units.map(u => (
              <tr key={u.unit_id}>
                <td>{u.call_sign}</td><td>{u.unit_type}</td>
                <td><Badge s={u.operational_status} tone={UNIT_TONE[u.operational_status] || 'bad'} /></td>
                <td>{u.odometer_km} km</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>Incidents</h2>
        <table>
          <thead><tr><th>ID</th><th>Type</th><th>Severity</th><th>KM</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {incidents.map(i => (
              <tr key={i.incident_id}>
                <td>{i.incident_id}</td><td>{i.incident_type}</td><td>{i.severity}</td>
                <td>{i.km_marker}</td>
                <td><Badge s={i.status} tone={INCIDENT_TONE[i.status] || 'bad'} /></td>
                <td>
                  {i.status !== 'Cleared' && (<>
                    <select onChange={e => setUnitId({ ...unitId, [i.incident_id]: e.target.value })}>
                      <option value="">Select unit</option>
                      {units.map(u => <option key={u.unit_id} value={u.unit_id}>{u.call_sign}</option>)}
                    </select>{' '}
                    <button onClick={() => dispatch(i.incident_id)} disabled={!unitId[i.incident_id]}>Dispatch</button>{' '}
                    <button className="secondary" onClick={() => clear(i.incident_id)}>Clear</button>
                  </>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
