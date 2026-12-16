// Shared display helpers used by several pages.

// 2024-05-01T10:30:00Z -> local date + time, or "-" when empty
export const fmt = (d) => (d ? new Date(d).toLocaleString() : '-');

// 1500 -> "Rs 1,500"
export const rs = (n) => 'Rs ' + Number(n || 0).toLocaleString();
