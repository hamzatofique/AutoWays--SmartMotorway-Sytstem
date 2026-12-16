// Colour-coded status pill. Pass `tone` ('ok' | 'warn' | 'bad') to override the default.
const OK = ['Active', 'Completed', 'Paid', 'Valid', 'Open'];
const BAD = ['Violation', 'Blocked', 'Suspended', 'Unpaid', 'Fault'];

const toneOf = (s) => (OK.includes(s) ? 'ok' : BAD.includes(s) ? 'bad' : 'warn');

export default function Badge({ s, tone }) {
  return <span className={'badge ' + (tone || toneOf(s))}>{s}</span>;
}
