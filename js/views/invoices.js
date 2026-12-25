// =========================================================================
// 18. Invoices
// =========================================================================
async function renderInvoices(app) {
  const [rows, clients, cards, items, taxes, projects] = await Promise.all([
    getInvoiceRows(), getAll('clients'),
    getAll('rate_cards'), getAll('rate_items'), getAll('tax_rates'), getAll('projects')
  ]);
  const clientById  = Object.fromEntries(clients.map(c => [c.id, c]));
  const taxById     = Object.fromEntries(taxes.map(t => [t.id, t]));
  const projectById = Object.fromEntries(projects.map(p => [p.id, p]));

  const projectLabelFor = (inv) => {
    if (inv.project_id && projectById[inv.project_id]) {
      const p = projectById[inv.project_id];
      return `${p.job_number} — ${p.name}`;
    }
    if (inv.project_name) return inv.project_name;
    return '—';
  };

  const openInvoiceForm = () => {
    if (!clients.length) {
      alert('Add a client first — invoices belong to clients.');
      state.tab = 'clients'; rerender(); return;
    }
    openModal('New Invoice', () => {
      const form = el('div', { class: 'form-grid' });
      const clientSelect = el('select', { id: 'inv-client' });
      for (const c of clients) clientSelect.append(el('option', { value: c.id }, c.name));

      const projectSelect = el('select', { id: 'inv-project' });
      const refreshProjects = () => {
        const cid = clientSelect.value;
        projectSelect.innerHTML = '';
        projectSelect.append(el('option', { value: '' }, '— none —'));
        for (const p of projects.filter(x => x.client_id === cid)) {
          projectSelect.append(el('option', { value: p.id }, `${p.job_number} — ${p.name}`));
        }
      };
      clientSelect.addEventListener('change', refreshProjects);
      refreshProjects();

      form.append(
        el('label', { class: 'full' }, el('span', {}, 'Client', el('span', { class: 'req' }, '*')),
          clientSelect),
        el('label', { class: 'full' }, 'Project (optional)', projectSelect)
      );
      form.append(el('div', { id: 'inv-err', class: 'err' }));
      return form;
    }, async () => {
      const errBox = document.getElementById('inv-err'); errBox.textContent = '';
      const clientId = document.getElementById('inv-client').value;
      if (!clientId) { errBox.textContent = 'Client is required.'; return false; }
      const inv = {
        id: uuidv7(),
        invoice_number: 'INV-' + new Date().getFullYear() + '-' +
                        String(Date.now() % 1000000).padStart(6, '0'),
        client_id: clientId,
        project_id: document.getElementById('inv-project').value || null,
        status: 'draft',
        issue_date: ymdLocal(new Date()),
        due_date:   ymdLocal(new Date(Date.now() + 30*864e5)),
        currency: 'USD',
        subtotal: 0, discount_type: null, discount_value: null,
        discount_total: 0, tax_total: 0, total: 0,
        notes: '',
        created_at: new Date().toISOString()
      };
      await put('invoices', inv);
      state.editing.invoiceId = inv.id;
    });
  };

  const card = el('section', {},
    el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;' },
      'Invoices',
      el('button', { onclick: openInvoiceForm }, '+ New Invoice')
    )
  );

  if (rows.length === 0) {
    card.append(el('div', { class: 'empty' }, 'No invoices yet. Click "New Invoice" to create one.'));
    app.append(card);
  } else {
    const renderRow = (inv) => el('tr', {},
      el('td', {}, inv.invoice_number),
      el('td', {}, clientById[inv.client_id]?.name || '—'),
      el('td', {}, projectLabelFor(inv)),
      el('td', {}, fmt(inv.total)),
      el('td', {}, fmt(inv.amount_paid)),
      el('td', {}, fmt(inv.balance_due)),
      el('td', {}, el('span', { class: 'chip status-' + inv.status.replace(/_/g,'-') },
        inv.status.replace('_',' '))),
      el('td', {},
        el('button', { class: 'sm ghost', onclick: () => {
          state.editing.invoiceId = inv.id; rerender();
        }}, 'Open'),
        el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
          if (!confirm(`Delete ${inv.invoice_number}?`)) return;
          for (const l of await getAll('invoice_lines'))
            if (l.invoice_id === inv.id) await del('invoice_lines', l.id);
          for (const p of await getAll('invoice_payments'))
            if (p.invoice_id === inv.id) await del('invoice_payments', p.id);
          await del('invoices', inv.id);
          if (state.editing.invoiceId === inv.id) state.editing.invoiceId = null;
          rerender();
        }}, 'Delete'))
    );

    const applyFilter = () => {
      const q = state.search.invoices.trim().toLowerCase();
      if (!q) return rows;
      return rows.filter(inv => {
        const clientName = clientById[inv.client_id]?.name || '';
        const projLabel = projectLabelFor(inv);
        return [inv.invoice_number, clientName, projLabel, inv.status]
          .some(v => (v || '').toLowerCase().includes(q));
      });
    };

    const tbody = el('tbody');
    const searchCount = el('span', { class: 'search-count' });

    const updateTable = () => {
      tbody.innerHTML = '';
      const visible = applyFilter();
      if (visible.length === 0) {
        tbody.append(el('tr', {}, el('td', { colspan: 8,
          class: 'empty-row' },
          `No invoices match "${state.search.invoices}".`)));
      } else {
        for (const inv of visible) tbody.append(renderRow(inv));
      }
      const q = state.search.invoices.trim();
      searchCount.textContent = q ? `${visible.length} of ${rows.length}` : '';
    };

    const searchInput = el('input', {
      type: 'text', class: 'search-input',
      placeholder: 'Search invoices by number, client, project, status…',
      value: state.search.invoices,
      oninput: e => { state.search.invoices = e.target.value; updateTable(); }
    });

    const searchRow = el('div', { class: 'search-row' },
      searchInput,
      el('button', { class: 'sm ghost', onclick: () => {
        state.search.invoices = '';
        searchInput.value = '';
        updateTable();
      }}, 'Clear'),
      searchCount
    );

    updateTable();

    card.append(searchRow);
    card.append(el('table', {},
      el('thead', {}, el('tr', {},
        ...['Number','Client','Project','Total','Paid','Balance','Status','Actions'].map(h => el('th', {}, h)))),
      tbody
    ));
    app.append(card);
  }

  if (state.editing.invoiceId) {
    const inv = await get('invoices', state.editing.invoiceId);
    if (inv) app.append(await renderInvoiceEditor(inv, { clientById, cards, items, taxes, taxById, projectById }));
  }
}

