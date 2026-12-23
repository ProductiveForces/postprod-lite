// =========================================================================
// 16. Schedule view
// =========================================================================
async function renderSchedule(app) {
  const [bookings, clients, contacts, resources, roles, cards, rateItems, taxes, projects] = await Promise.all([
    getAll('bookings'), getAll('clients'), getAll('client_contacts'),
    getAll('resources'), getAll('resource_roles'), getAll('rate_cards'),
    getAll('rate_items'), getAll('tax_rates'), getAll('projects')
  ]);

  const allArtists = resources.filter(r => r.type === 'artist' && r.is_active && r.is_schedulable !== false);
  const clientById  = Object.fromEntries(clients.map(c => [c.id, c]));
  const resById     = Object.fromEntries(resources.map(r => [r.id, r]));
  const projectById = Object.fromEntries(projects.map(p => [p.id, p]));

  const data = { bookings, clients, contacts, resources, roles, cards, rateItems, taxes, projects };

  const visibleArtists = scheduleView.filter
    ? allArtists.filter(a => a.id === scheduleView.filter)
    : allArtists;
  const visibleBookings = scheduleView.filter
    ? bookings.filter(b => b.resource_id === scheduleView.filter)
    : bookings;

  const currentDate = new Date(scheduleView.date + 'T00:00:00');

  const dateDisplay = scheduleView.view === 'day'
    ? currentDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    : scheduleView.view === 'week'
      ? weekRangeLabel(startOfWeekMonday(currentDate))
      : currentDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });

  const navDate = (delta, mode) => {
    if (mode === 'month') {
      const d = new Date(currentDate);
      d.setMonth(d.getMonth() + delta);
      scheduleView.date = ymdLocal(d);
    } else {
      const d = addDays(currentDate, delta);
      scheduleView.date = ymdLocal(d);
    }
    rerender();
  };

  const step = scheduleView.view === 'day' ? 1 : scheduleView.view === 'week' ? 7 : 0;
  const stepMode = scheduleView.view === 'month' ? 'month' : 'day';

  const toolbar = el('div', { class: 'sched-toolbar' },
    el('div', { class: 'sched-view-toggle' },
      ...['day','week','month'].map(v =>
        el('button', { class: scheduleView.view === v ? 'active' : '', onclick: () => {
          scheduleView.view = v; rerender();
        }}, v[0].toUpperCase() + v.slice(1)))),
    el('div', { class: 'sched-nav' },
      el('button', { class: 'sm ghost', onclick: () => navDate(-step || -1, stepMode) }, '←'),
      el('span', { class: 'sched-date-display' }, dateDisplay),
      el('button', { class: 'sm ghost', onclick: () => navDate(step || 1, stepMode) }, '→'),
      el('button', { class: 'sm ghost', onclick: () => {
        scheduleView.date = ymdLocal(new Date()); rerender();
      }}, 'Today')),
    el('div', { style: 'flex:1' }),
    el('select', { onchange: e => { scheduleView.filter = e.target.value; rerender(); } },
      el('option', { value: '' }, 'All artists'),
      ...allArtists.map(a => el('option', { value: a.id, selected: scheduleView.filter === a.id }, a.name))),
    el('button', { onclick: () => openBookingForm(null, null, data) }, '+ New Booking')
  );

  const ctx = {
    currentDate, artists: visibleArtists, bookings: visibleBookings,
    openBookingForm: (existing, prefill) => openBookingForm(existing, prefill, data),
    clientById, resById, projectById
  };

  let viewEl;
  if (scheduleView.view === 'day')        viewEl = renderDayView(ctx);
  else if (scheduleView.view === 'week')  viewEl = renderWeekView(ctx);
  else                                    viewEl = renderMonthView(ctx);

  app.append(el('section', {}, toolbar, viewEl));
}

