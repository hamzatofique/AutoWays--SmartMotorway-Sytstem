import { useCallback, useEffect, useState } from 'react';
import api from '../api';
import AdminTabs from '../components/AdminTabs';
import { Badge, Kpi, Spinner, Empty, useToast, rs, fmt, errText } from '../components/ui';

const EMPTY = { q: '', status: '', type: '', from: '', to: '' };

export default function AdminChallans() {
  const toast = useToast();
  const [f, setF] = useState(EMPTY);            // what the boxes show
  const [applied, setApplied] = useState(EMPTY); // what was last searched
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback((filters) => {
    setLoading(true);
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    api.get('/admin/challans', { params })
      .then((r) => setData(r.data))
      .catch((e) => toast(errText(e), 'err'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => { load(applied); }, [applied, load]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const search = (e) => { e.preventDefault(); setApplied(f); };
  const reset = () => { setF(EMPTY); setApplied(EMPTY); };

  // the CSV needs the login token, so we download it through axios, not a plain link
  const exportCsv = async () => {
    try {
      const params = Object.fromEntries(Object.entries(applied).filter(([, v]) => v));
      const r = await api.get('/admin/challans/export', { params, responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = 'challans.csv'; a.click();
      URL.revokeObjectURL(url);
      toast('CSV downloaded');
    } catch (e) { toast('Export failed', 'err'); }
  };

  const setStatus = async (id, payment_status) => {
    try {
      await api.patch(`/admin/challans/${id}/status`, { payment_status });
      toast(`Challan #${id} marked ${payment_status}`);
      load(applied);
    } catch (e) { toast(errText(e), 'err'); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Challan register</h1><p>Search, filter and export every e-challan</p></div>
        <button className="secondary" onClick={exportCsv}>⬇ Export CSV</button>
      </div>
      <AdminTabs />

      <form className="card" onSubmit={search}>
        <div className="form-grid">
          <div className="field"><label>Plate or motorist</label>
            <input value={f.q} onChange={set('q')} placeholder="e.g. LEA or Ali" /></div>
          <div className="field"><label>Status</label>
            <select value={f.status} onChange={set('status')}>
              <option value="">All</option>
              {['Unpaid', 'Paid', 'Disputed', 'Waived'].map((s) => <option key={s}>{s}</option>)}
            </select></div>
          <div className="field"><label>Violation</label>
            <select value={f.type} onChange={set('type')}>
              <option value="">All</option>
              {(data?.types || []).map((t) => <option key={t}>{t}</option>)}
            </select></div>
          <div className="field"><label>From</label><input type="date" value={f.from} onChange={set('from')} /></div>
          <div className="field"><label>To</label><input type="date" value={f.to} onChange={set('to')} /></div>
        </div>
        <div className="btn-row" style={{ marginTop: 14 }}>
          <button type="submit">Search</button>
          <button type="button" className="secondary" onClick={reset}>Reset</button>
        </div>
      </form>

      {data && (
        <div className="kpis">
          <Kpi label="Challans found" value={data.totals.count} />
          <Kpi label="Total fines" value={rs(data.totals.total)} color="teal" />
          <Kpi label="Still unpaid" value={rs(data.totals.unpaid)} color="red" />
        </div>
      )}

      <div className="card">
        {loading && !data ? <Spinner /> : (
          <div className="table-wrap" style={{ opacity: loading ? 0.5 : 1 }}>
            <table>
              <thead><tr><th>#</th><th>Plate</th><th>Motorist</th><th>Violation</th><th>Speed</th>
                <th>Fine</th><th>Issued</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {data?.rows.map((c) => (
                  <tr key={c.challan_id}>
                    <td>{c.challan_id}</td><td><b>{c.plate_no}</b></td><td>{c.motorist}</td>
                    <td>{c.violation_type}</td><td>{c.speed ? c.speed + ' km/h' : '-'}</td>
                    <td className="nowrap">{rs(c.fine)}</td><td className="nowrap">{fmt(c.issued_at)}</td>
                    <td><Badge s={c.payment_status} /></td>
                    <td>
                      <select value="" onChange={(e) => e.target.value && setStatus(c.challan_id, e.target.value)}>
                        <option value="">Change...</option>
                        {['Unpaid', 'Paid', 'Disputed', 'Waived'].filter((s) => s !== c.payment_status)
                          .map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data?.rows.length === 0 && <Empty>No challans match these filters.</Empty>}
          </div>
        )}
      </div>
    </div>
  );
}