async function renderInvoiceEditor(inv, ctx) {
  const { clientById, cards, items, taxes, taxById, projectById } = ctx;
  const lines = (await getAll('invoice_lines')).filter(l => l.invoice_id === inv.id)
    .sort((a,b) => a.sort_order - b.sort_order);
  const booking = inv.booking_id ? await get('bookings', inv.booking_id) : null;
  const bookingArtist = booking ? await get('resources', booking.resource_id) : null;
  const payments = (await getAll('invoice_payments')).filter(p => p.invoice_id === inv.id)
    .sort((a,b) => (a.paid_at || '').localeCompare(b.paid_at || ''));
  const studio = await getSettings();

  const amount_paid = money(payments.reduce((s,p) => s + p.amount, 0));
  const totals = calculateInvoice(
    lines.map(l => ({
      quantity: l.quantity, unit_rate: l.unit_rate, tax_rate: l.tax_rate,
      discount: l.discount_type ? { type: l.discount_type, value: l.discount_value } : null
    })),
    inv.discount_type ? { type: inv.discount_type, value: inv.discount_value } : null
  );
  const balance_due = money(totals.total - amount_paid);
  let derivedStatus = inv.status;
  if (['issued','partially_paid','paid'].includes(inv.status)) {
    derivedStatus = balance_due <= 0.005 ? 'paid'
                  : amount_paid > 0       ? 'partially_paid'
                  :                         'issued';
  }
  const isDraft = inv.status === 'draft';
  const client  = clientById[inv.client_id];
  const project = inv.project_id ? projectById[inv.project_id] : null;
  const clientCard = cards.find(c => c.client_id === inv.client_id && c.is_active)
                  || cards.find(c => c.is_default && c.is_active);
  const pickableItems = clientCard
    ? items.filter(i => i.rate_card_id === clientCard.id && i.is_active)
        .sort((a,b) => a.sort_order - b.sort_order)
    : [];

  const header = el('div', { class: 'invoice-head' },
    el('h2', {}, `Invoice ${inv.invoice_number}`),
    el('span', { class: 'chip status-' + derivedStatus.replace(/_/g,'-') },
      derivedStatus.replace('_',' ')),
    el('span', { class: 'muted' }, client?.name || ''),
    project ? el('span', { class: 'muted' }, `· ${project.job_number} ${project.name}`) : null,
    booking ? el('span', { class: 'muted' },
      `· For booking: ${new Date(booking.starts_at).toLocaleDateString()} — ${bookingArtist?.name || '—'}`) : null,
    el('div', { class: 'spacer' }),
    isDraft ? el('button', { onclick: async () => {
      if (!lines.length) { alert('Add at least one line before issuing.'); return; }
      if (!confirm('Issue this invoice? Lines and discounts will be locked.')) return;
      inv.status = 'issued';
      inv.issued_at = new Date().toISOString();
      inv.client_snapshot = {
        name:            client?.name            || null,
        billing_email:   client?.billing_email   || null,
        phone:           client?.phone           || null,
        billing_address: client?.billing_address || null
      };
      await put('invoices', inv);
      rerender();
    }}, 'Issue invoice') : null,
    el('button', { class: 'ghost', onclick: () => {
      state.editing.invoiceId = null; rerender();
    }}, 'Close')
  );

  const notesField = el('label', {}, 'Notes', el('input', {
    value: inv.notes || '', style: 'min-width:260px',
    onchange: async e => { inv.notes = e.target.value; await put('invoices', inv); }
  }));
  const dates = isDraft ? el('div', { class: 'row' },
    el('label', {}, 'Issue date', el('input', {
      type: 'date', value: inv.issue_date || '',
      onchange: async e => { inv.issue_date = e.target.value; await put('invoices', inv); }
    })),
    el('label', {}, 'Due date', el('input', {
      type: 'date', value: inv.due_date || '',
      onchange: async e => { inv.due_date = e.target.value; await put('invoices', inv); }
    })),
    notesField
  ) : el('div', { class: 'row' }, notesField);

  const addLine = isDraft ? el('div', {},
    el('h3', {}, 'Add from rate card' + (clientCard ? ` — ${clientCard.name}` : ' (no rate card)')),
    el('div', { class: 'row' },
      el('label', {}, 'Item', el('select', { id: 'add-item' },
        ...pickableItems.map(it =>
          el('option', { value: it.id }, `${it.item_code} — ${it.description} (${fmt(it.unit_rate)}/${it.unit})`)))),
      el('label', {}, 'Qty', el('input', { id: 'add-qty', type: 'number', value: '1', step: '0.01', style: 'width:80px' })),
      el('button', { onclick: async () => {
        const itId = document.getElementById('add-item').value;
        if (!itId) return;
        const it  = pickableItems.find(x => x.id === itId);
        const qty = parseFloat(document.getElementById('add-qty').value) || 1;
        const tax = taxById[it.tax_rate_id]?.rate || 0;
        await put('invoice_lines', {
          id: uuidv7(), invoice_id: inv.id, rate_item_id: it.id,
          description: it.description, unit: it.unit,
          quantity: qty, unit_rate: it.unit_rate,
          discount_type: null, discount_value: null, discount_amount: 0,
          tax_rate: tax, sort_order: lines.length,
          created_at: new Date().toISOString()
        });
        await recalcAndStoreInvoice(inv);
        rerender();
      }}, 'Add line')
    )
  ) : null;

  const lineTable = isDraft ? renderEditableLineTable(inv, lines, totals)
                            : renderReadOnlyLineTable(lines, totals);

  const invDiscount = isDraft ? el('div', {},
    el('h3', {}, 'Invoice-level discount'),
    el('div', { class: 'row' },
      el('label', {}, 'Type',
        el('select', { id: 'inv-disc-type', onchange: async () => {
          const t = document.getElementById('inv-disc-type').value;
          if (!t) { inv.discount_type = null; inv.discount_value = null; }
          else { inv.discount_type = t; inv.discount_value = +document.getElementById('inv-disc-val').value || 0; }
          await put('invoices', inv); await recalcAndStoreInvoice(inv); rerender();
        }},
          el('option', { value: '' }, '— none —'),
          el('option', { value: 'percentage', selected: inv.discount_type === 'percentage' }, 'Percentage'),
          el('option', { value: 'fixed',      selected: inv.discount_type === 'fixed' },      'Fixed')
        )),
      el('label', {}, 'Value',
        el('input', { id: 'inv-disc-val', type: 'number', step: '0.01',
          value: inv.discount_value ?? '',
          onchange: async e => {
            inv.discount_value = parseFloat(e.target.value) || 0;
            await put('invoices', inv);
            await recalcAndStoreInvoice(inv); rerender();
          }
        }))
    )
  ) : null;

  const totalsBlock = el('div', { class: 'totals' },
    el('div', {}, 'Subtotal'),         el('div', {}, fmt(totals.subtotal)),
    totals.line_discount_total > 0 ? el('div', {}, 'Line discounts') : null,
    totals.line_discount_total > 0 ? el('div', {}, '−' + fmt(totals.line_discount_total)) : null,
    totals.invoice_discount > 0 ? el('div', {}, 'Invoice discount') : null,
    totals.invoice_discount > 0 ? el('div', {}, '−' + fmt(totals.invoice_discount)) : null,
    el('div', {}, 'Tax'),              el('div', {}, fmt(totals.tax_total)),
    el('div', { class: 'total-row' }, 'Total'),
    el('div', { class: 'total-row' }, fmt(totals.total)),
    amount_paid > 0 ? el('div', {}, 'Paid') : null,
    amount_paid > 0 ? el('div', {}, '−' + fmt(amount_paid)) : null,
    amount_paid > 0 ? el('div', { class: 'balance-row' }, 'Balance due') : null,
    amount_paid > 0 ? el('div', { class: 'balance-row' }, fmt(balance_due)) : null
  );

  const paymentsSection = !isDraft ? el('div', {},
    el('h3', {}, 'Payments'),
    el('div', { class: 'row' },
      el('label', {}, 'Amount', el('input', { id: 'pay-amt', type: 'number', step: '0.01', style: 'width:100px' })),
      el('label', {}, 'Method', el('select', { id: 'pay-method' },
        ...['bank_transfer','card','cash','cheque','other'].map(m => el('option', { value: m }, m)))),
      el('label', {}, 'Date', el('input', { id: 'pay-date', type: 'date', value: ymdLocal(new Date()) })),
      el('label', {}, 'Reference', el('input', { id: 'pay-ref', placeholder: 'Bank ref' })),
      el('button', { onclick: async () => {
        const amount = parseFloat(document.getElementById('pay-amt').value);
        if (!amount || amount <= 0) { alert('Enter a positive amount.'); return; }
        await put('invoice_payments', {
          id: uuidv7(), invoice_id: inv.id, amount: money(amount),
          currency: inv.currency || 'USD',
          method: document.getElementById('pay-method').value,
          paid_at: document.getElementById('pay-date').value,
          reference: document.getElementById('pay-ref').value.trim() || null,
          created_at: new Date().toISOString()
        });
        rerender();
      }}, 'Record payment')
    ),
    payments.length ? el('table', {},
      el('tr', {}, ...['Date','Method','Reference','Amount','Actions'].map(h => el('th', {}, h))),
      ...payments.map(p => el('tr', {},
        el('td', {}, p.paid_at || '—'),
        el('td', {}, p.method),
        el('td', {}, p.reference || '—'),
        el('td', {}, fmt(p.amount)),
        el('td', {}, el('button', { class: 'sm danger', onclick: async () => {
          if (!confirm('Delete this payment?')) return;
          await del('invoice_payments', p.id); rerender();
        }}, 'Delete'))
      ))
    ) : el('div', { class: 'empty' }, 'No payments recorded yet.')
  ) : el('p', { class: 'muted' }, 'Issue the invoice to record payments.');

  const pdfButton = el('button', { onclick: async () => {
    if (!window.jspdf) { alert('PDF library not loaded.'); return; }
    const pdfInv = { ...inv, amount_paid, balance_due, status: derivedStatus };
    const doc = buildInvoicePDF(pdfInv, client, project, lines, payments, totals, studio);
    doc.save((inv.invoice_number || 'invoice') + '.pdf');
  }}, 'Download PDF');

  const section = el('section', {}, header);
  if (dates) section.append(dates);
  if (addLine) section.append(addLine);
  section.append(el('h3', {}, 'Lines'), lineTable);
  if (invDiscount) section.append(invDiscount);
  section.append(totalsBlock);
  section.append(paymentsSection);
  section.append(el('div', { class: 'row', style: 'margin-top:16px' }, pdfButton));
  return section;
}

