// "What happened in the database": a timeline that slides in step by step.
// steps = [{ kind: 'sql' | 'trigger' | 'row' | 'ok' | 'block', title, detail }]
const ICON = { sql: 'SQL', trigger: '⚡', row: '🗄', ok: '✔', block: '✖' };

export default function DbTrace({ steps, title = 'What happened in the database' }) {
  if (!steps?.length) return null;
  return (
    <div className="trace">
      <h4>{title}</h4>
      <ol>
        {steps.map((s, i) => (
          <li key={i} className={'tr-' + s.kind} style={{ animationDelay: i * 0.18 + 's' }}>
            <span className="tr-ico">{ICON[s.kind] || '•'}</span>
            <div>
              <b>{s.title}</b>
              {s.detail && <div className={s.kind === 'sql' ? 'tr-code' : 'tr-detail'}>{s.detail}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
