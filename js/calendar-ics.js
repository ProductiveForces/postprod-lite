'use strict';

// =========================================================================
// ICS generator — pure, no DOM, no Supabase
// =========================================================================

const STATUS_MAP = {
  first_hold:  'TENTATIVE',
  second_hold: 'TENTATIVE',
  pencil:      'TENTATIVE',
  confirmed:   'CONFIRMED',
  in_progress: 'CONFIRMED',
  done:        'CONFIRMED',
  canceled:    'CANCELLED'
};

function icsEscape(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g,  '\\;')
    .replace(/,/g,  '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsUtc(iso) {
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth()+1)}${p(d.getUTCDate())}`
       + `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

// RFC 5545 folding: 75-octet max per line; continuation lines start with a space.
// Octet-aware so multi-byte characters don't split mid-character.
function foldLines(lines) {
  const out = [];
  const enc = new TextEncoder();
  for (const line of lines) {
    if (enc.encode(line).length <= 75) { out.push(line); continue; }
    let current = '';
    let bytes = 0;
    for (const ch of line) {
      const cb = enc.encode(ch).length;
      if (bytes + cb > 75) {
        out.push(current);
        current = ' ' + ch;
        bytes = 1 + cb;
      } else {
        current += ch;
        bytes += cb;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function buildICS(feed, ctx) {
  const { bookings, clientById, resById, projectById, contactByClient } = ctx;
  const filtered = feed.resource_id
    ? bookings.filter(b => b.resource_id === feed.resource_id)
    : bookings;

  const now = new Date().toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+/, '');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PostProd Lite//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(feed.label || 'PostProd Schedule')}`,
    'X-PUBLISHED-TTL:PT1H'
  ];

  for (const b of filtered) {
    const client  = clientById[b.client_id];
    const contact = contactByClient[b.client_id];
    const project = b.project_id ? projectById[b.project_id] : null;
    const artist  = resById[b.resource_id];

    const projectLabel = project
      ? (project.job_number ? `${project.job_number} — ${project.name}` : project.name)
      : (b.project_name || '—');
    const artistName  = artist?.name || '—';
    const clientName  = client?.name;
    const contactName = contact?.name || client?.contact_name;

    const summary = `${projectLabel} — ${artistName}`;

    const desc = [];
    if (clientName)  desc.push(`Client: ${clientName}`);
    if (contactName) desc.push(`Contact: ${contactName}`);
    desc.push(`Artist: ${artistName}`);
    desc.push(`Status: ${bookingStatusLabel(b.status)}`);
    if (b.deliverables) desc.push(`Deliverables: ${b.deliverables}`);
    if (b.notes)        desc.push(`Notes: ${b.notes}`);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@postprod-lite`,
      `DTSTAMP:${now}`,
      `DTSTART:${toIcsUtc(b.starts_at)}`,
      `DTEND:${toIcsUtc(b.ends_at)}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(desc.join('\n'))}`,
      `STATUS:${STATUS_MAP[b.status] || 'CONFIRMED'}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return foldLines(lines).join('\r\n');
}