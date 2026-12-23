'use strict';

// =========================================================================
// UUIDv7
// =========================================================================
function uuidv7() {
  const ts = Date.now();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[0] = (ts / 2**40) & 0xff;
  b[1] = (ts / 2**32) & 0xff;
  b[2] = (ts / 2**24) & 0xff;
  b[3] = (ts / 2**16) & 0xff;
  b[4] = (ts / 2**8)  & 0xff;
  b[5] =  ts          & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

// =========================================================================
// Money & formatting
// =========================================================================
const money = n => Math.round((n + Number.EPSILON) * 100) / 100;
const fmt   = n => '$' + (n ?? 0).toFixed(2);
function fmtSym(sym, n) { return sym + (n ?? 0).toFixed(2); }
function fmtPct(r) {
  const n = (r || 0) ;
  return (Number.isInteger(n) ? n : n.toFixed(2)) + '%';
}

// =========================================================================
// Phone normalization
// =========================================================================
function normalizePhoneUS(input) {
  if (!input || !input.trim()) return { display: '', e164: '', country: '', valid: true };
  const raw = input.trim();
  if (raw.startsWith('+')) {
    const digits = raw.slice(1).replace(/\D/g, '');
    if (digits.length >= 8 && digits.length <= 15)
      return { display: raw, e164: '+' + digits, country: 'intl', valid: true };
    return { display: raw, e164: '', country: 'intl', valid: false };
  }
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length === 10) {
    return {
      display: `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`,
      e164: '+1' + digits, country: 'US', valid: true
    };
  }
  return { display: raw, e164: '', country: 'US', valid: false };
}

// =========================================================================
// Date helpers
// =========================================================================
function ymdLocal(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function startOfWeekMonday(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
      && a.getMonth() === b.getMonth()
      && a.getDate() === b.getDate();
}
function bookingOverlapsDay(booking, dayDate) {
  const dayStart = new Date(dayDate); dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayDate); dayEnd.setHours(23, 59, 59, 999);
  return new Date(booking.starts_at) < dayEnd && new Date(booking.ends_at) > dayStart;
}
function fmtDayShort(d) {
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
}
function fmtTimeShort(d) {
  if (typeof d === 'string') d = new Date(d);
  const h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'p' : 'a';
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, '0')}${ampm}`;
}
function toLocalInput(isoOrDate) {
  if (!isoOrDate) return '';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function weekRangeLabel(startMonday) {
  const end = addDays(startMonday, 6);
  const sameMonth = startMonday.getMonth() === end.getMonth() && startMonday.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${startMonday.toLocaleDateString('en-US', { month: 'short' })} ${startMonday.getDate()}–${end.getDate()}, ${startMonday.getFullYear()}`;
  }
  if (startMonday.getFullYear() === end.getFullYear()) {
    return `${startMonday.toLocaleDateString('en-US', { month: 'short' })} ${startMonday.getDate()} – ${end.toLocaleDateString('en-US', { month: 'short' })} ${end.getDate()}, ${startMonday.getFullYear()}`;
  }
  return `${startMonday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}
function bookingProjectLabel(b, projectById) {
  if (b.project_id && projectById && projectById[b.project_id]) {
    const p = projectById[b.project_id];
    return `${p.job_number} — ${p.name}`;
  }
  if (b.project_name) return b.project_name;
  return '—';
}