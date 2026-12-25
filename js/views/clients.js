// =========================================================================
// 12. Clients + Client Detail
// =========================================================================
async function archiveClient(client, bookings) {
  const now = new Date().toISOString();
  const futureBookings = bookings.filter(b =>
    b.client_id === client.id && b.starts_at > now && !['done', 'canceled'].includes(b.status)
  );
  const msg = futureBookings.length
    ? `Archive ${client.name}? ${futureBookings.length} future booking${futureBookings.length === 1 ? '' : 's'} will be marked as canceled.`
    : `Archive ${client.name}?`;
  if (!confirm(msg)) return false;
  await put('clients', { ...client, archived: true });
  for (const b of futureBookings) {
    await put('bookings', { ...b, status: 'canceled' });
  }
  return true;
}

async function unarchiveClient(client) {
  if (!confirm(`Unarchive ${client.name}?`)) return false;
  await put('clients', { ...client, archived: false });
  return true;
}

async function renderClients(app) {
  const [clients, contacts, bookings, projects, invoices] = await Promise.all([
    getAll('clients'), getAll('client_contacts'),
    getAll('bookings'), getAll('projects'), getAll('invoices')
  ]);
  const clientHasDeps = (id) =>
    bookings.some(b => b.client_id === id) ||
    projects.some(p => p.client_id === id) ||
    invoices.some(i => i.client_id === id);
  const primaryByClient = {};
  for (const ct of contacts) {
    if (ct.is_primary && ct.client_id) primaryByClient[ct.client_id] = ct;
  }
  const contactNameFor = (c) => primaryByClient[c.id]?.name ?? c.contact_name ?? null;

  const openClientForm = (existing) => {
    const isEdit = !!existing;
    const c = existing || {};
    const primary = existing ? (primaryByClient[existing.id] || null) : null;

    openModal(isEdit ? 'Edit Client' : 'New Client', () => {
      const form = el('div', { class: 'form-grid' });
      form.append(
        el('label', { class: 'full' },
          el('span', {}, 'Company Name', el('span', { class: 'req' }, '*')),
          el('input', { id: 'cf-company', value: c.name || '', placeholder: 'Acme Post' })),
        el('label', {}, 'Contact Name',
          el('input', { id: 'cf-contact', value: primary?.name || '', placeholder: 'Jane Doe' })),
        el('label', {}, 'Email',
          el('input', { id: 'cf-email', type: 'email', value: c.billing_email || '', placeholder: 'jane@acme.com' })),
        el('label', {}, 'Phone Number',
          el('input', { id: 'cf-phone', type: 'tel', value: c.phone || '', placeholder: '(555) 123-4567',
            onblur: e => {
              const p = normalizePhoneUS(e.target.value);
              if (p.valid && e.target.value.trim()) e.target.value = p.display;
            } }),
          el('div', { class: 'form-help' }, 'US format. Prefix with + for international.')),
        el('label', {}, 'Default Rate (for Quotes)',
          el('div', { class: 'input-prefix' }, el('span', {}, '$'),
            el('input', { id: 'cf-rate', type: 'number', step: '0.01', min: '0',
              value: c.default_rate ?? '', placeholder: '95.00' })),
          el('div', { class: 'form-help' }, 'Starting hourly rate for quick quotes.')),
        el('label', { class: 'full' }, 'Notes',
          el('textarea', { id: 'cf-notes', rows: 4,
            placeholder: 'Payment terms, billing address, PO requirements, etc.' }, c.notes || ''))
      );
      form.append(el('div', { id: 'cf-err', class: 'err' }));
      return form;
    }, async () => {
      const errBox = document.getElementById('cf-err'); errBox.textContent = '';
      const company   = document.getElementById('cf-company').value.trim();
      const contactNm = document.getElementById('cf-contact').value.trim();
      const email     = document.getElementById('cf-email').value.trim();
      const phoneRaw  = document.getElementById('cf-phone').value.trim();
      const rateRaw   = document.getElementById('cf-rate').value;
      const notes     = document.getElementById('cf-notes').value.trim();
      if (!company) { errBox.textContent = 'Company name is required.'; return false; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errBox.textContent = 'Email address looks invalid.'; return false;
      }
      let phoneDisplay = '', phoneE164 = '';
      if (phoneRaw) {
        const p = normalizePhoneUS(phoneRaw);
        if (!p.valid) { errBox.textContent = 'Phone number is invalid.'; return false; }
        phoneDisplay = p.display; phoneE164 = p.e164;
      }
      let defaultRate = null;
      if (rateRaw !== '') {
        const r = parseFloat(rateRaw);
        if (isNaN(r) || r < 0) { errBox.textContent = 'Default rate must be non-negative.'; return false; }
        defaultRate = money(r);
      }
      const record = {
        id: c.id || uuidv7(), name: company,
        billing_email: email || null,
        phone: phoneDisplay || null,
        phone_e164: phoneE164 || null,
        default_rate: defaultRate,
        notes: notes || null,
        currency: c.currency || 'USD',
        payment_terms_days: c.payment_terms_days ?? 30,
        status: c.status || 'active',
        created_at: c.created_at || new Date().toISOString()
      };
      await put('clients', record);
      if (contactNm) {
        if (primary) { primary.name = contactNm; await put('client_contacts', primary); }
        else {
          await put('client_contacts', {
            id: uuidv7(), client_id: record.id, name: contactNm,
            email: null, phone: null, role: null, is_primary: true,
            created_at: new Date().toISOString()
          });
        }
      } else if (primary) {
        await del('client_contacts', primary.id);
      }
    });
  };

  if (state.editing.clientId) {
    const client = clients.find(c => c.id === state.editing.clientId);
    if (client) {
      await renderClientDetail(app, client, primaryByClient[client.id], openClientForm);
      return;
    }
    state.editing.clientId = null;
  }

  const openDetail = (c) => { state.editing.clientId = c.id; rerender(); };

  const card = el('section', {},
    el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;' },
      'Clients',
      el('button', { onclick: () => openClientForm(null) }, '+ New Client')
    )
  );

  if (clients.length === 0) {
    card.append(el('div', { class: 'empty' }, 'No clients yet. Click "New Client" to add one.'));
    app.append(card);
    return;
  }

  const renderRow = (c) => el('tr', {},
    el('td', { title: c.notes || '', class: 'cell-link', onclick: () => openDetail(c) }, c.name),
    el('td', {}, contactNameFor(c) || '—'),
    el('td', {}, c.billing_email || '—'),
    el('td', {}, c.phone || '—'),
    el('td', {}, c.default_rate != null ? fmt(c.default_rate) + '/hr' : '—'),
    el('td', {},
      el('button', { class: 'sm ghost', onclick: () => openDetail(c) }, 'View'),
      el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: () => openClientForm(c) }, 'Edit'),
      c.archived
        ? el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: async () => {
            if (!await unarchiveClient(c)) return;
            rerender();
          }}, 'Unarchive')
        : el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: async () => {
            if (!await archiveClient(c, bookings)) return;
            rerender();
          }}, 'Archive'),
      !clientHasDeps(c.id)
        ? el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
            if (!confirm(`Delete ${c.name}?`)) return;
            for (const ct of await getAll('client_contacts'))
              if (ct.client_id === c.id) await del('client_contacts', ct.id);
            await del('clients', c.id);
            rerender();
          }}, 'Delete')
        : null)
  );

  const applyFilter = () => {
    let visible = state.clientsShowArchived ? clients : clients.filter(c => !c.archived);
    const q = state.search.clients.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter(c => {
      const contact = contactNameFor(c) || '';
      return [c.name, contact, c.billing_email, c.phone, c.notes]
        .some(v => (v || '').toLowerCase().includes(q));
    });
  };

  const tbody = el('tbody');
  const searchCount = el('span', { class: 'search-count' });

  const updateTable = () => {
    tbody.innerHTML = '';
    const visible = applyFilter();
    if (visible.length === 0) {
      tbody.append(el('tr', {}, el('td', { colspan: 6, class: 'empty-row' },
  `No clients match "${state.search.clients}".`)));
    } else {
      for (const c of visible) tbody.append(renderRow(c));
    }
    const q = state.search.clients.trim();
    searchCount.textContent = q ? `${visible.length} of ${clients.length}` : '';
  };

  const searchInput = el('input', {
    type: 'text', class: 'search-input',
    placeholder: 'Search clients by name, contact, email, phone, notes…',
    value: state.search.clients,
    oninput: e => { state.search.clients = e.target.value; updateTable(); }
  });

  const archiveToggle = el('label', { style: 'display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;' },
    el('input', { type: 'checkbox', checked: state.clientsShowArchived,
      onchange: e => { state.clientsShowArchived = e.target.checked; updateTable(); }
    }),
    'Show archived'
  );
  const searchRow = el('div', { class: 'search-row' },
    searchInput,
    el('button', { class: 'sm ghost', onclick: () => {
      state.search.clients = '';
      searchInput.value = '';
      updateTable();
    }}, 'Clear'),
    archiveToggle,
    searchCount
  );

  updateTable();

  card.append(searchRow);
  card.append(el('table', {},
    el('thead', {}, el('tr', {},
      ...['Company','Contact','Email','Phone','Default Rate','Actions'].map(h => el('th', {}, h)))),
    tbody
  ));
  app.append(card);
}

