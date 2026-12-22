'use strict';

// =========================================================================
// 20. Settings tab
// =========================================================================
async function renderSettings(app) {
  const s = await getSettings();
  const upd = async (patch) => { Object.assign(s, patch); await put('settings', s); };
  app.append(el('section', {},
    el('h2', {}, 'Studio settings'),
    el('div', { class: 'row' },
      el('label', {}, 'Studio name', el('input', {
        value: s.name || '', style: 'min-width:220px',
        onchange: e => upd({ name: e.target.value })
      })),
      el('label', {}, 'Currency symbol', el('input', {
        value: s.currency || '$', style: 'width:60px',
        onchange: e => upd({ currency: e.target.value || '$' })
      }))
    ),
    el('div', { class: 'row' },
      el('label', {}, 'Address (one line per row)', el('textarea', {
        rows: 3, style: 'min-width:300px',
        onchange: e => upd({ address: e.target.value })
      }, s.address || ''))
    ),
    el('div', { class: 'row' },
      el('label', {}, 'Email', el('input', { value: s.email || '', onchange: e => upd({ email: e.target.value }) })),
      el('label', {}, 'Phone', el('input', { value: s.phone || '', onchange: e => upd({ phone: e.target.value }) })),
      el('label', {}, 'Tax ID', el('input', { value: s.tax_id || '', onchange: e => upd({ tax_id: e.target.value }) }))
    ),
    el('div', { class: 'row' },
      el('label', {}, 'Footer note', el('input', {
        value: s.footer_note || '', style: 'min-width:300px',
        onchange: e => upd({ footer_note: e.target.value })
      }))
    ),
    el('div', { class: 'row' },
      el('label', {}, 'Logo (PNG/JPG, stored as data URL)',
        el('input', { type: 'file', accept: 'image/*', onchange: async e => {
          const f = e.target.files[0]; if (!f) return;
          const reader = new FileReader();
          reader.onload = async () => { await upd({ logo: reader.result }); rerender(); };
          reader.readAsDataURL(f);
        }}))
    ),
    s.logo ? el('img', { src: s.logo, style: 'max-width:180px;max-height:70px;margin-top:8px;display:block' }) : null,
    s.logo ? el('button', { class: 'sm danger', style: 'margin-top:8px', onclick: async () => {
      await upd({ logo: null }); rerender();
    }}, 'Remove logo') : null,
    el('p', { class: 'muted' }, 'Changes save automatically. Stored in Supabase settings/"studio".')
  ));

  // ---- Calendar Feeds ----
  const feeds = await ensureFeeds();
  const resources = await getAll('resources');
  const resById = Object.fromEntries(resources.map(r => [r.id, r]));

  const feedRow = (feed) => {
    const isRevoked = !!feed.revoked_at;
    const artist = feed.resource_id ? resById[feed.resource_id] : null;
    const label = feed.resource_id
      ? (artist?.name || (feed.label ? `${feed.label} (deleted)` : 'Deleted artist'))
      : (feed.label || 'Studio Schedule');
    const url = feedPublicUrl(feed.token);

    return el('div', {
      class: 'feed-row' + (isRevoked ? ' revoked' : '')
    },
      el('div', { style: 'font-weight:600;margin-bottom:4px;' },
        label + (isRevoked ? ' — REVOKED' : '')),
      isRevoked
        ? el('div', { class: 'muted' },
            `Revoked ${new Date(feed.revoked_at).toLocaleString()}`)
        : el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:6px;' },
            el('input', { value: url, readonly: true,
              style: 'flex:1;font-size:12px;font-family:monospace;',
              onclick: e => e.target.select() }),
            el('button', { class: 'sm', onclick: () => {
              navigator.clipboard.writeText(url);
            }}, 'Copy')),
      isRevoked ? null : el('div', { class: 'muted', style: 'margin-bottom:6px;' },
        feed.last_published_at
          ? `Last published: ${new Date(feed.last_published_at).toLocaleString()}`
          : 'Not yet published'),
      isRevoked ? null : el('div', { style: 'display:flex;gap:6px;' },
        el('button', { class: 'sm ghost', onclick: async (e) => {
          if (!confirm(`Regenerate URL for "${label}"? Old URL will stop working immediately.`)) return;
          e.target.disabled = true;
          try {
            await rotateFeed(feed);
            rerender();
          } finally {
            e.target.disabled = false;
          }
        }}, 'Regenerate'),
        el('button', { class: 'sm danger', onclick: async (e) => {
          if (!confirm(`Revoke "${label}"? The URL will stop working permanently.`)) return;
          e.target.disabled = true;
          try {
            await revokeFeed(feed);
            rerender();
          } finally {
            e.target.disabled = false;
          }
        }}, 'Revoke')
      ));
  };

  app.append(el('section', {},
    el('h2', {}, 'Calendar Feeds'),
    el('p', { class: 'muted' },
      'Subscribe by pasting a URL into Google Calendar: Settings → Add calendar → From URL. ' +
      'Booking changes appear within 8–24 hours (Google controls the refresh cycle).'),
    ...feeds.map(feedRow),
    el('div', { class: 'row', style: 'margin-top:12px;' },
      el('button', { onclick: async (e) => {
        e.target.disabled = true;
        try {
          await publishAllFeeds();
          rerender();
        } finally {
          e.target.disabled = false;
        }
      }}, 'Publish all feeds')
    )));

    // ---- Data (Export / Import) ----
  app.append(el('section', {},
    el('h2', {}, 'Data'),
    el('p', { class: 'muted' },
      'Export downloads every table as JSON. Import merges — matching ids are overwritten, new rows added.'),
    el('div', { class: 'row' },
      el('button', { class: 'ghost', onclick: async () => {
        const dump = { _meta: { version: 8, exported_at: new Date().toISOString() } };
        for (const s of STORES) dump[s] = await getAll(s);
        const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `postprod-lite-${new Date().toISOString().slice(0,10)}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
      }}, 'Export JSON'),
      el('label', { class: 'ghost-label' },
        'Import',
        el('input', { type: 'file', accept: '.json', hidden: true,
          onchange: async e => {
            const file = e.target.files[0]; if (!file) return;
            const data = JSON.parse(await file.text());
            if (!confirm('Import will merge into the current database. Continue?')) return;
            for (const s of STORES) {
              if (!Array.isArray(data[s])) continue;
              for (const row of data[s]) await put(s, row);
            }
            e.target.value = '';
            rerender();
          }}))
    )
  ));
}