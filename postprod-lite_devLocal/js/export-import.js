'use strict';

// =========================================================================
// Export / Import
// =========================================================================
document.getElementById('btn-export').onclick = async () => {
  const dump = { _meta: { version: 8, exported_at: new Date().toISOString() } };
  for (const s of STORES) dump[s] = await getAll(s);
  const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `postprod-lite-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};

document.getElementById('btn-import').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  const data = JSON.parse(await file.text());
  if (!confirm('Import will merge into the current database. Continue?')) return;
  for (const s of STORES) {
    if (!Array.isArray(data[s])) continue;
    for (const row of data[s]) await put(s, row);
  }
  e.target.value = '';
  rerender();
};