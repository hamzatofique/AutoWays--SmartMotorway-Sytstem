import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import RoadScene from '../components/RoadScene';
import Reveal, { CountUp } from '../components/Reveal';

const HOME = { admin: '/admin', supervisor: '/toll', dispatcher: '/patrol', motorist: '/motorist' };

const FEATURES = [
  ['🏷️', 'Automatic M-Tag tolling', 'RFID scanners open the barrier only when the wallet holds the minimum balance. The fare is deducted at exit.'],
  ['📸', 'Speed enforcement', 'Entry-to-exit time gives the average speed. Over 120 km/h and an e-challan is issued by the database itself.'],
  ['⚖️', 'Weighbridge control', 'Overloaded trucks are fined automatically by a trigger, per extra kilogram.'],
  ['🚓', 'Patrol dispatch', 'Dispatch the nearest ready unit to an incident. Units overdue for maintenance are blocked.'],
  ['📊', 'Live admin analytics', 'Revenue, traffic, violations, fleet status and response times, straight from SQL views.'],
  ['🔐', 'Role-based security', 'JWT login with four roles. Each person sees only what their job needs.'],
];
const STEPS = [
  ['Scan', 'The M-Tag is read at the entry lane.'],
  ['Check', 'A trigger checks the wallet balance.'],
  ['Drive', 'The trip is open until the exit scan.'],
  ['Charge', 'Toll is deducted, speed is calculated.'],
  ['Enforce', 'Speeding creates an e-challan and demerit points.'],
];
const PORTALS = [
  ['Motorist', 'Wallet, trips, top-ups and fines.', 'motorist'],
  ['Toll supervisor', 'Plaza traffic and the gate scan simulator.', 'supervisor'],
  ['Patrol dispatcher', 'Incidents, units and dispatch.', 'dispatcher'],
  ['Administrator', 'Analytics, challans and new motorists.', 'admin'],
];
const FALLBACK = [['Corridor length (km)', 357], ['Speed limit (km/h)', 120], ['Database tables', 30], ['User roles', 4]];

const pretty = (k) => k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState(FALLBACK);
  const [live, setLive] = useState(false);

  // live numbers from /api/stats if it returns numbers, otherwise project facts
  useEffect(() => {
    api.get('/stats').then(({ data }) => {
      const nums = Object.entries(data || {})
        .map(([k, v]) => [pretty(k), Number(v)])
        .filter(([, v]) => Number.isFinite(v)).slice(0, 4);
      if (nums.length >= 2) { setStats(nums); setLive(true); }
    }).catch(() => {});
  }, []);

  const mine = user && HOME[user.role];

  return (
    <div>
      <section className="hero">
        <div className="hero-inner">
          <span className="eyebrow">M-2 Lahore – Islamabad</span>
          <h1><span>Smart</span> <span className="hl">motorway</span> <span>operations,</span> <span>automated.</span></h1>
          <p className="lead">
            RFID M-Tag tolling, average-speed enforcement, weighbridges and patrol dispatch
            in one system, with the rules enforced inside the database.
          </p>
          <div className="cta">
            {mine
              ? <Link className="btn-amber" to={mine}>Open my dashboard →</Link>
              : <Link className="btn-amber" to="/login">Sign in →</Link>}
            <a className="btn-ghost" href="#how">How it works</a>
          </div>
        </div>
        <RoadScene />
      </section>

      <div className="statbar">
        <div className="statwrap">
          {stats.map(([label, n], i) => (
            <Reveal key={label} from="up" delay={i * 0.1} className="stat">
              <CountUp to={n} /><span>{label}</span>
            </Reveal>
          ))}
        </div>
      </div>
      {live && <p className="muted" style={{ textAlign: 'center', margin: '8px 0 0', fontSize: '.8rem' }}>Live from the database</p>}

      <section className="band">
        <Reveal from="left"><h2>Everything a motorway needs</h2></Reveal>
        <Reveal from="left" delay={0.1}><p className="sub">Built on PostgreSQL with triggers, views and indexes doing the heavy work.</p></Reveal>
        <div className="fgrid">
          {FEATURES.map(([ico, t, d], i) => (
            <Reveal key={t} from={i % 2 ? 'right' : 'left'} delay={(i % 3) * 0.1} className="fcard">
              <div className="ico">{ico}</div><h3>{t}</h3><p>{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="band" id="how">
        <Reveal from="up"><h2>One trip, start to finish</h2></Reveal>
        <Reveal from="up" delay={0.1}><p className="sub">What the database does between the entry gate and the exit gate.</p></Reveal>
        <Reveal from="up" className="flow">
          {STEPS.map(([t, d], i) => (
            <div className="fstep" key={t}><div className="n">{i + 1}</div><h3>{t}</h3><p>{d}</p></div>
          ))}
        </Reveal>
      </section>

      <section className="band">
        <Reveal from="right"><h2>Pick your portal</h2></Reveal>
        <Reveal from="right" delay={0.1}><p className="sub">Four roles, four dashboards. You will be asked to sign in first.</p></Reveal>
        <div className="portals">
          {PORTALS.map(([t, d, role], i) => (
            <Reveal key={t} from={i % 2 ? 'right' : 'left'} delay={i * 0.08}>
              <Link className="pcard" to={user ? HOME[role] : '/login'}>
                <h3>{t}</h3><p>{d}</p><span className="go">Open →</span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <footer className="site-foot">AutoWays · Database Systems project · PUCIT Lahore</footer>
    </div>
  );
}