function renderEditableLineTable(inv, lines, totals) {
  return el('table', { class: 'line-table' },
    el('tr', {},
      ...['Description','Qty','Unit','Rate','Disc %','Disc $','Tax %','Net','Actions']
        .map(h => el('th', {}, h))
    ),
    ...lines.map((l, idx) => {
      const p = totals.lines[idx];
      return el('tr', {},
        el('td', {}, el('input', {
          value: l.description,
          onchange: async e => { l.description = e.target.value; await put('invoice_lines', l); rerender(); }
        })),
        el('td', {}, el('input', {
          value: l.quantity, type: 'number', step: '0.01', style: 'width:70px',
          onchange: async e => {
            l.quantity = parseFloat(e.target.value) || 0;
            await put('invoice_lines', l);
            await recalcAndStoreInvoice(inv); rerender();
          }
        })),
        el('td', {}, l.unit),
        el('td', {}, el('input', {
          value: l.unit_rate, type: 'number', step: '0.01', style: 'width:90px',
          onchange: async e => {
            l.unit_rate = parseFloat(e.target.value) || 0;
            await put('invoice_lines', l);
            await recalcAndStoreInvoice(inv); rerender();
          }
        })),
        el('td', {}, el('input', {
          value: l.discount_type === 'percentage' ? l.discount_value : '',
          type: 'number', step: '0.01', style: 'width:70px',
          onchange: async e => {
            const v = parseFloat(e.target.value);
            if (isNaN(v) || v === 0) { l.discount_type = null; l.discount_value = null; }
            else { l.discount_type = 'percentage'; l.discount_value = v; }
            await put('invoice_lines', l);
            await recalcAndStoreInvoice(inv); rerender();
          }
        })),
        el('td', {}, el('input', {
          value: l.discount_type === 'fixed' ? l.discount_value : '',
          type: 'number', step: '0.01', style: 'width:70px',
          onchange: async e => {
            const v = parseFloat(e.target.value);
            if (isNaN(v) || v === 0) { l.discount_type = null; l.discount_value = null; }
            else { l.discount_type = 'fixed'; l.discount_value = v; }
            await put('invoice_lines', l);
            await recalcAndStoreInvoice(inv); rerender();
          }
        })),
        el('td', {}, ((l.tax_rate || 0).toFixed(2))),
        el('td', {}, fmt(p.total)),
        el('td', {}, el('button', { class: 'sm danger', onclick: async () => {
          await del('invoice_lines', l.id);
          await recalcAndStoreInvoice(inv); rerender();
        }}, '×'))
      );
    })
  );
}

