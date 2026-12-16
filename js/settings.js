'use strict';

// =========================================================================
// Settings
// =========================================================================
const SETTINGS_ID = 'studio';
async function getSettings() {
  return (await get('settings', SETTINGS_ID)) || {
    id: SETTINGS_ID, name: 'Your Studio', address: '', email: '',
    phone: '', tax_id: '', logo: null, currency: '$',
    footer_note: 'Thank you for your business.'
  };
}