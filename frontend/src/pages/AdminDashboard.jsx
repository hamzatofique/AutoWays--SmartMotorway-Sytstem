import { useEffect, useState } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import api from '../api';
import { rs } from '../utils/format';

// tell Chart.js which parts we use (keeps the bundle small)
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement,
                 BarElement, ArcElement, Tooltip, Legend, Filler);

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2', '#64748b'];

function Kpi({ label, value }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="section">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(14);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/admin/summary'),
      api.get('/admin/revenue-daily', { params: { days } }),
      api.get('/admin/plaza-traffic'),
      api.get('/admin/violations'),
      api.get('/admin/incident-response'),
      api.get('/admin/fleet-status'),
      api.get('/admin/top-offenders'),
    ]).then(([summary, revenue, plazas, violations, incidents, fleet, offenders]) => {
      setError('');
      setData({
        summary: summary.data, revenue: revenue.data, plazas: plazas.data,
        violations: violations.data, incidents: incidents.data,
        fleet: fleet.data, offenders: offenders.data,
      });
    }).catch((e) => setError(e.response?.data?.error || 'Could not load dashboard'));
  }, [days]);

  if (error) return <div className="page"><p className="error">{error}</p></div>;
  if (!data) return <div className="page"><p className="muted">Loading dashboard...</p></div>;

  const { summary: s, revenue, plazas, violations, incidents, fleet, offenders } = data;

  return (
    <div className="page">
      <h1>Admin Dashboard</h1>

      <div className="row kpis">
        <Kpi label="Toll revenue (30 days)" value={rs(s.revenue_30d)} />
        <Kpi label="Trips today" value={s.trips_today} />
        <Kpi label="Unpaid fines" value={rs(s.unpaid_fines)} />
        <Kpi label="Open incidents" value={s.open_incidents} />
        <Kpi label="Patrol units ready" value={`${s.units_ready} / ${s.units_total}`} />
      </div>

      <div className="row">
        <Panel title="Daily toll revenue">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <Line
            data={{
              labels: revenue.map((r) => r.day),
              datasets: [{ label: 'Rs collected', data: revenue.map((r) => r.toll_collected),
                           borderColor: COLORS[0], backgroundColor: COLORS[0] + '33', fill: true, tension: 0.3 }],
            }}
            options={{ responsive: true, plugins: { legend: { display: false } } }}
          />
        </Panel>

        <Panel title="Traffic by toll plaza (trips entered)">
          <Bar
            data={{
              labels: plazas.map((p) => p.plaza_code),
              datasets: [{ label: 'Trips', data: plazas.map((p) => p.trips), backgroundColor: COLORS[1] }],
            }}
            options={{ responsive: true, plugins: { legend: { display: false } } }}
          />
        </Panel>
      </div>

      <div className="row">
        <Panel title="Violations (number of e-challans)">
          <Doughnut
            data={{
              labels: violations.map((v) => v.violation_type),
              datasets: [{ data: violations.map((v) => v.challans), backgroundColor: COLORS }],
            }}
            options={{ responsive: true, plugins: { legend: { position: 'bottom' } } }}
          />
        </Panel>

        <Panel title="Average response time by incident type (minutes)">
          <Bar
            data={{
              labels: incidents.map((i) => i.incident_type),
              datasets: [{ label: 'Minutes', data: incidents.map((i) => i.avg_response_mins ?? 0),
                           backgroundColor: COLORS[2] }],
            }}
            options={{ responsive: true, plugins: { legend: { display: false } } }}
          />
        </Panel>

        <Panel title="Patrol fleet status">
          <Doughnut
            data={{
              labels: fleet.map((f) => f.operational_status),
              datasets: [{ data: fleet.map((f) => f.units), backgroundColor: COLORS }],
            }}
            options={{ responsive: true, plugins: { legend: { position: 'bottom' } } }}
          />
        </Panel>
      </div>

      <Panel title="Top offenders (by demerit points)">
        <table>
          <thead><tr><th>Motorist</th><th>Demerit</th><th>Licence</th><th>Challans</th><th>Fines</th></tr></thead>
          <tbody>
            {offenders.map((o) => (
              <tr key={o.motorist_id}>
                <td>{o.motorist}</td><td>{o.demerit_points}</td><td>{o.license_status}</td>
                <td>{o.challans}</td><td>{rs(o.total_fines)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}