function renderReadOnlyLineTable(lines, totals) {
  return el('table', {},
    el('tr', {},
      ...['Description','Qty','Unit','Rate','Discount','Tax','Total']
        .map(h => el('th', {}, h))
    ),
    ...lines.map((l, idx) => {
      const p = totals.lines[idx];
      const disc = l.discount_type === 'percentage' ? `−${l.discount_value}%`
                 : l.discount_type === 'fixed'      ? `−${fmt(l.discount_value)}`
                 : '—';
      return el('tr', {},
        el('td', {}, l.description),
        el('td', {}, l.quantity),
        el('td', {}, l.unit),
        el('td', {}, fmt(l.unit_rate)),
        el('td', {}, disc),
        el('td', {}, fmtPct(l.tax_rate)),
        el('td', {}, fmt(p.total))
      );
    })
  );
}

async function recalcAndStoreInvoice(inv, precomputed) {
  const lines = (await getAll('invoice_lines')).filter(l => l.invoice_id === inv.id);
  const totals = precomputed || calculateInvoice(
    lines.map(l => ({
      quantity: l.quantity, unit_rate: l.unit_rate, tax_rate: l.tax_rate,
      discount: l.discount_type ? { type: l.discount_type, value: l.discount_value } : null
    })),
    inv.discount_type ? { type: inv.discount_type, value: inv.discount_value } : null
  );
  inv.subtotal = totals.subtotal;
  inv.discount_total = totals.discount_total;
  inv.tax_total = totals.tax_total;
  inv.total = totals.total;
  await put('invoices', inv);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], p = totals.lines[i];
    if (!p) continue;
    l.line_subtotal   = p.subtotal;
    l.discount_amount = p.discount;
    l.net_amount      = p.net;
    l.tax_amount      = p.tax;
    l.line_total      = p.total;
    await put('invoice_lines', l);
  }
}

