// =========================================================================
// 11c. Dashboard
// =========================================================================
async function renderDashboard(app) {
  const [bookings, invoices, invoicePayments, projects, clients, resources] = await Promise.all([
    getAll('bookings'), getAll('invoices'), getAll('invoice_payments'),
    getAll('projects'), getAll('clients'), getAll('resources')
  ]);

  const clientById  = Object.fromEntries(clients.map(c => [c.id, c]));
  const resById     = Object.fromEntries(resources.map(r => [r.id, r]));
  const projectById = Object.fromEntries(projects.map(p => [p.id, p]));

  const invoiceRows = computeInvoiceRows(invoices, invoicePayments);

  const today = new Date();
  const todayYmd = ymdLocal(today);
  const thisMonth = todayYmd.slice(0, 7);
  const in30Days = ymdLocal(addDays(today, 30));
  const todayStart = new Date(todayYmd + 'T00:00:00');

  const thisMonthBookings = bookings.filter(b =>
    ymdLocal(b.starts_at).slice(0, 7) === thisMonth && b.status !== 'canceled');
  const unpaidInvoices = invoiceRows.filter(inv =>
    inv.status === 'issued' || inv.status === 'partially_paid');
  const unpaidTotal = unpaidInvoices.reduce((s, inv) => s + (inv.balance_due || 0), 0);
  const invoicedThisMonth = invoiceRows
    .filter(inv => inv.issue_date && inv.issue_date.slice(0, 7) === thisMonth)
    .reduce((s, inv) => s + (inv.total || 0), 0);

  const kpiStrip = el('section', {},
    el('h2', {}, 'At a Glance'),
    el('div', { class: 'kpi-row' },
      el('div', { class: 'kpi-card kpi-red' },
        el('div', { class: 'kpi-label' }, 'Unpaid Invoices'),
        el('div', { class: 'kpi-value' }, String(unpaidInvoices.length)),
        el('div', { class: 'kpi-sub' }, fmt(unpaidTotal) + ' outstanding')
      ),
      el('div', { class: 'kpi-card kpi-blue' },
        el('div', { class: 'kpi-label' }, 'Bookings This Month'),
        el('div', { class: 'kpi-value' }, String(thisMonthBookings.length))
      ),
      el('div', { class: 'kpi-card kpi-yellow' },
        el('div', { class: 'kpi-label' }, 'Invoiced This Month'),
        el('div', { class: 'kpi-value' }, fmt(invoicedThisMonth))
      )
    )
  );

  const statusCounts = {};
  for (const b of thisMonthBookings) {
    const s = b.status || 'confirmed';
    statusCounts[s] = (statusCounts[s] || 0) + 1;
  }
  const totalHours = thisMonthBookings.reduce((s, b) =>
    s + (Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 3600000, 0);

  const statusBreakdown = BOOKING_STATUSES
    .filter(s => statusCounts[s.value])
    .map(s => `${statusCounts[s.value]} ${s.label}`)
    .join(' · ');

  const todayBookings = bookings
    .filter(b => bookingOverlapsDay(b, today))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

  const bookingsPanel = el('section', {},
    el('h2', {}, `This Month's Bookings (${thisMonthBookings.length})`),
    statusBreakdown
      ? el('div', { class: 'kpi-sub', style: 'margin-bottom:12px;' },
          `${totalHours.toFixed(1)}h total · ${statusBreakdown}`)
      : null,
    el('h3', {}, `Today (${todayBookings.length})`),
    todayBookings.length
      ? el('table', {},
          el('tr', {}, ...['Artist','Project','Start','End','Status'].map(h => el('th', {}, h))),
          ...todayBookings.map(b => el('tr', {},
            el('td', {}, resById[b.resource_id]?.name || '—'),
            el('td', { class: 'cell-link', onclick: () => openBookingEditModal(b) },
              bookingProjectLabel(b, projectById)),
            el('td', {}, fmtTimeShort(b.starts_at)),
            el('td', {}, fmtTimeShort(b.ends_at)),
            el('td', {}, bookingStatusLabel(b.status))
          )))
      : el('div', { class: 'empty' }, 'No bookings today.')
  );

  const unpaidPanel = el('section', {},
    el('h2', {}, `Unpaid Invoices (${unpaidInvoices.length})`),
    unpaidInvoices.length
      ? el('table', {},
          el('tr', {}, ...['Invoice #','Client','Project','Due','Balance','Status'].map(h => el('th', {}, h))),
          ...unpaidInvoices
            .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
            .map(inv => {
              const isOverdue = inv.due_date && inv.due_date < todayYmd;
              return el('tr', {},
                el('td', { class: 'cell-link', onclick: () => {
                  state.tab = 'invoices';
                  state.editing.invoiceId = inv.id;
                  rerender();
                }}, inv.invoice_number),
                el('td', {}, clientById[inv.client_id]?.name || '—'),
                el('td', {}, inv.project_id ? (projectById[inv.project_id]?.name || '—') : '—'),
                el('td', { style: isOverdue ? 'color:var(--red-core);font-weight:600;' : '' },
                  inv.due_date || '—'),
                el('td', {}, fmt(inv.balance_due)),
                el('td', {}, inv.status.replace('_', ' '))
              );
            }))
      : el('div', { class: 'empty' }, 'All invoices paid — nice!')
  );

  const upcoming = invoiceRows.filter(inv => {
    if (inv.status === 'paid' || inv.status === 'draft' || inv.status === 'void') return false;
    if (!inv.due_date) return false;
    return inv.due_date >= todayYmd && inv.due_date <= in30Days;
  }).sort((a, b) => a.due_date.localeCompare(b.due_date));

  const duePanel = el('section', {},
    el('h2', {}, `Upcoming Due Dates (${upcoming.length})`),
    upcoming.length
      ? el('table', {},
          el('tr', {}, ...['Invoice #','Client','Due','Days Out','Balance'].map(h => el('th', {}, h))),
          ...upcoming.map(inv => {
            const daysOut = Math.round((new Date(inv.due_date + 'T00:00:00') - todayStart) / 86400000);
            return el('tr', {},
              el('td', { class: 'cell-link', onclick: () => {
                state.tab = 'invoices';
                state.editing.invoiceId = inv.id;
                rerender();
              }}, inv.invoice_number),
              el('td', {}, clientById[inv.client_id]?.name || '—'),
              el('td', {}, inv.due_date),
              el('td', {}, daysOut === 0 ? 'Today' : `in ${daysOut}d`),
              el('td', {}, fmt(inv.balance_due))
            );
          }))
      : el('div', { class: 'empty' }, 'No invoices due in the next 30 days.')
  );

  app.append(kpiStrip);
  app.append(bookingsPanel);
  app.append(unpaidPanel);
  app.append(duePanel);
}
