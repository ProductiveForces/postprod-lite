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
  { value: 'done',        label: 'Complete' }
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

const BOOKING_BLOCKING = ['first_hold', 'confirmed', 'in_progress'];

function bookingStatusLabel(val) {
  const found = BOOKING_STATUSES.find(s => s.value === val);
  return found ? found.label : (val || '—');
}
function rangesOverlap(aS, aE, bS, bE) {
  return Date.parse(aS) < Date.parse(bE) && Date.parse(bS) < Date.parse(aE);
}
async function createBooking(b) {
  const excludeId = b.id || null;
  if (BOOKING_BLOCKING.includes(b.status)) {
    const existing = await getAll('bookings');
    const conflict = existing.find(e =>
      e.id !== excludeId &&
      e.resource_id === b.resource_id &&
      BOOKING_BLOCKING.includes(e.status) &&
      rangesOverlap(e.starts_at, e.ends_at, b.starts_at, b.ends_at)
    );
    if (conflict) {
      throw new Error(`That artist is already ${bookingStatusLabel(conflict.status)} for this time.`);
    }
  }
  const row = { id: uuidv7(), created_at: new Date().toISOString(), ...b };
  await put('bookings', row);
  return row;
}