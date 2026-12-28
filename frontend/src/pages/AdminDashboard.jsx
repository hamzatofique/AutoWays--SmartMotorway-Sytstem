import { useEffect, useState } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import api from '../api';
import AdminTabs from '../components/AdminTabs';
import { Kpi, KpiSkeleton, Empty, Badge, rs, errText } from '../components/ui';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement,
                 BarElement, ArcElement, Tooltip, Legend, Filler);
ChartJS.defaults.color = '#8a97ad';
ChartJS.defaults.borderColor = 'rgba(140,150,170,.2)';
ChartJS.defaults.font.family = "Inter, 'Segoe UI', system-ui, sans-serif";

const COLORS = ['#f5b544', '#1f8a8a', '#c0392b', '#3b6fd4', '#7c5cbf', '#2e9e5b', '#64748b'];
const plain = { responsive: true, maintainAspectRatio: true, plugins: { legend: { display: false } } };
const ring = { responsive: true, plugins: { legend: { position: 'bottom' } }, cutout: '62%' };

function Panel({ title, right, children }) {
  return (
    <div className="card">
      <div className="toolbar" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>{right}
      </div>
      {children}
    </div>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(14);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    Promise.all([
      api.get('/admin/summary'),
      api.get('/admin/revenue-daily', { params: { days } }),
      api.get('/admin/plaza-traffic'),
      api.get('/admin/violations'),
      api.get('/admin/incident-response'),
      api.get('/admin/fleet-status'),
      api.get('/admin/top-offenders'),
    ]).then(([summary, revenue, plazas, violations, incidents, fleet, offenders]) =>
      setData({
        summary: summary.data, revenue: revenue.data, plazas: plazas.data,
        violations: violations.data, incidents: incidents.data,
        fleet: fleet.data, offenders: offenders.data,
      })
    ).catch((e) => setError(errText(e)));
  }, [days]);

  const head = (
    <div className="page-head">
      <div><h1>Admin dashboard</h1><p>Live numbers from the motorway database</p></div>
    </div>
  );

  if (error) return <div className="page">{head}<AdminTabs /><div className="error">{error}</div></div>;
  if (!data) return <div className="page">{head}<AdminTabs /><KpiSkeleton /></div>;

  const { summary: s, revenue, plazas, violations, incidents, fleet, offenders } = data;
  const revTotal = revenue.reduce((a, r) => a + r.toll_collected, 0);

  return (
    <div className="page">
      {head}
      <AdminTabs />

      <div className="kpis">
        <Kpi label="Toll revenue (30 days)" value={rs(s.revenue_30d)} />
        <Kpi label="Trips today" value={s.trips_today} color="teal" />
        <Kpi label="Unpaid fines" value={rs(s.unpaid_fines)} color="red" />
        <Kpi label="Open incidents" value={s.open_incidents} color="red" />
        <Kpi label="Patrol units ready" value={`${s.units_ready} / ${s.units_total}`} color="green" />
      </div>

      <div className="grid-2">
        <Panel title="Daily toll revenue"
          right={
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>Last 7 days</option><option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
            </select>}>
          {revenue.length === 0 ? <Empty>No trips in this period.</Empty> : (<>
            <p className="muted">Total in range: <b>{rs(revTotal)}</b></p>
            <Line options={plain} data={{
              labels: revenue.map((r) => r.day),
              datasets: [{ label: 'Rs collected', data: revenue.map((r) => r.toll_collected),
                borderColor: COLORS[0], backgroundColor: COLORS[0] + '33', fill: true, tension: 0.3 }],
            }} />
          </>)}
        </Panel>

        <Panel title="Traffic by toll plaza (trips entered)">
          <Bar options={plain} data={{
            labels: plazas.map((p) => p.plaza_code),
            datasets: [{ label: 'Trips', data: plazas.map((p) => p.trips), backgroundColor: COLORS[1], borderRadius: 6 }],
          }} />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel title="Violations (e-challans)">
          {violations.length === 0 ? <Empty>No challans yet.</Empty> : (
            <Doughnut options={ring} data={{
              labels: violations.map((v) => v.violation_type),
              datasets: [{ data: violations.map((v) => v.challans), backgroundColor: COLORS, borderWidth: 0 }],
            }} />)}
        </Panel>
        <Panel title="Patrol fleet status">
          <Doughnut options={ring} data={{
            labels: fleet.map((f) => f.operational_status),
            datasets: [{ data: fleet.map((f) => f.units), backgroundColor: COLORS, borderWidth: 0 }],
          }} />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel title="Average response time by incident type (min)">
          <Bar options={plain} data={{
            labels: incidents.map((i) => i.incident_type),
            datasets: [{ label: 'Minutes', data: incidents.map((i) => i.avg_response_mins ?? 0),
              backgroundColor: COLORS[3], borderRadius: 6 }],
          }} />
        </Panel>

        <Panel title="Top offenders (by demerit points)">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Motorist</th><th>Demerit</th><th>Licence</th><th>Challans</th><th>Fines</th></tr></thead>
              <tbody>
                {offenders.length === 0 && <tr><td colSpan="5" className="muted">Nobody yet.</td></tr>}
                {offenders.map((o) => (
                  <tr key={o.motorist_id}>
                    <td>{o.motorist}</td><td>{o.demerit_points}</td>
                    <td><Badge s={o.license_status} /></td><td>{o.challans}</td><td>{rs(o.total_fines)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
