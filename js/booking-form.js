'use strict';

// =========================================================================
// 15. Booking form (unified — new booking, new project, edit)
// =========================================================================
function openBookingForm(existing, prefill, data, opts = {}) {
  const { forceNewProject = false } = opts;
  const { clients, contacts, resources, roles, cards, rateItems, taxes, projects } = data;
  const artists = resources.filter(r => r.type === 'artist' && r.is_active && r.is_schedulable !== false);
  const clientById = Object.fromEntries(clients.map(c => [c.id, c]));
  const roleById   = Object.fromEntries(roles.map(r => [r.id, r]));
  const taxById    = Object.fromEntries(taxes.map(t => [t.id, t]));

  const isEdit = !!existing;
  const b = existing || {};

  if (!artists.length) {
    alert('Add at least one artist resource first.');
    state.tab = 'resources'; rerender(); return;
  }

  const prefillResourceId = prefill?.resource_id || b.resource_id || '';
  const prefillDate = prefill?.date || null;
  const prefillHour = prefill?.start_hour ?? null;

  let startDefault = b.starts_at ? new Date(b.starts_at) : null;
  const initialDuration = bookingDurationType(b) || 'full';
  const initialQuantity = bookingDurationQuantity(b);
  if (!startDefault && prefillDate) {
    startDefault = new Date(prefillDate + 'T00:00:00');
    startDefault.setHours(prefillHour !== null ? prefillHour : 9, 0, 0, 0);
  }

  let rateLines     = Array.isArray(b.rates) ? b.rates.map(r => ({ ...r })) : [];
  let discountType  = b.discount_type || '';
  let discountValue = b.discount_value || 0;
  let clientIdState = b.client_id || prefill?.client_id || '';
  let projectIdState = forceNewProject ? '' : (b.project_id || prefill?.project_id || '');
  let creatingNewProject = forceNewProject ? true : false;
  let newProjectNameState = '';

  const additionalResourceIds = new Set(
    Array.isArray(b.additional_resource_ids) ? b.additional_resource_ids : []
  );

  // Migrate legacy scalar service fee to a rate line.
  // Runs once per modal-open; idempotent because the save writes service_fee: 0.
  if (b.service_fee > 0) {
    rateLines.push({
      description: 'Service fee',
      unit: 'fixed',
      quantity: 1,
      unit_rate: b.service_fee,
      tax_rate: 0,
      discount_type: null,
      discount_value: null
    });
  }

  const currentStatus = BOOKING_STATUSES.some(s => s.value === b.status)
    ? b.status : 'first_hold';

  const modalTitle = isEdit ? 'Edit Booking'
    : forceNewProject ? 'New Project'
    : 'New Booking';

  openModal(modalTitle, () => {
    const form = el('div');

    const updateEndPreview = () => {
      const startVal = document.getElementById('b-start')?.value;
      const durVal   = document.getElementById('b-duration')?.value;
      const qtyVal   = document.getElementById('b-duration-qty')?.value;
      const preview  = document.getElementById('b-end-preview');
      if (!preview) return;
      const hrs = durationHours(durVal);
      const qty = Math.max(1, parseInt(qtyVal, 10) || 1);
      if (!startVal || !hrs) { preview.value = '—'; return; }
      const end = new Date(startVal);
      end.setDate(end.getDate() + (qty - 1));
      end.setHours(end.getHours() + hrs);
      preview.value = end.toLocaleString();
    };

    // ---- Client ----
    form.append(el('h3', { style: 'margin-top:0' }, 'Client'));
    const clientGrid = el('div', { class: 'form-grid' });
    const clientSelect = el('select', { id: 'b-client', onchange: e => {
      clientIdState = e.target.value;
      if (!forceNewProject) {
        projectIdState = '';
        creatingNewProject = false;
        newProjectNameState = '';
      }
      refreshProjectDropdown();
      updateClientInfo();
      renderRatesSection();
    }},
      el('option', { value: '' }, '— Select client —'),
      ...clients.map(c => el('option', { value: c.id, selected: clientIdState === c.id }, c.name))
    );
    const newClientBtn = el('button', { type: 'button', class: 'sm ghost', onclick: () => {
      const fields = document.getElementById('b-new-client-fields');
      fields.style.display = fields.style.display === 'none' ? 'block' : 'none';
    }}, '+ New client');
    clientGrid.append(
      el('label', { class: 'full' }, el('span', {}, 'Client', el('span', { class: 'req' }, '*')),
        el('div', { style: 'display:flex;gap:6px;' }, clientSelect, newClientBtn)),
      el('label', {}, 'Contact', el('select', { id: 'b-contact' })),
      el('label', {}, 'Phone',   el('input', { id: 'b-phone', readonly: true, placeholder: '—' })),
      el('label', { class: 'full' }, 'Email',
        el('input', { id: 'b-email', readonly: true, placeholder: '—' })),
      el('label', { class: 'full' }, 'Billing Address',
        el('textarea', { id: 'b-address', readonly: true, rows: 2, placeholder: '—' }))
    );
    form.append(clientGrid);

    // Inline new client
    const newClientFields = el('div', {
      id: 'b-new-client-fields', class: 'form-grid panel-tint',
      style: 'display:none;margin-top:8px;'
    });
    newClientFields.append(
      el('label', { class: 'full' }, el('span', {}, 'Company Name', el('span', { class: 'req' }, '*')),
        el('input', { id: 'b-nc-company', placeholder: 'Acme Post' })),
      el('label', {}, 'Contact Name', el('input', { id: 'b-nc-contact', placeholder: 'Jane Doe' })),
      el('label', {}, 'Email', el('input', { id: 'b-nc-email', type: 'email', placeholder: 'jane@acme.com' })),
      el('label', {}, 'Phone', el('input', { id: 'b-nc-phone', type: 'tel', placeholder: '(555) 123-4567',
        onblur: e => {
          const p = normalizePhoneUS(e.target.value);
          if (p.valid && e.target.value.trim()) e.target.value = p.display;
        }})),
      el('label', {}, 'Default Rate (for Quotes)',
        el('div', { class: 'input-prefix' }, el('span', {}, '$'),
          el('input', { id: 'b-nc-rate', type: 'number', step: '0.01', min: '0', placeholder: '95.00' }))),
      el('label', { class: 'full' }, 'Billing Address',
        el('textarea', { id: 'b-nc-address', rows: 3,
          placeholder: '123 Main St\nSuite 200\nNew York, NY 10001' })),
      el('label', { class: 'full' }, 'Notes',
        el('textarea', { id: 'b-nc-notes', rows: 2 })),
      el('div', { class: 'full', style: 'text-align:right;' },
        el('button', { type: 'button', class: 'ghost', onclick: () => {
          newClientFields.style.display = 'none';
        }}, 'Cancel'),
        el('button', { type: 'button', style: 'margin-left:6px;', onclick: async () => {
          const company = document.getElementById('b-nc-company').value.trim();
          if (!company) { alert('Company name is required.'); return; }
          const email    = document.getElementById('b-nc-email').value.trim();
          const phoneRaw = document.getElementById('b-nc-phone').value.trim();
          const rateRaw  = document.getElementById('b-nc-rate').value;
          let phoneDisplay = '', phoneE164 = '';
          if (phoneRaw) {
            const p = normalizePhoneUS(phoneRaw);
            if (!p.valid) { alert('Phone is invalid.'); return; }
            phoneDisplay = p.display; phoneE164 = p.e164;
          }
          const newClient = {
            id: uuidv7(), name: company,
            billing_email: email || null,
            phone: phoneDisplay || null,
            phone_e164: phoneE164 || null,
            billing_address: document.getElementById('b-nc-address').value.trim() || null,
            default_rate: rateRaw !== '' ? money(parseFloat(rateRaw)) : null,
            notes: document.getElementById('b-nc-notes').value.trim() || null,
            currency: 'USD', payment_terms_days: 30, status: 'active',
            created_at: new Date().toISOString()
          };
          await put('clients', newClient);
          const contactNm = document.getElementById('b-nc-contact').value.trim();
          if (contactNm) {
            await put('client_contacts', {
              id: uuidv7(), client_id: newClient.id, name: contactNm,
              email: null, phone: null, role: null,
              is_primary: true, created_at: new Date().toISOString()
            });
          }
          clients.push(newClient);
          clientById[newClient.id] = newClient;
          const freshContacts = await getAll('client_contacts');
          contacts.length = 0;
          contacts.push(...freshContacts);
          clientSelect.innerHTML = '';
          clientSelect.append(el('option', { value: '' }, '— Select client —'));
          for (const c of clients) {
            clientSelect.append(el('option', { value: c.id, selected: c.id === newClient.id }, c.name));
          }
          clientSelect.value = newClient.id;
          clientIdState = newClient.id;
          newClientFields.style.display = 'none';
          updateClientInfo();
          refreshProjectDropdown();
          renderRatesSection();
        }}, 'Save Client'))
    );
    form.append(newClientFields);

    // ---- Project ----
    form.append(el('h3', {}, 'Project'));
    const projectGrid = el('div', { class: 'form-grid' });

    if (forceNewProject) {
      projectGrid.append(
        el('div', { id: 'b-new-project-name-row', class: 'full' },
          el('label', {}, el('span', {}, 'Project Name', el('span', { class: 'req' }, '*')),
            el('input', { id: 'b-new-project-name', placeholder: 'Acme Q1 Campaign',
              oninput: e => { newProjectNameState = e.target.value; } }))
        )
      );
    } else {
      const projectSelect = el('select', { id: 'b-project-select', onchange: e => {
        const v = e.target.value;
        if (v === '__NEW__') {
          creatingNewProject = true;
          projectIdState = '';
          document.getElementById('b-new-project-name-row').style.display = 'block';
        } else {
          creatingNewProject = false;
          projectIdState = v;
          document.getElementById('b-new-project-name-row').style.display = 'none';
        }
      }});
      const newProjectNameRow = el('div', {
        id: 'b-new-project-name-row', class: 'full',
        style: 'display:none;margin-top:6px;'
      },
        el('label', {}, el('span', {}, 'New Project Name', el('span', { class: 'req' }, '*')),
          el('input', { id: 'b-new-project-name', placeholder: 'Acme Q1 Campaign',
            oninput: e => { newProjectNameState = e.target.value; } }))
      );
      projectGrid.append(
        el('label', { class: 'full' }, el('span', {}, 'Project', el('span', { class: 'req' }, '*')),
          projectSelect),
        newProjectNameRow
      );
    }

    projectGrid.append(
      el('label', {}, el('span', {}, 'Artist', el('span', { class: 'req' }, '*')),
        el('select', { id: 'b-artist' },
          ...artists.map(r => el('option', { value: r.id, selected: prefillResourceId === r.id },
            `${r.name}${r.role_id && roleById[r.role_id] ? ' — ' + roleById[r.role_id].name : ''}`)))),
      el('label', {}, 'Status',
        el('select', { id: 'b-status' },
          ...BOOKING_STATUSES.map(s => el('option', { value: s.value, selected: currentStatus === s.value }, s.label)))),
      el('label', {}, el('span', {}, 'Start', el('span', { class: 'req' }, '*')),
        el('input', { id: 'b-start', type: 'datetime-local',
          value: toLocalInput(startDefault),
          oninput: () => updateEndPreview() })),
      el('label', {}, el('span', {}, 'Duration', el('span', { class: 'req' }, '*')),
        el('select', { id: 'b-duration', onchange: () => updateEndPreview() },
          ...DURATION_TYPES.map(d =>
            el('option', { value: d.value, selected: initialDuration === d.value }, d.label)))),
      el('label', {}, 'Days',
        el('input', { id: 'b-duration-qty', type: 'number', min: 1, step: 1,
          value: initialQuantity, oninput: () => updateEndPreview() })),
      el('label', {}, 'Ends',
        el('input', { id: 'b-end-preview', readonly: true, placeholder: '—' })),
      el('label', { class: 'full' }, 'Deliverables',
        el('textarea', { id: 'b-deliverables', rows: 3,
          placeholder: 'e.g. 1× 30s spot, 3× social cuts, 1× master' }, b.deliverables || ''))
    );
    form.append(projectGrid);

    // ---- Additional Resources ----
    const nonArtistResources = resources.filter(r =>
      r.type !== 'artist' && r.is_active !== false
    );

    if (nonArtistResources.length) {
      form.append(el('h3', {}, 'Additional Resources'));

      const byType = {};
      for (const r of nonArtistResources) {
        (byType[r.type] = byType[r.type] || []).push(r);
      }

      const container = el('div', { style: 'display:flex;gap:20px;flex-wrap:wrap;' });
      for (const [type, list] of Object.entries(byType)) {
        const group = el('div', { style: 'min-width:160px;' });
        group.append(el('div', {
          style: 'font-size:11px;text-transform:uppercase;color:#6b7280;' +
                 'letter-spacing:0.5px;margin-bottom:4px;'
        }, type));
        for (const r of list) {
          group.append(el('label', {
            style: 'display:flex;flex-direction:row;align-items:center;' +
                   'gap:6px;font-size:13px;cursor:pointer;padding:2px 0;user-select:none;'
          },
            el('input', {
              type: 'checkbox',
              value: r.id,
              checked: additionalResourceIds.has(r.id),
              onchange: e => {
                if (e.target.checked) additionalResourceIds.add(r.id);
                else additionalResourceIds.delete(r.id);
              }
            }),
            r.name
          ));
        }
        container.append(group);
      }
      form.append(container);
    }

    // ---- Rates ----
    form.append(el('h3', {}, 'Rates'));
    form.append(el('div', { id: 'b-rates-section' }));

    // ---- Notes ----
    form.append(el('h3', {}, 'Notes'));
    form.append(el('textarea', { id: 'b-notes', rows: 2, style: 'width:100%;' }, b.notes || ''));

    form.append(el('div', { id: 'b-err', class: 'err' }));

    // ---- Closures ----
    const refreshProjectDropdown = () => {
      const sel = document.getElementById('b-project-select');
      if (!sel) return;
      const filtered = projects.filter(p => p.client_id === clientIdState &&
      (!p.archived || p.id === projectIdState));
      sel.innerHTML = '';
      sel.append(el('option', { value: '' }, '— Select project —'));
      for (const p of filtered) {
        sel.append(el('option', { value: p.id, selected: projectIdState === p.id },
          `${p.job_number} — ${p.name}`));
      }
      sel.append(el('option', { value: '__NEW__', selected: creatingNewProject }, '+ New Project…'));
      const nameRow = document.getElementById('b-new-project-name-row');
      if (nameRow) nameRow.style.display = creatingNewProject ? 'block' : 'none';
    };

    const updateClientInfo = () => {
      const client = clientById[clientIdState];
      const contactSel = document.getElementById('b-contact');
      const phoneInput = document.getElementById('b-phone');
      const emailInput = document.getElementById('b-email');
      const addressInput = document.getElementById('b-address');
      if (!contactSel) return;
      contactSel.innerHTML = '';
      contactSel.append(el('option', { value: '' }, '—'));
      if (client) {
        const clientContacts = contacts.filter(c => c.client_id === client.id);
        for (const ct of clientContacts) {
          contactSel.append(el('option', {
            value: ct.id, selected: ct.is_primary || b.contact_id === ct.id
          }, ct.name + (ct.is_primary ? ' (primary)' : '')));
        }
      }
      if (phoneInput) phoneInput.value = client?.phone || '';
      if (emailInput) emailInput.value = client?.billing_email || '';
      if (addressInput) addressInput.value = client?.billing_address || '';
    };

    const computeBookingTotals = () => {
      const lines = rateLines.map(l => ({
        quantity: l.quantity, unit_rate: l.unit_rate,
        tax_rate: l.tax_rate || 0,
        discount: l.discount_type ? { type: l.discount_type, value: l.discount_value } : null
      }));
      return calculateInvoice(lines, discountType ? { type: discountType, value: discountValue } : null);
    };

    const buildTotalsRows = (totals) => {
      const rows = [];
      rows.push(el('div', {}, 'Subtotal'), el('div', {}, fmt(totals.subtotal)));
      if (totals.line_discount_total > 0)
        rows.push(el('div', {}, 'Line discounts'), el('div', {}, '−' + fmt(totals.line_discount_total)));
      if (totals.invoice_discount > 0)
        rows.push(el('div', {}, 'Booking discount'), el('div', {}, '−' + fmt(totals.invoice_discount)));
      rows.push(el('div', {}, 'Tax'), el('div', {}, fmt(totals.tax_total)));
      rows.push(el('div', { class: 'total-row' }, 'Estimated total'),
                el('div', { class: 'total-row' }, fmt(totals.total)));
      return rows;
    };

    const updateTotalsOnly = () => {
      const totals = computeBookingTotals();
      rateLines.forEach((line, idx) => {
        const cell = document.getElementById(`rate-total-${idx}`);
        if (cell && totals.lines[idx]) cell.textContent = fmt(totals.lines[idx].total);
      });
      const totalsEl = document.getElementById('booking-totals');
      if (totalsEl) { totalsEl.innerHTML = ''; totalsEl.append(...buildTotalsRows(totals)); }
    };

    const getRateItemsForClient = (clientId) => {
      const regularCard = cards.find(c => c.client_id === clientId && c.is_active && !c.is_service_fee_card)
                       || cards.find(c => c.is_default && c.is_active && !c.is_service_fee_card);
      const serviceCard = cards.find(c => c.client_id === clientId && c.is_active && c.is_service_fee_card)
                       || cards.find(c => c.is_default && c.is_active && c.is_service_fee_card);

      const itemsFor = (card) => {
        if (!card) return [];
        return rateItems.filter(i => i.rate_card_id === card.id && i.is_active)
          .sort((a, b) => a.sort_order - b.sort_order);
      };

      return {
        regular: itemsFor(regularCard),
        serviceFees: itemsFor(serviceCard)
      };
    };

    const renderRatesSection = () => {
      const container = document.getElementById('b-rates-section');
      if (!container) return;
      container.innerHTML = '';
      const { regular: rateItemsForClient, serviceFees: serviceFeeItems } =
        getRateItemsForClient(clientIdState);

      if (rateLines.length) {
        container.append(el('table', { class: 'line-table', style: 'margin-bottom:8px;' },
          el('tr', {}, ...['Description','Qty','Rate','Disc %','Disc $','Total',''].map(h => el('th', {}, h))),
          ...rateLines.map((line, idx) => el('tr', {},
            el('td', {}, el('input', { value: line.description || '', oninput: e => { rateLines[idx].description = e.target.value; } })),
            el('td', {}, el('input', { value: line.quantity, type: 'number', step: '0.01', style: 'width:60px',
              oninput: e => { rateLines[idx].quantity = parseFloat(e.target.value) || 0; updateTotalsOnly(); } })),
            el('td', {}, el('input', { value: line.unit_rate, type: 'number', step: '0.01', style: 'width:80px',
              oninput: e => { rateLines[idx].unit_rate = parseFloat(e.target.value) || 0; updateTotalsOnly(); } })),
            el('td', {}, el('input', {
              value: line.discount_type === 'percentage' ? line.discount_value : '',
              type: 'number', step: '0.01', style: 'width:60px',
              oninput: e => {
                const v = parseFloat(e.target.value);
                if (isNaN(v) || v === 0) { rateLines[idx].discount_type = null; rateLines[idx].discount_value = null; }
                else { rateLines[idx].discount_type = 'percentage'; rateLines[idx].discount_value = v; }
                updateTotalsOnly();
              }
            })),
            el('td', {}, el('input', {
              value: line.discount_type === 'fixed' ? line.discount_value : '',
              type: 'number', step: '0.01', style: 'width:60px',
              oninput: e => {
                const v = parseFloat(e.target.value);
                if (isNaN(v) || v === 0) { rateLines[idx].discount_type = null; rateLines[idx].discount_value = null; }
                else { rateLines[idx].discount_type = 'fixed'; rateLines[idx].discount_value = v; }
                updateTotalsOnly();
              }
            })),
            el('td', { id: `rate-total-${idx}` }, '—'),
            el('td', {}, el('button', { type: 'button', class: 'sm danger', onclick: () => {
              rateLines.splice(idx, 1); renderRatesSection();
            }}, '×'))
          ))
        ));
      } else {
        container.append(el('div', { class: 'muted', style: 'margin-bottom:8px;' },
          clientIdState ? 'No rate lines yet.' : 'Select a client to see their rate card.'));
      }

      if (rateItemsForClient.length) {
        container.append(el('div', { class: 'row' },
          el('label', {}, 'Add from rate card',
            el('select', { id: 'b-add-item' },
              ...rateItemsForClient.map(it =>
                el('option', { value: it.id }, `${it.item_code} — ${it.description} (${fmt(it.unit_rate)}/${it.unit})`)))),
          el('button', { type: 'button', class: 'sm', style: 'margin-left:auto;', onclick: () => {
            const itId = document.getElementById('b-add-item').value;
            const it = rateItemsForClient.find(x => x.id === itId);
            if (!it) return;
            const durType = document.getElementById('b-duration')?.value || 'half';
            const durHrs  = durationHours(durType);
            const durQty  = parseInt(document.getElementById('b-duration-qty')?.value, 10) || 1;
            const totalHours = (durHrs || 0) * durQty;
            let defaultQty = 1;
            if (it.unit === 'hour' && totalHours)      defaultQty = totalHours;
            else if (it.unit === 'day' && totalHours)  defaultQty = totalHours / 8;
            rateLines.push({
              rate_item_id: it.id, description: it.description, unit: it.unit,
              quantity: defaultQty, unit_rate: it.unit_rate,
              tax_rate: taxById[it.tax_rate_id]?.rate || 0,
              discount_type: null, discount_value: null
            });
            renderRatesSection();
          }}, 'Add line')
        ));
      }

      if (serviceFeeItems.length) {
        container.append(el('div', { class: 'row', style: 'margin-top:8px;' },
          el('label', {}, 'Add service fee',
            el('select', { id: 'b-add-service-fee' },
              ...serviceFeeItems.map(it =>
                el('option', { value: it.id },
                  `${it.item_code} — ${it.description} (${fmt(it.unit_rate)}/${it.unit})`)))),
          el('button', { type: 'button', class: 'sm', style: 'margin-left:auto;', onclick: () => {
            const itId = document.getElementById('b-add-service-fee').value;
            const it = serviceFeeItems.find(x => x.id === itId);
            if (!it) return;
            rateLines.push({
              rate_item_id: it.id, description: it.description, unit: it.unit,
              quantity: 1, unit_rate: it.unit_rate,
              tax_rate: taxById[it.tax_rate_id]?.rate || 0,
              discount_type: null, discount_value: null
            });
            renderRatesSection();
          }}, 'Add line')
        ));
      }

      if (!rateItemsForClient.length && !serviceFeeItems.length && clientIdState) {
        container.append(el('div', { class: 'muted', style: 'margin-top:8px;' },
          'No active rate card items for this client.'));
      }

      container.append(el('div', { class: 'row', style: 'justify-content:flex-end;' },
        el('label', {}, 'Booking discount type',
          el('select', { onchange: e => {
            discountType = e.target.value;
            if (!discountType) discountValue = 0;
            renderRatesSection();
          }},
            el('option', { value: '', selected: !discountType }, '— none —'),
            el('option', { value: 'percentage', selected: discountType === 'percentage' }, 'Percentage'),
            el('option', { value: 'fixed',      selected: discountType === 'fixed' },      'Fixed')
          )),
        discountType ? el('label', {}, 'Value',
          el('input', { type: 'number', step: '0.01', min: '0', value: discountValue,
            oninput: e => { discountValue = parseFloat(e.target.value) || 0; updateTotalsOnly(); } })) : null
      ));

      const totals = computeBookingTotals();
      container.append(el('div', { id: 'booking-totals', class: 'totals' }, ...buildTotalsRows(totals)));
    };

    setTimeout(() => {
      updateClientInfo();
      refreshProjectDropdown();
      renderRatesSection();
      updateEndPreview();
    }, 0);
    return form;
  }, async () => {
    const errBox = document.getElementById('b-err'); errBox.textContent = '';
    if (!clientIdState) { errBox.textContent = 'Client is required.'; return false; }

    const isNewProject = forceNewProject || creatingNewProject;
    if (isNewProject) {
      if (!newProjectNameState.trim()) { errBox.textContent = 'Project name is required.'; return false; }
    } else if (!projectIdState) {
      errBox.textContent = 'Project is required.'; return false;
    }

    const artistId = document.getElementById('b-artist').value;
    if (!artistId) { errBox.textContent = 'Artist is required.'; return false; }
    const start = document.getElementById('b-start').value;
    const durationType = document.getElementById('b-duration').value;
    const durationQtyRaw = parseInt(document.getElementById('b-duration-qty').value, 10);
    const durationQuantity = Number.isFinite(durationQtyRaw) && durationQtyRaw >= 1 ? durationQtyRaw : 1;
    if (!start) { errBox.textContent = 'Pick a start time.'; return false; }
    const hrs = durationHours(durationType);
    if (!hrs) { errBox.textContent = 'Pick a duration.'; return false; }
    const endDate = new Date(start);
    endDate.setDate(endDate.getDate() + (durationQuantity - 1));
    endDate.setHours(endDate.getHours() + hrs);
    const endIso = endDate.toISOString();

    let finalProjectId = projectIdState;
    if (isNewProject) {
      try {
        const created = await put('projects', {
          client_id: clientIdState,
          name: newProjectNameState.trim(),
          job_number: ''
        });
        finalProjectId = created.id;
      } catch (e) {
        errBox.textContent = 'Could not create project: ' + e.message;
        return false;
      }
    }

    try {
      await createBooking({
        ...b,
        client_id: clientIdState,
        contact_id: document.getElementById('b-contact').value || null,
        project_id: finalProjectId,
        resource_id: artistId,
        duration_type: durationType,
        duration_quantity: durationQuantity,
        starts_at: new Date(start).toISOString(),
        ends_at:   endIso,
        status:    document.getElementById('b-status').value,
        rates:     rateLines,
        service_fee: 0,
        discount_type: discountType || null,
        discount_value: discountType ? money(discountValue) : null,
        additional_resource_ids: [...additionalResourceIds],
        deliverables: document.getElementById('b-deliverables').value.trim() || null,
        notes: document.getElementById('b-notes').value.trim()
      });

      // Fire-and-forget calendar publish
      publishAllFeeds().catch(e => console.error('Calendar publish failed:', e));
    } catch (e) {
      errBox.textContent = e.message; return false;
    }
    }, {
    wide: true,
    deleteAction: isEdit ? {
      label: 'Delete',
      onClick: async () => {
        const invoices = await getAll('invoices');
        const linked = invoices.filter(i => i.booking_id === b.id);
        const extra = linked.length
          ? `\n\n${linked.length} invoice${linked.length === 1 ? '' : 's'} will lose their booking link (the invoices themselves are kept).`
          : '';
        if (!confirm(`Delete this booking?${extra}`)) return false;
        try {
          await del('bookings', b.id);
          return true;
        } catch (e) {
          alert('Delete failed: ' + e.message);
          return false;
        }
      }
    } : undefined
  });
}

// =========================================================================
// 15b. Open booking edit modal
// =========================================================================
async function openBookingEditModal(booking) {
  const [bookingsAll, clientsAll, contactsAll, resourcesAll, rolesAll, cardsAll, rateItemsAll, taxesAll, projectsAll] = await Promise.all([
    getAll('bookings'), getAll('clients'), getAll('client_contacts'),
    getAll('resources'), getAll('resource_roles'), getAll('rate_cards'),
    getAll('rate_items'), getAll('tax_rates'), getAll('projects')
  ]);
  openBookingForm(booking, null, {
    bookings: bookingsAll, clients: clientsAll, contacts: contactsAll,
    resources: resourcesAll, roles: rolesAll, cards: cardsAll,
    rateItems: rateItemsAll, taxes: taxesAll, projects: projectsAll
  });
}