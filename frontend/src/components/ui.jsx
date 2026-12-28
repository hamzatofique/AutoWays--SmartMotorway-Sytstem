import { createContext, useCallback, useContext, useState } from 'react';

/* ---------- small helpers every page can share ---------- */
export const rs = (n) => 'Rs ' + Number(n || 0).toLocaleString();
export const fmt = (d) => (d ? new Date(d).toLocaleString() : '-');
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : '-');
export const errText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

const GOOD = ['Active', 'Completed', 'Paid', 'Valid', 'Cleared', 'Available', 'Success'];
const BAD = ['Violation', 'Blocked', 'Suspended', 'Unpaid', 'Revoked', 'Expired', 'Closed'];
export const tone = (s) => (GOOD.includes(s) ? 'ok' : BAD.includes(s) ? 'bad' : 'warn');
export const Badge = ({ s }) => <span className={'badge ' + tone(s)}>{s}</span>;

export function Kpi({ label, value, sub, color = '' }) {
  return (
    <div className={'kpi ' + color}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />;
export const Empty = ({ children }) => <div className="empty">{children}</div>;
export const KpiSkeleton = () => (
  <div className="kpis">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" />)}</div>
);

/* ---------- toast messages: const toast = useToast(); toast('Saved'); toast('Oops', 'err') ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, type = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => <div key={t.id} className={'toast ' + t.type}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
