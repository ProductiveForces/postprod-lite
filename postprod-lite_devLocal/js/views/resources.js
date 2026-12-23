// =========================================================================
// 13. Resources
// =========================================================================
async function renderResources(app) {
  const [resources, roles] = await Promise.all([getAll('resources'), getAll('resource_roles')]);
  const roleById = Object.fromEntries(roles.map(r => [r.id, r]));

  const openResourceForm = (existing) => {
    const isEdit = !!existing;
    const r = existing || {};
    const currentRoleId = r.role_id || '';

    openModal(isEdit ? 'Edit Resource' : 'New Resource', () => {
      const form = el('div', { class: 'form-grid' });
      form.append(
        el('label', {}, 'Type',
          el('select', { id: 'r-type' },
            ...['artist','room','equipment','license'].map(t =>
              el('option', { value: t, selected: r.type === t }, t)))),
        el('label', {}, 'Name',
          el('input', { id: 'r-name', value: r.name || '', placeholder: 'Jane Doe' })),
        el('label', {}, 'Role',
          el('select', { id: 'r-role' },
            el('option', { value: '' }, '—'),
            ...roles.map(ro => el('option', { value: ro.id, selected: currentRoleId === ro.id }, ro.name))),
          el('div', { class: 'form-help' }, 'Only used when type = artist.')),
        el('label', {}, 'Role label (optional)',
          el('input', { id: 'r-label', value: r.role_label || '', placeholder: 'Senior Colorist' })),
        el('label', {}, 'Active',
          el('select', { id: 'r-active' },
            el('option', { value: 'true',  selected: r.is_active !== false }, 'yes'),
            el('option', { value: 'false', selected: r.is_active === false }, 'no'))),
        el('label', {}, 'Schedulable',
          el('select', { id: 'r-schedulable' },
            el('option', { value: 'true',  selected: r.is_schedulable !== false }, 'yes'),
            el('option', { value: 'false', selected: r.is_schedulable === false }, 'no')))
      );
      form.append(el('div', { id: 'r-err', class: 'err' }));
      return form;
    }, async () => {
      const errBox = document.getElementById('r-err'); errBox.textContent = '';
      const name = document.getElementById('r-name').value.trim();
      if (!name) { errBox.textContent = 'Name is required.'; return false; }
      const type = document.getElementById('r-type').value;
      const roleId = type === 'artist' ? (document.getElementById('r-role').value || null) : null;
      await put('resources', {
        ...r, id: r.id || uuidv7(),
        type, name, role_id: roleId,
        role_label: document.getElementById('r-label').value.trim() || null,
        is_active: document.getElementById('r-active').value === 'true',
        is_schedulable: document.getElementById('r-schedulable').value === 'true',
        created_at: r.created_at || new Date().toISOString()
      });
    });
  };

  const card = el('section', {},
    el('h2', { style: 'display:flex;align-items:center;justify-content:space-between;' },
      'Resources',
      el('button', { onclick: () => openResourceForm(null) }, '+ New Resource')
    ),
    resources.length ? el('table', {},
      el('tr', {}, ...['Type','Name','Role','Active','Actions'].map(h => el('th', {}, h))),
      ...resources.map(r => el('tr', {},
        el('td', {}, el('span', { class: 'chip ' + r.type }, r.type)),
        el('td', {}, r.name),
        el('td', {}, r.role_label || (r.role_id && roleById[r.role_id]?.name) || '—'),
        el('td', {}, r.is_active ? 'yes' : 'no'),
        el('td', {},
          el('button', { class: 'sm ghost', onclick: () => openResourceForm(r) }, 'Edit'),
          el('button', { class: 'sm danger', style: 'margin-left:4px', onclick: async () => {
            if (!confirm(`Delete "${r.name}"?`)) return;
            await del('resources', r.id); rerender();
          }}, 'Delete'))
      ))
    ) : el('div', { class: 'empty' }, 'No resources yet. Click "New Resource" to add one.')
  );
  app.append(card);
}
