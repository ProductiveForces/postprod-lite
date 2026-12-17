'use strict';

// =========================================================================
// Seed data — loaded from seeds.json on first run (empty DB only)
// =========================================================================
async function seed() {
  const existingRoles = await getAll('resource_roles');
  if (existingRoles.length) {
    const { data: existingSettings } = await sb.from('settings').select('id').limit(1).maybeSingle();
    if (!existingSettings) {
      await put('settings', {
        name: 'Your Studio', address: '',
        email: '', phone: '', tax_id: '', logo: null,
        currency: '$', footer_note: 'Thank you for your business.'
      });
    }
    return;
  }

  let seeds;
  try {
    const resp = await fetch('./seeds.json', { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    seeds = await resp.json();
  } catch (e) {
    console.error('Failed to load seeds.json', e);
    alert('Could not load seeds.json. Confirm the file is in the same folder as index.html.');
    return;
  }

  const taxByName = {};
  for (const t of (seeds.tax_rates || [])) {
    const row = await put('tax_rates', {
      id: uuidv7(), name: t.name, rate: t.rate, is_active: true
    });
    taxByName[t.name] = row.id;
  }

  const defaultCard = (seeds.rate_cards || []).find(c => c.is_default)
                   || (seeds.rate_cards || [])[0];
  let cardId = null;
  if (defaultCard) {
    const card = await put('rate_cards', {
      id: uuidv7(), name: defaultCard.name, client_id: null,
      currency: defaultCard.currency || 'USD',
      is_default: true, is_active: true
    });
    cardId = card.id;
  }

  for (const [i, r] of (seeds.resource_roles || []).entries()) {
    await put('resource_roles', {
      id: uuidv7(), name: r.name, department: r.department || null,
      is_active: true, sort_order: r.sort_order ?? i
    });
  }

  for (const [i, it] of (seeds.rate_items || []).entries()) {
    await put('rate_items', {
      id: uuidv7(), rate_card_id: cardId,
      item_code: it.item_code, description: it.description,
      unit: it.unit, unit_rate: it.unit_rate, cost_rate: it.cost_rate || 0,
      tax_rate_id: it.tax ? (taxByName[it.tax] || null) : null,
      is_active: true, sort_order: i
    });
  }

  const s = seeds.settings || {};
  await put('settings', {
    name: s.name || 'Your Studio',
    address: s.address || '',
    email: s.email || '',
    phone: s.phone || '',
    tax_id: s.tax_id || '',
    logo: null,
    currency: s.currency || '$',
    footer_note: s.footer_note || 'Thank you for your business.'
  });
}