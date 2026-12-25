'use strict';

// =========================================================================
// Booking constants & helpers
// =========================================================================
const BOOKING_STATUSES = [
  { value: 'pencil',      label: 'Pencil' },
  { value: 'first_hold',  label: '1st Hold' },
  { value: 'second_hold', label: '2nd Hold' },
  { value: 'confirmed',   label: 'Confirmed' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done',        label: 'Complete' },
  { value: 'canceled',    label: 'Canceled' }
];
const DURATION_TYPES = [
  { value: 'quarter', label: 'Quarter day (2h)' },
  { value: 'half',    label: 'Half day (4h)' },
  { value: 'full',    label: 'Full day (8h)' },
  { value: 'ten',     label: '10-hour day' },
  { value: 'twelve',  label: '12-hour day' }
];

function durationHours(type) {
  const map = { quarter: 2, half: 4, full: 8, ten: 10, twelve: 12 };
  return map[type] || 0;
}

function bookingDurationType(b) {
  return b?.duration_type || null;
}

function bookingDurationQuantity(b) {
  return b?.duration_quantity ?? 1;
}

function durationDisplay(b) {
  const type = b?.duration_type || null;
  const qty  = b?.duration_quantity ?? 1;
  const labels = {
    quarter: 'Quarter day (2h)',
    half:    'Half day (4h)',
    full:    'Full day (8h)',
    ten:     '10-hour day',
    twelve:  '12-hour day'
  };
  const label = labels[type] || '—';
  return qty > 1 ? `${label} × ${qty}` : label;
}

const BOOKING_BLOCKING = ['first_hold', 'confirmed', 'in_progress'];

function bookingStatusLabel(val) {
  const found = BOOKING_STATUSES.find(s => s.value === val);
  return found ? found.label : (val || '—');
}
function rangesOverlap(aS, aE, bS, bE) {
  return Date.parse(aS) < Date.parse(bE) && Date.parse(bS) < Date.parse(aE);
}

// Conflict types — resources that cannot be double-booked. Licenses are shareable.
const CONFLICT_TYPES = ['artist', 'room', 'equipment'];

async function createBooking(b) {
  const excludeId = b.id || null;
  if (BOOKING_BLOCKING.includes(b.status)) {
    const [existing, resources] = await Promise.all([
      getAll('bookings'), getAll('resources')
    ]);
    const resById = Object.fromEntries(resources.map(r => [r.id, r]));

    const newIds = new Set(
      [b.resource_id, ...(b.additional_resource_ids || [])].filter(Boolean)
    );
    const newConflictIds = [...newIds].filter(id => {
      const r = resById[id];
      return r && CONFLICT_TYPES.includes(r.type);
    });

    for (const e of existing) {
      if (e.id === excludeId) continue;
      if (!BOOKING_BLOCKING.includes(e.status)) continue;
      if (!rangesOverlap(e.starts_at, e.ends_at, b.starts_at, b.ends_at)) continue;

      const existingIds = new Set(
        [e.resource_id, ...(e.additional_resource_ids || [])].filter(Boolean)
      );

      for (const id of newConflictIds) {
        if (existingIds.has(id)) {
          const r = resById[id];
          throw new Error(
            `${r?.name || 'That resource'} is already ${bookingStatusLabel(e.status)} for this time.`
          );
        }
      }
    }
  }
  const row = { id: uuidv7(), created_at: new Date().toISOString(), ...b };
  await put('bookings', row);
  return row;
}