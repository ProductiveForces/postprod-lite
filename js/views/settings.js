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
}
