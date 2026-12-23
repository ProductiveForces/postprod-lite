'use strict';

// =========================================================================
// Supabase client — credentials come from config.js (window.CONFIG)
// =========================================================================
if (!window.CONFIG || !window.CONFIG.supabaseUrl || !window.CONFIG.supabaseKey) {
  document.body.innerHTML = `
    <div style="max-width:560px;margin:60px auto;padding:24px;font-family:system-ui;">
      <h2>Configuration missing</h2>
      <p><code>config.js</code> was not loaded or is incomplete.</p>
      <p>Check that <code>config.js</code> is in the same folder as <code>index.html</code>
         and contains valid <code>window.CONFIG = { supabaseUrl, supabaseKey }</code> values.</p>
    </div>`;
  throw new Error('config.js not loaded');
}

const SUPABASE_URL      = window.CONFIG.supabaseUrl;
const SUPABASE_ANON_KEY = window.CONFIG.supabaseKey;
window.sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// =========================================================================
// Data layer
// =========================================================================
const STORES = [
  'clients','client_contacts','resource_roles','resources',
  'tax_rates','rate_cards','rate_items','projects','bookings',
  'invoices','invoice_lines','invoice_payments','settings'
];

async function getAll(store) {
  const { data, error } = await sb.from(store).select('*');
  if (error) { console.error(error); return []; }
  return data || [];
}
async function get(store, id) {
  const { data, error } = await sb.from(store).select('*').eq('id', id).maybeSingle();
  if (error) { console.error(error); return null; }
  return data;
}
async function put(store, obj) {
  if (!obj.id) obj.id = uuidv7();
  const { data, error } = await sb.from(store).upsert(obj).select().single();
  if (error) throw error;
  return data;
}
async function del(store, id) {
  const { error } = await sb.from(store).delete().eq('id', id);
  if (error) throw error;
}