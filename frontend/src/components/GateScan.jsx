import { useEffect, useState } from 'react';
import api from '../api';
import { fmt, rs } from '../utils/format';

export default function GateScan({ onDone }) {
  const [tags, setTags] = useState([]);
  const [lanes, setLanes] = useState([]);
  const [openTrips, setOpenTrips] = useState([]);

  // entry form
  const [rfid, setRfid] = useState('');
  const [entryLane, setEntryLane] = useState('');
  // exit form
  const [tripId, setTripId] = useState('');
  const [exitLane, setExitLane] = useState('');
  const [minutes, setMinutes] = useState(180);

  const [result, setResult] = useState(null); // { ok, text, details }

  const load = () => {
    const fail = (e) => setResult({ ok: false, text: e.response?.data?.error || e.message });
    api.get('/toll/scan/tags').then((r) => setTags(r.data)).catch(fail);
    api.get('/toll/scan/lanes').then((r) => setLanes(r.data)).catch(fail);
    api.get('/toll/scan/open-trips').then((r) => setOpenTrips(r.data)).catch(fail);
  };
  useEffect(() => { load(); }, []);

  const laneLabel = (l) => `${l.plaza_code} lane ${l.lane_number} (${l.lane_type}, ${l.barrier_status})`;

  const scanEntry = async () => {
    setResult(null);
    try {
      const r = await api.post('/toll/scan/entry', { rfid_tag: rfid, lane_id: Number(entryLane) });
      setResult({ ok: true, text: `${r.data.message} (trip #${r.data.trip.trip_id})` });
      load(); onDone?.();
    } catch (e) {
      setResult({ ok: false, text: e.response?.data?.error || e.message });
    }
  };

  const scanExit = async () => {
    setResult(null);
    try {
      const r = await api.post('/toll/scan/exit', {
        trip_id: Number(tripId), lane_id: Number(exitLane), travel_minutes: Number(minutes),
      });
      const t = r.data.trip;
      setResult({
        ok: t.trip_status !== 'Violation',
        text: `Trip #${t.trip_id}: ${t.trip_status}`,
        details: [
          `Average speed: ${t.computed_avg_speed_kmh} km/h`,
          `Toll deducted: ${rs(t.toll_deducted)} (wallet now ${rs(r.data.wallet_balance)})`,
          ...r.data.challans.map((c) => `E-challan issued: ${c.violation_type}, fine ${rs(c.fine_amount)}`),
        ],
      });
      setTripId('');
      load(); onDone?.();
    } catch (e) {
      setResult({ ok: false, text: e.response?.data?.error || e.message });
    }
  };

  return (
    <div className="section">
      <h2>Gate scan simulator</h2>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <h3>Entry scan</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            <select value={rfid} onChange={(e) => setRfid(e.target.value)}>
              <option value="">Select M-Tag</option>
              {tags.map((t) => (
                <option key={t.mtag_id} value={t.rfid_tag_uid}>
                  {t.rfid_tag_uid} - {t.plate_no} - {rs(t.wallet_balance)} - {t.status}
                </option>
              ))}
            </select>
            <select value={entryLane} onChange={(e) => setEntryLane(e.target.value)}>
              <option value="">Select entry lane</option>
              {lanes.map((l) => <option key={l.lane_id} value={l.lane_id}>{laneLabel(l)}</option>)}
            </select>
            <button disabled={!rfid || !entryLane} onClick={scanEntry}>Scan entry</button>
          </div>
        </div>

        <div>
          <h3>Exit scan</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            <select value={tripId} onChange={(e) => setTripId(e.target.value)}>
              <option value="">Select vehicle on motorway</option>
              {openTrips.map((t) => (
                <option key={t.trip_id} value={t.trip_id}>
                  #{t.trip_id} - {t.plate_no} - entered {t.entry_plaza} at {fmt(t.entry_time)}
                </option>
              ))}
            </select>
            <select value={exitLane} onChange={(e) => setExitLane(e.target.value)}>
              <option value="">Select exit lane</option>
              {lanes.map((l) => <option key={l.lane_id} value={l.lane_id}>{laneLabel(l)}</option>)}
            </select>
            <label>
              Travel time (minutes):{' '}
              <input type="number" min="1" max="1440" style={{ width: 90 }}
                     value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <button disabled={!tripId || !exitLane || !minutes} onClick={scanExit}>Scan exit</button>
          </div>
        </div>
      </div>

      {result && (
        <div style={{ marginTop: 12, padding: 10, borderRadius: 8,
                      border: `1px solid ${result.ok ? 'green' : 'crimson'}`,
                      color: result.ok ? 'green' : 'crimson' }}>
          <b>{result.text}</b>
          {result.details && <ul style={{ margin: '6px 0 0' }}>{result.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}