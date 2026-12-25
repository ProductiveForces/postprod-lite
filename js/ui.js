'use strict';

// =========================================================================
// State, DOM helpers, modal
// =========================================================================
const state = {
  tab: 'dashboard',
  editing: {},
  search: { clients: '', projects: '', invoices: '' },
  clientsShowArchived: false,
  projectsShowArchived: false
};
const scheduleView = {
  view: 'week',
  date: new Date().toISOString().slice(0, 10),
  filter: ''
};

const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) { if (v) e.addEventListener(k.slice(2), v); }
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};

function rerender() {
  document.querySelectorAll('#nav button').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === state.tab));
  const app = document.getElementById('app');
  app.innerHTML = '';
  ({ dashboard: renderDashboard, clients: renderClients, resources: renderResources,
     projects: renderProjects, schedule: renderSchedule, rates: renderRates,
     invoices: renderInvoices, settings: renderSettings
  })[state.tab](app);
}

document.getElementById('nav').append(...[
  ['dashboard','Dashboard'],
  ['clients','Clients'],['resources','Resources'],['projects','Projects'],
  ['schedule','Schedule'],['rates','Rate Cards'],['invoices','Invoices'],
  ['settings','Settings']
].map(([tab,label]) =>
  el('button', { 'data-tab': tab, onclick: () => { state.tab = tab; rerender(); } }, label)
));

function openModal(title, buildForm, onSubmit, opts = {}) {
  document.querySelector('.modal-overlay')?.remove();
  const overlay = el('div', { class: 'modal-overlay' });
  const dialog = el('div', { class: 'modal' + (opts.wide ? ' modal-lg' : '') });
  dialog.append(el('h2', {}, title));
  dialog.append(buildForm());
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', escHandler);
  };
  const escHandler = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', escHandler);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  const actions = el('div', { class: 'modal-actions' });
  if (opts.deleteAction) {
    actions.append(el('button', {
      class: 'danger',
      onclick: async () => {
        const ok = await opts.deleteAction.onClick();
        if (ok === false) return;
        close();
        rerender();
      }
    }, opts.deleteAction.label || 'Delete'));
  }
  actions.append(
    el('button', { class: 'ghost', onclick: close }, 'Cancel'),
    el('button', { onclick: async () => {
      const result = await onSubmit();
      if (result === false) return;
      close();
      rerender();
    }}, 'Save')
  );
  dialog.append(actions);
  overlay.append(dialog);
  document.body.append(overlay);
  setTimeout(() => dialog.querySelector('input, textarea, select')?.focus(), 50);
}