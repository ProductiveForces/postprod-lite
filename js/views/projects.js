// =========================================================================
// 14. Projects — list view
// =========================================================================
async function archiveProject(project, bookings) {
  const now = new Date().toISOString();
  const futureBookings = bookings.filter(b =>
    b.project_id === project.id && b.starts_at > now &&
    !['done', 'canceled'].includes(b.status)
  );
  const msg = futureBookings.length
    ? `Archive ${project.name}? ${futureBookings.length} future booking${futureBookings.length === 1 ? '' : 's'} will be marked as canceled.`
    : `Archive ${project.name}?`;
  if (!confirm(msg)) return false;
  await put('projects', { ...project, archived: true });
  for (const b of futureBookings) {
    await put('bookings', { ...b, status: 'canceled' });
  }
  return true;
}

async function unarchiveProject(project) {
  if (!confirm(`Unarchive ${project.name}?`)) return false;
  await put('projects', { ...project, archived: false });
  return true;
}

async function renderProjects(app) {
  const [projects, clients, bookings, invoices] = await Promise.all([
    getAll('projects'), getAll('clients'), getAll('bookings'), getAll('invoices')
  ]);

  const clientById = Object.fromEntries(clients.map(c => [c.id, c]));

  if (state.editing.projectId) {
    const project = projects.find(p => p.id === state.editing.projectId);
    if (project) {
      await renderProjectDetail(app, project);
      return;
    }
    state.editing.projectId = null;
  }

  const openProjectForm = (existing) => {
    const isEdit = !!existing;
    const p = existing || {};

    openModal(isEdit ? 'Edit Project' : 'New Project', () => {
      const form = el('div', { class: 'form-grid' });
      form.append(
        el('label', { class: 'full' },
          el('span', {}, 'Client', el('span', { class: 'req' }, '*')),
          el('select', { id: 'p-client' },
            ...clients.map(c => el('option', { value: c.id, selected: p.client_id === c.id }, c.name)))),
        el('label', { class: 'full' },
          el('span', {}, 'Project Name', el('span', { class: 'req' }, '*')),
          el('input', { id: 'p-name', value: p.name || '', placeholder: 'Acme Q1 Campaign' })),
        el('label', { class: 'full' }, 'Notes',
          el('textarea', { id: 'p-notes', rows: 3,
            placeholder: 'Project scope, PO number, special billing notes…' }, p.notes || ''))
      );
      form.append(el('div', { id: 'p-err', class: 'err' }));
      return form;
    }, async () => {
      const errBox = document.getElementById('p-err'); errBox.textContent = '';
      const name = document.getElementById('p-name').value.trim();
      if (!name) { errBox.textContent = 'Project name is required.'; return false; }
      await put('projects', {
        ...p,
        id: p.id || uuidv7(),
        client_id: document.getElementById('p-client').value,
        name,
        notes: document.getElementById('p-notes').value.trim() || null,
        job_number: p.job_number || ''
      });
    });
  };

  const openNewProjectForm = async () => {
    const [bookingsAll, clientsAll, contactsAll, resourcesAll, rolesAll, cardsAll, rateItemsAll, taxesAll, projectsAll] = await Promise.all([
      getAll('bookings'), getAll('clients'), getAll('client_contacts'),
      getAll('resources'), getAll('resource_roles'), getAll('rate_cards'),
      getAll('rate_items'), getAll('tax_rates'), getAll('projects')
    ]);
    if (!clientsAll.length) {
      alert('Add a client first — projects belong to clients.');
      state.tab = 'clients'; rerender(); return;
    }
    if (!resourcesAll.filter(r => r.type === 'artist' && r.is_active && r.is_schedulable !== false).length) {
      alert('Add at least one artist resource first.');
      state.tab = 'resources'; rerender(); return;
    }
    openBookingForm(null, null, {
      bookings: bookingsAll, clients: clientsAll, contacts: contactsAll,
      resources: resourcesAll, roles: rolesAll, cards: cardsAll,
      rateItems: rateItemsAll, taxes: taxesAll, projects: projectsAll
    }, { forceNewProject: true });
  };

  const openDetail = (project) => {
    state.editing.projectId = project.id;
    rerender();
  };

  const allRows = projects.map(p => {
    const pBookings = bookings.filter(b => b.project_id === p.id);
    const pInvoices = invoices.filter(i => i.project_id === p.id);
    const estimated = pBookings.reduce((s, b) =>
      s + (b.status === 'canceled' ? 0 : bookingEstimatedTotal(b)), 0);
    const invoiced  = pInvoices.reduce((s, i) => s + (i.total || 0), 0);
    return { project: p, bookingCount: pBookings.length, invoiceCount: pInvoices.length, estimated, invoiced };
  }).sort((a, b) => (b.project.job_number || '').localeCompare(a.project.job_number || ''));

  const card = el('section', {},
    el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;' },
      'Projects',
      el('button', { onclick: openNewProjectForm }, '+ New Project')
    )
  );

  if (projects.length === 0) {
    card.append(el('div', { class: 'empty' }, 'No projects yet. Click "New Project" to add one.'));
    app.append(card);
    return;
  }

  const renderRow = (r) => el('tr', {},
    el('td', {}, r.project.job_number || '—'),
    el('td', { class: 'cell-link', onclick: () => openDetail(r.project) }, r.project.name),
    el('td', {}, clientById[r.project.client_id]?.name || '—'),
    el('td', {}, r.bookingCount),
    el('td', {}, fmt(r.estimated)),
    el('td', {}, r.invoiced > 0 ? fmt(r.invoiced) : '—'),
    el('td', {},
      el('button', { class: 'sm ghost', onclick: () => openDetail(r.project) }, 'View'),
      el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: () => openProjectForm(r.project) }, 'Edit'),
      r.project.archived
        ? el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: async () => {
            if (!await unarchiveProject(r.project)) return;
            rerender();
          }}, 'Unarchive')
        : el('button', { class: 'sm ghost', style: 'margin-left:4px', onclick: async () => {
            if (!await archiveProject(r.project, bookings)) return;
            rerender();
          }}, 'Archive'),
      (r.bookingCount === 0 && r.invoiceCount === 0)
        ? el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
            if (!confirm(`Delete project "${r.project.name}"?`)) return;
            await del('projects', r.project.id);
            rerender();
          }}, 'Delete')
        : null)
  );

  const applyFilter = () => {
    let visible = state.projectsShowArchived
      ? allRows
      : allRows.filter(r => !r.project.archived);
    const q = state.search.projects.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter(r => {
      const client = clientById[r.project.client_id];
      return [r.project.job_number, r.project.name, client?.name]
        .some(v => (v || '').toLowerCase().includes(q));
    });
  };

  const tbody = el('tbody');
  const searchCount = el('span', { class: 'search-count' });

  const updateTable = () => {
    tbody.innerHTML = '';
    const visible = applyFilter();
    if (visible.length === 0) {
      tbody.append(el('tr', {}, el('td', { colspan: 7,
        class: 'empty-row' },
        `No projects match "${state.search.projects}".`)));
    } else {
      for (const r of visible) tbody.append(renderRow(r));
    }
    const q = state.search.projects.trim();
    searchCount.textContent = q ? `${visible.length} of ${allRows.length}` : '';
  };

  const searchInput = el('input', {
    type: 'text', class: 'search-input',
    placeholder: 'Search projects by job #, name, client…',
    value: state.search.projects,
    oninput: e => { state.search.projects = e.target.value; updateTable(); }
  });

  const archiveToggle = el('label', { style: 'display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;' },
    el('input', { type: 'checkbox', checked: state.projectsShowArchived,
      onchange: e => { state.projectsShowArchived = e.target.checked; updateTable(); }
    }),
    'Show archived'
  );
  const searchRow = el('div', { class: 'search-row' },
    searchInput,
    el('button', { class: 'sm ghost', onclick: () => {
      state.search.projects = '';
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
      ...['Job #','Project','Client','Bookings','Estimated','Invoiced','Actions'].map(h => el('th', {}, h)))),
    tbody
  ));
  app.append(card);
}