// =========================================================================
// Bill a booking — creates a draft invoice from a booking's rate lines
// =========================================================================
async function billBooking(booking) {
  if (!booking.client_id) {
    alert('This booking has no client — cannot create an invoice.');
    return;
  }

  const allInvoices = await getAll('invoices');
  const linked = allInvoices.filter(i => i.booking_id === booking.id && i.status !== 'void');
  const rates = Array.isArray(booking.rates) ? booking.rates : [];
  const hasRates = rates.length > 0 || booking.service_fee > 0;

  let msg = 'Create a draft invoice for this booking?';
  if (linked.length) {
    msg += `\n\n${linked.length} invoice${linked.length === 1 ? '' : 's'} already linked:\n` +
           linked.map(i => `  • ${i.invoice_number} (${i.status}) — ${fmt(i.total)}`).join('\n');
  }
  if (!hasRates) {
    msg += '\n\nThis booking has no rate lines — the invoice will start empty. Add lines manually.';
  }
  if (!confirm(msg)) return;

  const inv = {
    id: uuidv7(),
    invoice_number: 'INV-' + new Date().getFullYear() + '-' +
                    String(Date.now() % 1000000).padStart(6, '0'),
    client_id: booking.client_id,
    project_id: booking.project_id || null,
    booking_id: booking.id,
    status: 'draft',
    issue_date: ymdLocal(new Date()),
    due_date:   ymdLocal(new Date(Date.now() + 30 * 864e5)),
    currency: 'USD',
    subtotal: 0,
    discount_type: booking.discount_type || null,
    discount_value: booking.discount_value || null,
    discount_total: 0, tax_total: 0, total: 0,
    notes: '',
    created_at: new Date().toISOString()
  };

  try {
    await put('invoices', inv);

    let sortOrder = 0;
    for (const r of rates) {
      await put('invoice_lines', {
        id: uuidv7(),
        invoice_id: inv.id,
        rate_item_id: r.rate_item_id || null,
        description: r.description,
        unit: r.unit,
        quantity: r.quantity,
        unit_rate: r.unit_rate,
        discount_type: r.discount_type || null,
        discount_value: r.discount_value || null,
        discount_amount: 0,
        tax_rate: r.tax_rate || 0,
        sort_order: sortOrder++,
        created_at: new Date().toISOString()
      });
    }

    if (booking.service_fee > 0) {
      await put('invoice_lines', {
        id: uuidv7(),
        invoice_id: inv.id,
        rate_item_id: null,
        description: 'Service fee',
        unit: 'fixed',
        quantity: 1,
        unit_rate: booking.service_fee,
        discount_type: null, discount_value: null, discount_amount: 0,
        tax_rate: 0, sort_order: sortOrder++,
        created_at: new Date().toISOString()
      });
    }

    await recalcAndStoreInvoice(inv);

    state.tab = 'invoices';
    state.editing.invoiceId = inv.id;
    rerender();
  } catch (e) {
    console.error('billBooking failed:', e);
    alert('Could not create invoice: ' + e.message);
  }
}
