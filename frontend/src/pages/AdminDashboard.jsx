import { useEffect, useState } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import api from '../api';

// tell Chart.js which parts we use (keeps the bundle small)
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement,
                 BarElement, ArcElement, Tooltip, Legend, Filler);

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2', '#64748b'];
const money = (n) => 'Rs ' + Number(n || 0).toLocaleString();

function Kpi({ label, value }) {
  return (
    <div style={{ flex: '1 1 160px', border: '1px solid #8884', borderRadius: 10, padding: 14 }}>
      <div style={{ fontSize: 13, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div style={{ flex: '1 1 420px', border: '1px solid #8884', borderRadius: 10, padding: 14 }}>
      <h3 style={{ marginTop: 0, fontSize: 16 }}>{title}</h3>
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
    ).catch((e) => setError(e.response?.data?.error || 'Could not load dashboard'));
  }, [days]);

  if (error) return <p style={{ padding: 24, color: 'crimson' }}>{error}</p>;
  if (!data) return <p style={{ padding: 24 }}>Loading dashboard...</p>;

  const { summary: s, revenue, plazas, violations, incidents, fleet, offenders } = data;

  return (
    <div style={{ padding: 16, display: 'grid', gap: 16 }}>
      <h2 style={{ margin: 0 }}>Admin Dashboard</h2>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Kpi label="Toll revenue (30 days)" value={money(s.revenue_30d)} />
        <Kpi label="Trips today" value={s.trips_today} />
        <Kpi label="Unpaid fines" value={money(s.unpaid_fines)} />
        <Kpi label="Open incidents" value={s.open_incidents} />
        <Kpi label="Patrol units ready" value={`${s.units_ready} / ${s.units_total}`} />
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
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

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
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
        <table style={{ width: '100%', textAlign: 'left' }}>
          <thead><tr><th>Motorist</th><th>Demerit</th><th>Licence</th><th>Challans</th><th>Fines</th></tr></thead>
          <tbody>
            {offenders.map((o) => (
              <tr key={o.motorist_id}>
                <td>{o.motorist}</td><td>{o.demerit_points}</td><td>{o.license_status}</td>
                <td>{o.challans}</td><td>{money(o.total_fines)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}