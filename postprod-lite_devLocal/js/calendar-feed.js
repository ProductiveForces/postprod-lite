'use strict';

// =========================================================================
// Calendar feeds — token management, publish, rotate, revoke, provisioning
// =========================================================================

const CALENDARS_BUCKET = 'calendars';

function generateToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

function feedPublicUrl(token) {
  return `${SUPABASE_URL}/storage/v1/object/public/${CALENDARS_BUCKET}/${token}.ics`;
}

async function buildBookingContext() {
  const [bookings, clients, contacts, resources, projects] = await Promise.all([
    getAll('bookings'), getAll('clients'), getAll('client_contacts'),
    getAll('resources'), getAll('projects')
  ]);
  const contactByClient = {};
  for (const ct of contacts) {
    if (!ct.client_id) continue;
    if (ct.is_primary || !contactByClient[ct.client_id]) {
      contactByClient[ct.client_id] = ct;
    }
  }
  return {
    bookings,
    clientById:     Object.fromEntries(clients.map(c => [c.id, c])),
    resById:        Object.fromEntries(resources.map(r => [r.id, r])),
    projectById:    Object.fromEntries(projects.map(p => [p.id, p])),
    contactByClient
  };
}

async function publishFeed(feed, ctx) {
  const ics = buildICS(feed, ctx);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const { error } = await sb.storage.from(CALENDARS_BUCKET).upload(
    `${feed.token}.ics`, blob,
    { upsert: true, contentType: 'text/calendar' }
  );
  if (error) throw error;
  await put('calendar_feeds', { ...feed, last_published_at: new Date().toISOString() });
}

async function publishAllFeeds() {
  const feeds = await getAll('calendar_feeds');
  const active = feeds.filter(f => !f.revoked_at);
  if (!active.length) return;
  const ctx = await buildBookingContext();
  const results = await Promise.allSettled(active.map(f => publishFeed(f, ctx)));
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length) console.error('Calendar publish failures:', failed);
}

async function rotateFeed(feed) {
  await sb.storage.from(CALENDARS_BUCKET).remove([`${feed.token}.ics`]);
  const updated = { ...feed, token: generateToken(), last_published_at: null };
  await put('calendar_feeds', updated);
  await publishAllFeeds();
}

async function revokeFeed(feed) {
  await sb.storage.from(CALENDARS_BUCKET).remove([`${feed.token}.ics`]);
  await put('calendar_feeds', { ...feed, revoked_at: new Date().toISOString() });
}

async function ensureFeeds() {
  const [feeds, resources] = await Promise.all([
    getAll('calendar_feeds'), getAll('resources')
  ]);
  const activeArtists = resources.filter(
    r => r.type === 'artist' && r.is_active && r.is_schedulable !== false
  );

  if (!feeds.find(f => !f.resource_id && !f.revoked_at)) {
    await put('calendar_feeds', {
      id: uuidv7(),
      token: generateToken(),
      label: 'Studio Schedule',
      resource_id: null,
      revoked_at: null,
      last_published_at: null,
      created_at: new Date().toISOString()
    });
  }

  for (const artist of activeArtists) {
    if (!feeds.find(f => f.resource_id === artist.id && !f.revoked_at)) {
      await put('calendar_feeds', {
        id: uuidv7(),
        token: generateToken(),
        label: artist.name,
        resource_id: artist.id,
        revoked_at: null,
        last_published_at: null,
        created_at: new Date().toISOString()
      });
    }
  }

  return await getAll('calendar_feeds');
}