async function renderClientDetail(app, client, primaryContact, openClientForm) {
  const [bookings, resources, roles, projects, invoices] = await Promise.all([
    getAll('bookings'), getAll('resources'), getAll('resource_roles'),
    getAll('projects'), getAll('invoices')
  ]);
  const resById  = Object.fromEntries(resources.map(r => [r.id, r]));
  const roleById = Object.fromEntries(roles.map(r => [r.id, r]));

  const clientBookings = bookings
    .filter(b => b.client_id === client.id)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));

  const clientProjects = projects
    .filter(p => p.client_id === client.id)
    .sort((a, b) => (b.job_number || '').localeCompare(a.job_number || ''));

  const resourceMap = new Map();
  for (const b of clientBookings) {
    const r = resById[b.resource_id];
    if (!r) continue;
    const hours = (Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 3600000;
    const existing = resourceMap.get(b.resource_id);
    if (existing) {
      existing.count += 1;
      existing.hours += hours;
      if (Date.parse(b.starts_at) > Date.parse(existing.lastBooking)) {
        existing.lastBooking = b.starts_at;
      }
    } else {
      resourceMap.set(b.resource_id, { resource: r, count: 1, hours, lastBooking: b.starts_at });
    }
  }
  const workedWith = [...resourceMap.values()].sort((a, b) => b.count - a.count);

  const hasDeps = bookings.some(b => b.client_id === client.id)
               || clientProjects.length > 0
               || invoices.some(i => i.client_id === client.id);
  const header = el('div', { style: 'display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap;' },
    el('button', { class: 'ghost', onclick: () => { state.editing.clientId = null; rerender(); } }, '← Back to Clients'),
    el('h2', { style: 'margin:0;' }, client.name),
    client.archived ? el('span', { class: 'chip' }, 'Archived') : null,
    el('div', { class: 'spacer' }),
    el('button', { onclick: () => openClientForm(client) }, 'Edit Client'),
    client.archived
      ? el('button', { class: 'ghost', onclick: async () => {
          if (!await unarchiveClient(client)) return;
          rerender();
        }}, 'Unarchive')
      : el('button', { class: 'ghost', onclick: async () => {
          if (!await archiveClient(client, bookings)) return;
          rerender();
        }}, 'Archive'),
    !hasDeps
      ? el('button', { class: 'danger', onclick: async () => {
          if (!confirm(`Delete ${client.name}?`)) return;
          for (const ct of await getAll('client_contacts'))
            if (ct.client_id === client.id) await del('client_contacts', ct.id);
          await del('clients', client.id);
          state.editing.clientId = null;
          rerender();
        }}, 'Delete Client')
      : null
  );

  const infoCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, 'Client Information'),
    el('div', { class: 'form-grid' },
      el('label', {}, 'Company Name', el('input', { value: client.name || '', readonly: true })),
      el('label', {}, 'Contact Name',
        el('input', { value: primaryContact?.name || client.contact_name || '', readonly: true })),
      el('label', {}, 'Email', el('input', { value: client.billing_email || '', readonly: true })),
      el('label', {}, 'Phone', el('input', { value: client.phone || '', readonly: true })),
      el('label', {}, 'Default Rate (for Quotes)',
        el('input', { value: client.default_rate != null ? fmt(client.default_rate) + '/hr' : '—', readonly: true })),
      el('label', {}, 'Payment Terms',
        el('input', { value: (client.payment_terms_days ?? 30) + ' days', readonly: true })),
      el('label', {}, 'Status', el('input', { value: client.status || 'active', readonly: true })),
      el('label', {}, 'Client Since',
        el('input', { value: client.created_at ? new Date(client.created_at).toLocaleDateString() : '—', readonly: true })),
      el('label', { class: 'full' }, 'Notes',
        el('textarea', { rows: 3, readonly: true }, client.notes || ''))
    )
  );

  const projectsCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, `Projects (${clientProjects.length})`),
    clientProjects.length ? el('table', {},
      el('tr', {}, ...['Job #','Project','Bookings','Estimated','Invoiced'].map(h => el('th', {}, h))),
      ...clientProjects.map(p => {
        const pBookings = bookings.filter(b => b.project_id === p.id);
        const pInvoices = invoices.filter(i => i.project_id === p.id);
        const estimated = pBookings.reduce((s, b) =>
          s + (b.status === 'canceled' ? 0 : bookingEstimatedTotal(b)), 0);
        const invoiced  = pInvoices.reduce((s, i) => s + (i.total || 0), 0);
        return el('tr', {},
          el('td', {}, p.job_number || '—'),
          el('td', { style: 'cursor:pointer;color:#3b82f6;', onclick: () => {
            state.tab = 'projects';
            state.editing.projectId = p.id;
            rerender();
          }}, p.name + (p.archived ? ' (archived)' : '')),
          el('td', {}, pBookings.length),
          el('td', {}, fmt(estimated)),
          el('td', {}, invoiced > 0 ? fmt(invoiced) : '—')
        );
      })
    ) : el('div', { class: 'empty' }, 'No projects yet for this client.')
  );

  const artistsCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, `Artists & Resources Worked With (${workedWith.length})`),
    workedWith.length ? el('table', {},
      el('tr', {}, ...['Resource','Type','Role','Jobs','Total Hours','Last Booking'].map(h => el('th', {}, h))),
      ...workedWith.map(w => el('tr', {},
        el('td', {}, w.resource.name),
        el('td', {}, el('span', { class: 'chip ' + w.resource.type }, w.resource.type)),
        el('td', {}, w.resource.role_label || (w.resource.role_id && roleById[w.resource.role_id]?.name) || '—'),
        el('td', {}, w.count),
        el('td', {}, w.hours.toFixed(1)),
        el('td', {}, new Date(w.lastBooking).toLocaleDateString())
      ))
    ) : el('div', { class: 'empty' }, 'No resources booked yet.')
  );

  app.append(header);
  app.append(infoCard);
  app.append(projectsCard);
  app.append(artistsCard);
}
