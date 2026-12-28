import { useEffect, useState } from 'react';
import api from '../api';
import { useToast, rs, fmt, errText } from '../components/ui';
import DbTrace from '../components/DbTrace';

export default function GateScan({ onDone }) {
  const toast = useToast();
  const [tags, setTags] = useState([]);
  const [lanes, setLanes] = useState([]);
  const [openTrips, setOpenTrips] = useState([]);
  const [loadErr, setLoadErr] = useState('');

  // entry form
  const [rfid, setRfid] = useState('');
  const [entryLane, setEntryLane] = useState('');
  // exit form
  const [tripId, setTripId] = useState('');
  const [exitLane, setExitLane] = useState('');
  const [minutes, setMinutes] = useState(180);

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, text, details }
  const [trace, setTrace] = useState([]);

  const load = () => {
    Promise.all([
      api.get('/toll/scan/tags'), api.get('/toll/scan/lanes'), api.get('/toll/scan/open-trips'),
    ]).then(([a, b, c]) => { setTags(a.data); setLanes(b.data); setOpenTrips(c.data); setLoadErr(''); })
      .catch((e) => setLoadErr(errText(e)));
  };
  useEffect(() => { load(); }, []);

  const laneLabel = (l) => `${l.plaza_code} lane ${l.lane_number} (${l.lane_type}, ${l.barrier_status})`;

  const scanEntry = async () => {
    setResult(null); setTrace([]); setBusy(true);
    const tag = tags.find((t) => t.rfid_tag_uid === rfid);
    const lane = lanes.find((l) => String(l.lane_id) === String(entryLane));
    const first = { kind: 'sql', title: 'API calls the database function', detail: `SELECT * FROM fn_gate_entry('${rfid}', ${entryLane});` };
    const ins = { kind: 'row', title: 'Function inserts a trip row', detail: `INSERT INTO Toll_Transit_Trip (mtag_id, entry_lane_id)${tag ? `\nmtag ${tag.mtag_id}` : ''}${lane ? `, lane ${lane.plaza_code}-${lane.lane_number}` : ''}` };
    try {
      const r = await api.post('/toll/scan/entry', { rfid_tag: rfid, lane_id: Number(entryLane) });
      setResult({ ok: true, text: `Barrier open. ${r.data.message} (trip #${r.data.trip.trip_id})` });
      toast('Entry scan accepted');
      setTrace([first, ins,
        { kind: 'trigger', title: 'BEFORE INSERT trigger trg_trip_entry ran', detail: `Checked the M-Tag and lane${tag ? `. Wallet ${rs(tag.wallet_balance)} vs minimum ${rs(tag.min_balance)}` : ''}.` },
        { kind: 'ok', title: `Row saved: trip #${r.data.trip.trip_id}`, detail: `trip_status = ${r.data.trip.trip_status}. The barrier opens.` }]);
      load(); onDone?.();
    } catch (e) {
      setResult({ ok: false, text: 'Barrier closed: ' + errText(e) });
      setTrace([first, ins,
        { kind: 'trigger', title: 'BEFORE INSERT trigger trg_trip_entry raised an exception', detail: errText(e) },
        { kind: 'block', title: 'Transaction rolled back', detail: 'No trip row was created. The barrier stays closed.' }]);
    } finally { setBusy(false); }
  };

  const scanExit = async () => {
    setResult(null); setTrace([]); setBusy(true);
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
      const speed = Number(t.computed_avg_speed_kmh);
      const steps = [
        { kind: 'sql', title: 'API calls the database function', detail: `SELECT * FROM fn_gate_exit(${t.trip_id}, ${exitLane},\n  entry_time + ${minutes} * INTERVAL '1 minute');` },
        { kind: 'row', title: 'Function closes the trip', detail: 'UPDATE Toll_Transit_Trip SET exit_lane_id, exit_time WHERE exit_time IS NULL' },
        { kind: 'trigger', title: 'BEFORE UPDATE trigger trg_trip_exit ran', detail: `Average speed = distance / time = ${speed} km/h (limit 120).` },
        { kind: 'row', title: 'Toll deducted from the M-Tag wallet', detail: `${rs(t.toll_deducted)} charged. Wallet is now ${rs(r.data.wallet_balance)}.` },
      ];
      if (r.data.challans.length) {
        r.data.challans.forEach((c) => steps.push({ kind: 'block', title: `Challan inserted: ${c.violation_type}`, detail: `Fine ${rs(c.fine_amount)} saved in E_Challan_Ticket.${speed > 120 ? ' Demerit points added; the licence is suspended at 20.' : ''}` }));
      }
      steps.push({ kind: r.data.challans.length ? 'block' : 'ok', title: `Trip status = ${t.trip_status}`, detail: r.data.challans.length ? 'A rule was broken, so the trip is marked Violation.' : 'No rule was broken.' });
      setTrace(steps);
      setTripId('');
      load(); onDone?.();
    } catch (e) {
      setResult({ ok: false, text: errText(e) });
      setTrace([{ kind: 'sql', title: 'API calls the database function', detail: `SELECT * FROM fn_gate_exit(${tripId}, ${exitLane}, ...);` },
        { kind: 'block', title: 'Database raised an exception', detail: errText(e) }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="section">
      <h2>Gate scan simulator</h2>
      <p className="muted">The database function and triggers decide whether the barrier opens and what the fine is.</p>
      {loadErr && <div className="error" style={{ marginBottom: 12 }}>{loadErr}</div>}

      <div className="gate">
        <div className="panel">
          <h3><span className="step">1</span> Entry scan</h3>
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
          <button disabled={busy || !rfid || !entryLane} onClick={scanEntry}>Scan entry</button>
        </div>

        <div className="panel">
          <h3><span className="step">2</span> Exit scan</h3>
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
          <div className="field">
            <label>Travel time (minutes)</label>
            <input type="number" min="1" max="1440" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            <div className="btn-row">
              <button type="button" className="secondary small" onClick={() => setMinutes(240)}>Normal (240)</button>
              <button type="button" className="secondary small" onClick={() => setMinutes(120)}>Speeder (120)</button>
            </div>
          </div>
          <button disabled={busy || !tripId || !exitLane || !minutes} onClick={scanExit}>Scan exit</button>
        </div>
      </div>

      {result && (
        <div className={'result' + (result.ok ? '' : ' bad')}>
          <b>{result.text}</b>
          {result.details && <ul>{result.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}
      <DbTrace steps={trace} />
    </div>
  );
}