function renderWeekView(ctx) {
  const { currentDate, artists, bookings, openBookingForm, projectById } = ctx;
  const weekStart = startOfWeekMonday(currentDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const today = new Date();

  if (!artists.length) return el('div', { class: 'empty' }, 'No artists to show.');

  const table = el('table', { class: 'week-grid' });
  table.append(el('thead', {},
    el('tr', {},
      el('th', { style: 'width:120px;text-align:left;' }, 'Artist'),
      ...days.map(d => el('th', {
        class: 'week-day' + (isSameDay(d, today) ? ' week-today' : ''),
        onclick: () => {
          scheduleView.date = ymdLocal(d);
          scheduleView.view = 'day';
          rerender();
        }
      }, fmtDayShort(d)))
    )
  ));

  const tbody = el('tbody', {});
  for (const artist of artists) {
    const row = el('tr', {});
    row.append(el('td', { class: 'week-resource' }, artist.name));
    for (const day of days) {
      const dayBookings = bookings.filter(b =>
        b.resource_id === artist.id && bookingOverlapsDay(b, day)
      ).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

      const cell = el('td', {
        class: 'week-cell',
        onclick: e => {
          if (e.target !== cell) return;
          openBookingForm(null, {
            resource_id: artist.id,
            date: ymdLocal(day),
            start_hour: 9
          });
        }
      },
        ...dayBookings.map(b => el('div', {
          class: 'week-booking status-' + (b.status || 'confirmed'),
          title: `${bookingStatusLabel(b.status)} — ${bookingProjectLabel(b, projectById)}`,
          onclick: e => { e.stopPropagation(); openBookingForm(b); }
        }, `${fmtTimeShort(b.starts_at)} ${bookingProjectLabel(b, projectById)}`))
      );
      row.append(cell);
    }
    tbody.append(row);
  }
  table.append(tbody);
  return table;
}

function renderDayView(ctx) {
  const { currentDate, artists, bookings, openBookingForm, projectById } = ctx;
  const startHour = 7, endHour = 22;
  const totalHours = endHour - startHour;
  if (!artists.length) return el('div', { class: 'empty' }, 'No artists to show.');
  const dayBookings = bookings.filter(b => bookingOverlapsDay(b, currentDate));

  const inner = el('div', { class: 'day-inner' });
  inner.append(el('div', { class: 'day-header' },
    el('div', { class: 'day-header-res' }, 'Artist'),
    el('div', { class: 'day-header-hours' },
      ...Array.from({ length: totalHours }, (_, i) => {
        const h = startHour + i;
        return el('div', { class: 'day-header-hour' }, fmtTimeShort(new Date(2025, 0, 1, h, 0)));
      })
    )
  ));

  for (const artist of artists) {
    const timeline = el('div', {
      class: 'day-row-timeline',
      onclick: e => {
        if (e.target !== timeline) return;
        const rect = timeline.getBoundingClientRect();
        const xPct = (e.clientX - rect.left) / rect.width;
        const clickedHour = Math.floor(startHour + xPct * totalHours);
        openBookingForm(null, {
          resource_id: artist.id,
          date: ymdLocal(currentDate),
          start_hour: Math.max(startHour, Math.min(clickedHour, endHour - 1))
        });
      }
    });

    for (let i = 0; i <= totalHours; i++) {
      timeline.append(el('div', { class: 'day-hour-line', style: `left:${(i / totalHours) * 100}%;` }));
    }

    const artistBookings = dayBookings.filter(b => b.resource_id === artist.id);
    const dayStart = new Date(currentDate); dayStart.setHours(startHour, 0, 0, 0);
    const dayEnd = new Date(currentDate); dayEnd.setHours(endHour, 0, 0, 0);

    for (const b of artistBookings) {
      const bStart = new Date(b.starts_at);
      const bEnd = new Date(b.ends_at);
      const effStart = bStart < dayStart ? dayStart : bStart;
      const effEnd   = bEnd   > dayEnd   ? dayEnd   : bEnd;
      if (effEnd <= effStart) continue;
      const startH = effStart.getHours() + effStart.getMinutes() / 60;
      const endH   = effEnd.getHours()   + effEnd.getMinutes()   / 60;
      const leftPct  = ((startH - startHour) / totalHours) * 100;
      const widthPct = ((endH - startH) / totalHours) * 100;
      timeline.append(el('div', {
        class: 'day-booking status-' + (b.status || 'confirmed'),
        style: `left:${leftPct}%;width:${widthPct}%;`,
        title: `${fmtTimeShort(bStart)} – ${fmtTimeShort(bEnd)} — ${bookingProjectLabel(b, projectById)}`,
        onclick: e => { e.stopPropagation(); openBookingForm(b); }
      }, `${fmtTimeShort(bStart)} ${bookingProjectLabel(b, projectById)}`));
    }

    inner.append(el('div', { class: 'day-row' },
      el('div', { class: 'day-row-res' }, artist.name),
      timeline
    ));
  }

  return el('div', { class: 'day-grid' }, inner);
}

function renderMonthView(ctx) {
  const { currentDate, bookings, openBookingForm, resById, projectById } = ctx;
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const gridStart = startOfWeekMonday(firstOfMonth);
  const gridEnd = addDays(startOfWeekMonday(lastOfMonth), 6);
  const days = [];
  let cursor = new Date(gridStart);
  while (cursor <= gridEnd) { days.push(new Date(cursor)); cursor = addDays(cursor, 1); }
  const today = new Date();

  const table = el('table', { class: 'month-grid' });
  table.append(el('thead', {},
    el('tr', {}, ...['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => el('th', {}, d))))
  );

  const tbody = el('tbody', {});
  const weeks = Math.ceil(days.length / 7);
  for (let w = 0; w < weeks; w++) {
    const row = el('tr', {});
    for (let i = 0; i < 7; i++) {
      const day = days[w * 7 + i];
      if (!day) { row.append(el('td', {})); continue; }
      const isOtherMonth = day.getMonth() !== month;
      const isToday = isSameDay(day, today);
      const dayBookings = bookings.filter(b => bookingOverlapsDay(b, day))
        .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
      row.append(el('td', {
        class: 'month-cell' + (isOtherMonth ? ' month-other' : '') + (isToday ? ' month-today' : ''),
        onclick: () => {
          scheduleView.date = ymdLocal(day);
          scheduleView.view = 'day';
          rerender();
        }
      },
        el('div', { class: 'month-day-num' }, day.getDate()),
        ...dayBookings.slice(0, 3).map(b => el('div', {
          class: 'month-booking status-' + (b.status || 'confirmed'),
          title: `${fmtTimeShort(b.starts_at)} — ${resById[b.resource_id]?.name || '—'} — ${bookingProjectLabel(b, projectById)}`,
          onclick: e => { e.stopPropagation(); openBookingForm(b); }
        }, `${resById[b.resource_id]?.name || '—'}: ${bookingProjectLabel(b, projectById)}`)),
        dayBookings.length > 3
          ? el('div', { class: 'month-more' }, `+${dayBookings.length - 3} more`)
          : null
      ));
    }
    tbody.append(row);
  }
  table.append(tbody);
  return table;
}