// =========================================================================
// 14b. Project detail
// =========================================================================
async function renderProjectDetail(app, project) {
  const [bookings, invoices, resources, clients] = await Promise.all([
    getAll('bookings'), getAll('invoices'), getAll('resources'), getAll('clients')
  ]);
  const resById    = Object.fromEntries(resources.map(r => [r.id, r]));
  const clientById = Object.fromEntries(clients.map(c => [c.id, c]));
  const client     = clientById[project.client_id];

  const pBookings = bookings.filter(b => b.project_id === project.id)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const pInvoices = invoices.filter(i => i.project_id === project.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const estimated = pBookings.reduce((s, b) =>
    s + (b.status === 'canceled' ? 0 : bookingEstimatedTotal(b)), 0);
  const invoiced  = pInvoices.reduce((s, i) => s + (i.total || 0), 0);

  const addBookingBtn = el('button', { onclick: async () => {
    const [bookingsAll, clientsAll, contactsAll, resourcesAll, rolesAll, cardsAll, rateItemsAll, taxesAll, projectsAll] = await Promise.all([
      getAll('bookings'), getAll('clients'), getAll('client_contacts'),
      getAll('resources'), getAll('resource_roles'), getAll('rate_cards'),
      getAll('rate_items'), getAll('tax_rates'), getAll('projects')
    ]);
    openBookingForm(null, { client_id: project.client_id, project_id: project.id }, {
      bookings: bookingsAll, clients: clientsAll, contacts: contactsAll,
      resources: resourcesAll, roles: rolesAll, cards: cardsAll,
      rateItems: rateItemsAll, taxes: taxesAll, projects: projectsAll
    });
  }}, '+ Add Booking');

  const projectHasDeps = pBookings.length > 0 || pInvoices.length > 0;
  const header = el('div', { style: 'display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap;' },
    el('button', { class: 'ghost', onclick: () => { state.editing.projectId = null; rerender(); } }, '← Back to Projects'),
    el('h2', { style: 'margin:0;' }, `${project.job_number || ''} — ${project.name}`),
    project.archived ? el('span', { class: 'chip' }, 'Archived') : null,
    el('div', { class: 'spacer' }),
    project.archived
      ? el('button', { class: 'ghost', onclick: async () => {
          if (!await unarchiveProject(project)) return;
          rerender();
        }}, 'Unarchive')
      : el('button', { class: 'ghost', onclick: async () => {
          if (!await archiveProject(project, bookings)) return;
          rerender();
        }}, 'Archive'),
    !projectHasDeps
      ? el('button', { class: 'danger', onclick: async () => {
          if (!confirm(`Delete project "${project.name}"?`)) return;
          await del('projects', project.id);
          state.editing.projectId = null;
          rerender();
        }}, 'Delete')
      : null,
    addBookingBtn
  );

  const clientInput = el('input', { value: client?.name || '—', readonly: true });
  if (client) {
    clientInput.classList.add('cell-link');
    clientInput.addEventListener('click', () => {
      state.tab = 'clients';
      state.editing.clientId = client.id;
      rerender();
    });
  }

  const infoCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, 'Project Information'),
    el('div', { class: 'form-grid' },
      el('label', {}, 'Job Number', el('input', { value: project.job_number || '—', readonly: true })),
      el('label', {}, 'Client', clientInput),
      el('label', {}, 'Bookings', el('input', { value: pBookings.length, readonly: true })),
      el('label', {}, 'Invoices', el('input', { value: pInvoices.length, readonly: true })),
      el('label', {}, 'Estimated Total', el('input', { value: fmt(estimated), readonly: true })),
      el('label', {}, 'Invoiced Total', el('input', { value: invoiced > 0 ? fmt(invoiced) : '—', readonly: true })),
      el('label', { class: 'full' }, 'Notes',
        el('textarea', { rows: 3, readonly: true }, project.notes || ''))
    )
  );

  // Aggregate invoiced amounts per booking (ignores void; drafts count)
  const bookingInvoiceTotals = new Map();
  for (const inv of pInvoices) {
    if (!inv.booking_id) continue;
    if (inv.status === 'void') continue;
    const entry = bookingInvoiceTotals.get(inv.booking_id) || { total: 0, invoices: [] };
    entry.total += (inv.total || 0);
    entry.invoices.push(inv);
    bookingInvoiceTotals.set(inv.booking_id, entry);
  }


  const bookingsCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, `Bookings (${pBookings.length})`),
    pBookings.length ? el('table', {},
      el('tr', {}, ...['Artist','Resources','Start','Duration','Status','Estimate','Invoiced','Variance','Deliverables','Action'].map(h => el('th', {}, h))),
      ...pBookings.map(b => {
        const additionalNames = (b.additional_resource_ids || [])
          .map(id => resById[id]?.name)
          .filter(Boolean);
        const additionalLabel = additionalNames.length ? additionalNames.join(', ') : '—';
        const estimate = bookingEstimatedTotal(b);
        const invInfo = bookingInvoiceTotals.get(b.id) || { total: 0, invoices: [] };
        const hasInvoiced = invInfo.invoices.length > 0;
        const isCanceled = b.status === 'canceled';
        const variance = invInfo.total - estimate;
        const hasDraft = invInfo.invoices.some(i => i.status === 'draft');
        const varColor = variance >= 0
          ? 'color:var(--green-core);font-weight:600;'
          : 'color:var(--red-core);font-weight:600;';
        const sortedInvs = [...invInfo.invoices].sort((a, c) =>
          (c.created_at || '').localeCompare(a.created_at || ''));

        return el('tr', {},
          el('td', { class: 'cell-link', onclick: () => openBookingEditModal(b) },
            resById[b.resource_id]?.name || '—'),
          el('td', { title: additionalLabel },
            additionalLabel.length > 30 ? additionalLabel.slice(0, 30) + '…' : additionalLabel),
          el('td', {}, new Date(b.starts_at).toLocaleString()),
          el('td', {}, durationDisplay(b)),
          el('td', {}, bookingStatusLabel(b.status)),
          el('td', {}, fmt(estimate)),
          el('td', {
            title: invInfo.invoices.map(i => `${i.invoice_number} (${i.status}) — ${fmt(i.total)}`).join('\n') || 'No invoices'
          }, hasInvoiced ? fmt(invInfo.total) + (hasDraft ? ' (draft)' : '') : '—'),
          el('td', { style: (hasInvoiced && !isCanceled) ? varColor : 'color:var(--concrete);' },
            (hasInvoiced && !isCanceled)
              ? (variance >= 0 ? '+' : '−') + fmt(Math.abs(variance))
              : '—'),
          el('td', { title: b.deliverables || '' },
            b.deliverables
              ? (b.deliverables.length > 40 ? b.deliverables.slice(0, 40) + '…' : b.deliverables)
              : '—'),
          el('td', {},
            invInfo.invoices.length === 0
              ? el('button', { class: 'sm', onclick: () => billBooking(b) }, 'Bill')
              : el('button', { class: 'sm ghost', onclick: () => {
                  state.tab = 'invoices';
                  state.editing.invoiceId = sortedInvs[0].id;
                  rerender();
                }}, `View (${invInfo.invoices.length})`)
          )
        );
      })
    ) : el('div', { class: 'empty' }, 'No bookings yet for this project. Click "+ Add Booking" to add one.')
  );
  
  const invoicesCard = el('section', {},
    el('h3', { style: 'margin-top:0' }, `Invoices (${pInvoices.length})`),
    pInvoices.length ? el('table', {},
      el('tr', {}, ...['Number','Issued','Due','Total','Status'].map(h => el('th', {}, h))),
      ...pInvoices.map(inv => el('tr', {},
        el('td', { class: 'cell-link', onclick: () => {
          state.tab = 'invoices';
          state.editing.invoiceId = inv.id;
          rerender();
        }}, inv.invoice_number),
        el('td', {}, inv.issue_date || '—'),
        el('td', {}, inv.due_date || '—'),
        el('td', {}, fmt(inv.total)),
        el('td', {}, inv.status)
      ))
    ) : el('div', { class: 'empty' }, 'No invoices yet for this project.')
  );

  app.append(header);
  app.append(infoCard);
  app.append(bookingsCard);
  app.append(invoicesCard);
}