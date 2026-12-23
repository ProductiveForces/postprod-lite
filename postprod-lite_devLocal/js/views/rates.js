// =========================================================================
// 17a. Reorder rate items within a rate card
// =========================================================================
async function moveRateItem(cardId, itemId, direction) {
  const allItems = await getAll('rate_items');
  const cardItems = allItems
    .filter(i => i.rate_card_id === cardId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const idx = cardItems.findIndex(i => i.id === itemId);
  if (idx === -1) return;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= cardItems.length) return;

  [cardItems[idx], cardItems[targetIdx]] = [cardItems[targetIdx], cardItems[idx]];

  for (let i = 0; i < cardItems.length; i++) {
    cardItems[i].sort_order = i;
    await put('rate_items', cardItems[i]);
  }

  rerender();
}

// =========================================================================
// 17. Rate cards
// =========================================================================
async function renderRates(app) {
  const [cards, items, taxes, clients] = await Promise.all([
    getAll('rate_cards'), getAll('rate_items'), getAll('tax_rates'), getAll('clients')
  ]);
  const clientById = Object.fromEntries(clients.map(c => [c.id, c]));
  const taxById    = Object.fromEntries(taxes.map(t => [t.id, t]));

  const openCardForm = (existing) => {
    const isEdit = !!existing;
    const c = existing || {};
    openModal(isEdit ? 'Edit Rate Card' : 'New Rate Card', () => {
      const form = el('div', { class: 'form-grid' });
      form.append(
        el('label', { class: 'full' },
          el('span', {}, 'Name', el('span', { class: 'req' }, '*')),
          el('input', { id: 'rc-name', value: c.name || '', placeholder: 'Standard 2025' })),
        el('label', { class: 'full' }, 'Client (blank = global)',
          el('select', { id: 'rc-client' },
            el('option', { value: '', selected: !c.client_id }, '— Global —'),
            ...clients.map(cl => el('option', { value: cl.id, selected: c.client_id === cl.id }, cl.name)))),
        el('label', { class: 'full' }, 'Default rate card',
          el('select', { id: 'rc-default' },
            el('option', { value: 'false', selected: !c.is_default }, 'no'),
            el('option', { value: 'true',  selected: c.is_default }, 'yes'))),
        el('label', { class: 'full' }, 'Active',
          el('select', { id: 'rc-active' },
            el('option', { value: 'true',  selected: c.is_active !== false }, 'yes'),
            el('option', { value: 'false', selected: c.is_active === false }, 'no')))
      );
      form.append(el('div', { id: 'rc-err', class: 'err' }));
      return form;
    }, async () => {
      const errBox = document.getElementById('rc-err'); errBox.textContent = '';
      const name = document.getElementById('rc-name').value.trim();
      if (!name) { errBox.textContent = 'Name is required.'; return false; }
      await put('rate_cards', {
        ...c, id: c.id || uuidv7(), name,
        client_id: document.getElementById('rc-client').value || null,
        currency: c.currency || 'USD',
        is_default: document.getElementById('rc-default').value === 'true',
        is_active: document.getElementById('rc-active').value === 'true',
        created_at: c.created_at || new Date().toISOString()
      });
    });
  };

  app.append(el('section', {},
    el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;' },
      'Rate Cards',
      el('button', { onclick: () => openCardForm(null) }, '+ New Rate Card')
    ),
    cards.length ? el('table', {},
      el('tr', {}, ...['Card','Client','Items','Actions'].map(h => el('th', {}, h))),
      ...cards.map(c => el('tr', {},
        el('td', {}, c.name + (c.is_default ? ' ★' : '')),
        el('td', {}, c.client_id ? clientById[c.client_id]?.name : 'Global'),
        el('td', {}, items.filter(i => i.rate_card_id === c.id).length),
        el('td', {},
          el('button', { class: 'sm ghost', onclick: () => openCardForm(c) }, 'Edit'),
          el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
            if (!confirm(`Delete rate card "${c.name}"? Its items will also be removed.`)) return;
            for (const it of items) if (it.rate_card_id === c.id) await del('rate_items', it.id);
            await del('rate_cards', c.id); rerender();
          }}, 'Delete'))
      ))
    ) : el('div', { class: 'empty' }, 'No rate cards yet. Click "New Rate Card" to add one.')
  ));

  for (const c of cards) {
    const cardItems = items.filter(i => i.rate_card_id === c.id)
      .sort((a,b) => a.sort_order - b.sort_order);
    const openItemForm = (existing) => {
      const isEdit = !!existing;
      const it = existing || {};
      openModal(isEdit ? 'Edit Item' : `Add Item — ${c.name}`, () => {
        const form = el('div', { class: 'form-grid' });
        form.append(
          el('label', {}, el('span', {}, 'Code', el('span', { class: 'req' }, '*')),
            el('input', { id: 'ri-code', value: it.item_code || '', placeholder: 'EDIT-HR' })),
          el('label', {}, 'Unit',
            el('select', { id: 'ri-unit' },
              ...['hour','day','fixed','quantity'].map(u =>
                el('option', { value: u, selected: it.unit === u }, u)))),
          el('label', { class: 'full' }, el('span', {}, 'Description', el('span', { class: 'req' }, '*')),
            el('input', { id: 'ri-desc', value: it.description || '', placeholder: 'Editorial – hourly' })),
          el('label', {}, el('span', {}, 'Rate', el('span', { class: 'req' }, '*')),
            el('div', { class: 'input-prefix' }, el('span', {}, '$'),
              el('input', { id: 'ri-rate', type: 'number', step: '0.01', min: '0',
                value: it.unit_rate ?? '', placeholder: '95.00' }))),
          el('label', {}, 'Tax',
            el('select', { id: 'ri-tax' },
              ...taxes.map(t => el('option', { value: t.id, selected: it.tax_rate_id === t.id }, t.name)))),
          el('label', { class: 'full' }, 'Active',
            el('select', { id: 'ri-active' },
              el('option', { value: 'true',  selected: it.is_active !== false }, 'yes'),
              el('option', { value: 'false', selected: it.is_active === false }, 'no')))
        );
        form.append(el('div', { id: 'ri-err', class: 'err' }));
        return form;
      }, async () => {
        const errBox = document.getElementById('ri-err'); errBox.textContent = '';
        const code = document.getElementById('ri-code').value.trim();
        const desc = document.getElementById('ri-desc').value.trim();
        const rate = parseFloat(document.getElementById('ri-rate').value);
        if (!code)  { errBox.textContent = 'Code is required.'; return false; }
        if (!desc)  { errBox.textContent = 'Description is required.'; return false; }
        if (isNaN(rate) || rate < 0) { errBox.textContent = 'Rate must be non-negative.'; return false; }
        await put('rate_items', {
          ...it, id: it.id || uuidv7(),
          rate_card_id: it.rate_card_id || c.id,
          item_code: code, description: desc,
          unit: document.getElementById('ri-unit').value,
          unit_rate: money(rate), cost_rate: it.cost_rate || 0,
          tax_rate_id: document.getElementById('ri-tax').value,
          is_active: document.getElementById('ri-active').value === 'true',
          sort_order: it.sort_order ?? (cardItems.length ? Math.max(...cardItems.map(x => x.sort_order ?? 0)) + 1 : 0),
          created_at: it.created_at || new Date().toISOString()
        });
      });
    };
    app.append(el('section', {},
      el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;font-size:14px;' },
        `Items — ${c.name}`,
        el('button', { class: 'sm', onclick: () => openItemForm(null) }, '+ Add Item')
      ),
      cardItems.length ? el('table', {},
        el('tr', {}, ...['Order','Code','Description','Unit','Rate','Tax','Actions'].map(h => el('th', {}, h))),
        ...cardItems.map((it, idx) => el('tr', {},
          el('td', { style: 'white-space:nowrap;' },
            el('button', { class: 'sm ghost', style: 'padding:2px 6px;',
              disabled: idx === 0,
              title: 'Move up',
              onclick: () => moveRateItem(c.id, it.id, -1) }, '↑'),
            el('button', { class: 'sm ghost', style: 'margin-left:2px;padding:2px 6px;',
              disabled: idx === cardItems.length - 1,
              title: 'Move down',
              onclick: () => moveRateItem(c.id, it.id, 1) }, '↓')
          ),
          el('td', {}, it.item_code),
          el('td', {}, it.description),
          el('td', {}, it.unit),
          el('td', {}, fmt(it.unit_rate)),
          el('td', {}, taxById[it.tax_rate_id]?.name || '—'),
          el('td', {},
            el('button', { class: 'sm ghost', onclick: () => openItemForm(it) }, 'Edit'),
            el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
              if (!confirm(`Delete "${it.description}"?`)) return;
              await del('rate_items', it.id); rerender();
            }}, 'Delete'))
        ))
      ) : el('div', { class: 'empty' }, 'No items yet. Click "Add Item" to add one.')
    ));
  }
}
