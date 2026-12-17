'use strict';

// =========================================================================
// Settings
// =========================================================================
async function getSettings() {
  const { data } = await sb.from('settings').select('*').limit(1).maybeSingle();
  return data || {
    name: 'Your Studio', address: '', email: '',
    phone: '', tax_id: '', logo: null, currency: '$',
    footer_note: 'Thank you for your business.'
  };
}