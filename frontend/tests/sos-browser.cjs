// Run after a default Vite build with Playwright and the backend venv available.
// Only the child API's temporary SQLite database receives requests.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { createInterface } = require('node:readline');
const { chromium } = require('playwright');

const backend = resolve(__dirname, '../../backend');
const python = process.env.SOS_TEST_PYTHON || join(backend, 'venv/bin/python');
const cwd = mkdtempSync(join(tmpdir(), 'raksha-sos-'));
// For --gps build with VITE_API_URL=/ so streams stay on the isolated API origin.
const gps = process.argv.includes('--gps');
let site = 'http://127.0.0.1:15173';
const env = {
  PATH: process.env.PATH, HOME: cwd, TEST_MODE: 'true', ENVIRONMENT: 'development',
  SECRET_KEY: randomUUID(), GEMINI_API_KEY: '', GEMINI_FREE_TIER_CONFIRMED: 'false', ALLOWED_ORIGINS: site,
  TWILIO_ACCOUNT_SID: '', FCM_SERVER_KEY: '',
  OSRM_BASE_URL: 'http://127.0.0.1:1', OSRM_TIMEOUT_SECONDS: '1',
  DATABASE_URL: 'sqlite:///' + join(cwd, 'browser.db'),
};

function database(statement, ...params) {
  const query = `import sqlite3, json, sys
with sqlite3.connect("browser.db") as db:
    print(json.dumps(db.execute(sys.argv[1], json.loads(sys.argv[2])).fetchall()))`;
  return JSON.parse(execFileSync(python, ['-c', query, statement, JSON.stringify(params)], { cwd, env }));
}

async function exercise(browser, base) {
  if (gps) site = base;
  const errors = [];
  const streams = new Set();
  let blockStreams = false;
  let failRoute = false;
  const events = new Set();
  let rejectWithOtherCitizen;
  let releaseRejection;
  const holdRejection = new Promise(resolve => { releaseRejection = resolve; });
  let cancellationCount = 0;

  async function session(role, phone) {
    const password = randomUUID();
    const ctx = await browser.newContext({
      serviceWorkers: 'block', permissions: ['geolocation'],
      geolocation: { latitude: 26.14, longitude: 91.74, accuracy: 10 },
    });
    const registered = await ctx.request.post(base + '/api/auth/register', {
      data: { name: 'Test ' + role, role, phone, password },
    });
    assert.equal(registered.status(), 201);
    const { user } = await registered.json();
    if (role === 'responder') {
      database('UPDATE users SET is_active=1, is_approved=1 WHERE id=?', user.id);
      database('INSERT INTO responder_teams(responder_id,team_id,is_active) VALUES (?,1,1)', user.id);
    }
    const login = await ctx.request.post(base + '/api/auth/login', { data: { phone, password } });
    assert.equal(login.status(), 200);
    const { access_token } = await login.json();
    await ctx.addInitScript(token => localStorage.setItem('raksha_token', token), access_token);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { errors.push(e.name); console.error(e.message); });
    page.on('response', r => {
      if (r.status() === 200 && r.headers()['content-type']?.startsWith('text/event-stream')) {
        streams.add(new URL(r.url()).pathname);
      }
    });
    await page.route('**/*', async route => {
      const request = route.request();
      const { origin, pathname, search } = new URL(request.url());
      if (origin === site && !pathname.startsWith('/api/') && pathname !== '/health') {
        const file = pathname.startsWith('/assets/') ? pathname : 'index.html';
        return route.fulfill({ path: join(__dirname, '../dist', file) });
      }
      if (![site, 'http://localhost:8000'].includes(origin) ||
          !/^\/(health$|api\/(auth|sos|rescue|evacuate)\b)/.test(pathname)) return route.abort();
      if (pathname.endsWith('/events')) {
        if (!gps || blockStreams) return route.abort();
        assert.equal(origin, base);
        assert.equal(search, '');
        assert.ok(request.headers().authorization?.startsWith('Bearer '));
        return route.continue();
      }
      if (gps) {
        assert.equal(origin, base);
        if (failRoute && pathname === '/api/evacuate/route') return route.fulfill({ status: 503 });
        return route.continue();
      }
      const headers = request.headers();
      if (role === 'citizen' && request.method() === 'PUT' && pathname.endsWith('/status')) {
        cancellationCount++;
        if (rejectWithOtherCitizen) {
          headers.authorization = 'Bearer ' + rejectWithOtherCitizen;
          rejectWithOtherCitizen = null;
          await holdRejection;
        }
      }
      const response = await route.fetch({ url: base + pathname + search, headers, maxRedirects: 0 });
      if (request.method() === 'PUT' || request.method() === 'POST') {
        events.add([request.method(), pathname, response.status()].join(' '));
      }
      await route.fulfill({ response });
    });
    return { page, user, token: access_token };
  }

  const { page: citizen, token: ownerToken } = await session('citizen', '9000000101');
  const { page: responder, user } = await session('responder', '9000000102');
  const other = await session('citizen', '9000000103');
  const cancel = citizen.getByRole('button', { name: /Cancel SOS/ });
  const state = id => database("SELECT status, claimed_by FROM sos_requests WHERE 'sos-' || id = ?", id)[0];

  async function create(page) {
    await page.goto(site + '/sos');
    await page.getByLabel('Hold to send emergency SOS').click({ delay: 2200 });
    const created = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/sos'));
    await page.getByText('Send SOS Now').click();
    const response = await created;
    assert.equal(response.status(), 201);
    const { id } = await response.json();
    await page.getByText('Request ' + id + ' · active').waitFor();
    return id;
  }

  if (gps) {
    const id = await create(citizen);
    const path = '/api/sos/' + id.slice(4);
    const read = (token, url) => other.page.request.get(base + url, { headers: { Authorization: 'Bearer ' + token } });
    const start = responder.getByText('Start Tracking', { exact: true });
    const stop = responder.getByText('Stop Tracking', { exact: true });
    const position = () => database('SELECT is_tracking,lat,lng,location_accuracy FROM users WHERE id=?', user.id)[0];
    const marker = citizen.locator('.leaflet-marker-icon').filter({ hasText: '🚁' });
    const context = responder.context();
    await responder.goto(site + '/rescue');
    await responder.getByText('SOS #' + id, { exact: true }).click();
    await responder.getByText('Claim & Acknowledge Incident').click();
    await responder.getByLabel('Assign Rescue Team').selectOption('1');
    await citizen.getByText('Team location unavailable').waitFor();
    assert.ok(streams.has(path + '/events') && streams.has('/api/sos/queue/events'));
    assert.equal(await marker.count(), 0);
    assert.equal((await read(other.token, path + '/team')).status(), 403);
    assert.equal((await read(other.token, path + '/events')).status(), 403);
    assert.equal((await read(other.token, '/api/rescue/team-locations')).status(), 403);
    console.log('Bearer streams, automatic dispatch, no seed marker, unauthorized REST and SSE rejected');

    await context.clearPermissions();
    await context.grantPermissions([]);
    assert.equal(await responder.evaluate(async () => (await navigator.permissions.query({name: 'geolocation'})).state), 'denied');
    await start.click();
    await responder.getByText(/Location access denied/).waitFor();
    assert.equal(position()[0], 0);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 26.1445, longitude: 91.7362, accuracy: 9 });
    await start.click();
    await responder.getByText('Tracking Live').waitFor();
    await citizen.getByText(/Team member GPS 26.144500, 91.736200/).waitFor();
    await citizen.getByText(/Route unavailable/).waitFor();
    await marker.waitFor();
    const old = await marker.getAttribute('style');
    assert.deepEqual(position(), [1, 26.1445, 91.7362, 9]);
    assert.equal(await citizen.locator('.leaflet-overlay-pane path').count(), 0);
    const navigate = responder.getByText('Navigate to Incident');
    failRoute = true;
    await navigate.click();
    await responder.getByText(/Route unavailable/).waitFor();
    failRoute = false;
    await navigate.click();
    await responder.getByText(/Route unavailable/).waitFor();
    await responder.getByRole('button', { name: 'Map', exact: true }).click();
    await responder.locator('.leaflet-marker-icon').filter({ hasText: '📍' }).waitFor();
    assert.equal(await responder.locator('.leaflet-marker-icon').count(), 2);
    await context.setGeolocation({ latitude: 26.137, longitude: 91.742, accuracy: 6 });
    await responder.getByText(/GPS 26.137000, 91.742000/).waitFor().catch(async e => {
      console.error((await responder.locator('.page-inner').innerText()).slice(0, 550));
      throw e;
    });
    await citizen.getByText(/Team member GPS 26.137000, 91.742000/).waitFor({ timeout: 12000 }).catch(async e => {
      console.error('Sharing and accuracy', position()[0], position()[3]);
      throw e;
    });
    assert.notEqual(await marker.getAttribute('style'), old);
    assert.deepEqual(position(), [1, 26.137, 91.742, 6]);
    console.log('Permission retry, GPS accuracy, both maps, changed marker, route 503 and no synthetic fallback passed');

    database("UPDATE users SET location_updated_at=datetime('now','-6 minutes') WHERE id=?", user.id);
    await citizen.getByText('Refresh status').click();
    await citizen.getByText(/Stale team location/).waitFor();
    assert.equal(await marker.count(), 0);
    await stop.click();
    await citizen.getByText('Team location unavailable').waitFor();
    assert.equal(position()[0], 0);
    blockStreams = true;
    await citizen.reload();
    await citizen.getByText('Polling', { exact: true }).waitFor();
    await start.click();
    await citizen.getByText(/Team member GPS/).waitFor({ timeout: 27000 });
    await marker.waitFor();
    console.log('Staleness, stop, map removal and 20s citizen polling fallback passed');
    await cancel.click();
    await citizen.getByText('Request ' + id + ' · cancelled').waitFor();
    await start.waitFor();
    assert.equal(position()[0], 0);
    assert.equal(await marker.count(), 0);
    await start.click();
    await responder.getByText('Tracking Live').waitFor();
    const closed = await read(ownerToken, path + '/team');
    assert.equal((await closed.json()).team.lat, null);
    blockStreams = false;
    const next = await create(citizen);
    await responder.getByRole('button', { name: /^Incidents/ }).click();
    await responder.getByText('SOS #' + next, { exact: true }).click();
    await responder.getByText('Claim & Acknowledge Incident').click();
    await responder.getByLabel('Assign Rescue Team').selectOption('1');
    await citizen.getByText(/Team member GPS/).waitFor();
    await responder.getByText('Mark Resolved', { exact: true }).click();
    await responder.getByText('Confirm Resolved').click();
    await citizen.getByText('Request ' + next + ' · Resolution confirmed').waitFor();
    await start.waitFor();
    assert.equal(position()[0], 0);
    assert.equal(await marker.count(), 0);
    console.log('Cancellation, closed incident isolation and responder resolution passed');
    await start.click();
    await responder.getByText('Tracking Live').waitFor();
    const deletion = responder.waitForResponse(r => r.request().method() === 'DELETE' && r.url().endsWith('/api/rescue/location'));
    await responder.getByRole('button', { name: 'Sign out' }).click();
    assert.equal((await deletion).status(), 200);
    assert.equal(position()[0], 0);
    assert.deepEqual(errors, []);
    console.log('Authenticated logout cleanup passed, no uncaught page errors');
    return;
  }

  const { page: peer } = await session('responder', '9000000104');
  const first = await create(other.page);
  await peer.goto(site + '/rescue');
  await peer.getByText('SOS #' + first, { exact: true }).click();
  await responder.goto(site + '/rescue');
  await responder.getByText('SOS #' + first, { exact: true }).click();
  await responder.getByText('Claim & Acknowledge Incident').click();
  await responder.getByText('Incident claimed and acknowledged.').waitFor();
  assert.deepEqual(state(first), ['acknowledged', user.id]);
  // This responder still sees the old snapshot. The server must reject the losing claim.
  await peer.getByText('Claim & Acknowledge Incident').click();
  await peer.getByText(/already claimed by another responder/).waitFor();
  await peer.getByText('Claimed by other').waitFor();
  assert.equal(await peer.getByText('Mark Resolved').count(), 0);
  await responder.reload();
  await responder.getByText('SOS #' + first, { exact: true }).click();
  await responder.getByText('Claimed by you').waitFor();
  assert.equal(await responder.getByText('Claim & Acknowledge Incident').count(), 0);
  await other.page.getByText('Request ' + first + ' · acknowledged').waitFor({ timeout: 30000 });
  await other.page.getByText(/Acknowledged by responder/).waitFor();
  console.log('Queue survived reload, competing claim rejected, citizen poll confirmed acknowledgement');
  await responder.getByLabel('Assign Rescue Team').selectOption('1');
  await responder.getByText('Team assigned successfully.').waitFor();
  assert.deepEqual(state(first), ['responding', user.id]);
  await other.page.getByText('Refresh status').click();
  await other.page.getByText('Rescue Team Assigned').waitFor();
  await responder.reload();
  await responder.getByText('SOS #' + first, { exact: true }).click();
  await responder.getByText('Assigned Team', { exact: true }).waitFor();
  assert.equal(await responder.getByLabel('Assign Rescue Team').count(), 0);
  await peer.getByText('Assigned Team', { exact: true }).waitFor({ timeout: 40000 });
  console.log('Responding persisted, peer selection synchronized by polling');
  await responder.getByText('Mark Resolved', { exact: true }).click();
  await responder.getByText('Confirm Resolved').click();
  await responder.getByText('Incident marked as resolved.').waitFor();
  assert.deepEqual(state(first), ['resolved', user.id]);

  await responder.getByText('No open incidents').waitFor();
  await other.page.getByText('Refresh status').click();
  await other.page.getByText('Request ' + first + ' · Resolution confirmed').waitFor();
  await other.page.reload();
  await other.page.getByText('resolved', { exact: true }).waitFor();
  await responder.reload();
  await responder.getByText('History', { exact: true }).click();
  const history = responder.locator('article').filter({ hasText: 'SOS #' + first });
  await history.getByText('Resolved', { exact: true }).waitFor();
  assert.equal(await history.getByRole('button').count(), 0);
  console.log('Citizen resolution and read-only responder history persisted after reload');

  const second = await create(citizen);
  assert.notEqual(first, second);
  rejectWithOtherCitizen = other.token;
  await cancel.click();
  const pending = citizen.getByRole('button', { name: 'Cancelling…' });
  await pending.waitFor();
  assert.ok(await pending.isDisabled());
  await pending.evaluate(button => button.click());
  assert.deepEqual(state(second), ['active', null]);
  releaseRejection();
  await citizen.getByText(/Cancellation was not confirmed/).waitFor();
  await citizen.getByRole('button', { name: 'Retry cancellation' }).waitFor();
  assert.deepEqual(state(second), ['active', null]);
  await citizen.reload();
  await citizen.getByText('Request ' + second + ' · active').waitFor();
  await cancel.click();
  await citizen.getByText('cancelled', { exact: true }).waitFor();
  await citizen.reload();
  await citizen.getByText('cancelled', { exact: true }).waitFor();
  assert.equal(await cancel.count(), 0);
  assert.deepEqual(state(second), ['cancelled', null]);
  assert.equal(cancellationCount, 2);
  assert.ok([...events].some(event => event.endsWith('/status 403')));
  // Dispatch while the citizen is still viewing the acknowledged state.
  const third = await create(citizen);
  await responder.goto(site + '/rescue');
  await responder.getByText('SOS #' + third, { exact: true }).click();
  await responder.getByText('Claim & Acknowledge Incident').click();
  await responder.getByLabel('Assign Rescue Team').waitFor();
  await citizen.getByText('Refresh status').click();
  await citizen.getByText('Request ' + third + ' · acknowledged').waitFor();
  await responder.getByLabel('Assign Rescue Team').selectOption('1');
  await responder.getByText('Team assigned successfully.').waitFor();
  await cancel.click();
  await citizen.getByText(/Incident is now responding/).waitFor();
  await citizen.getByText('Rescue Team Assigned').waitFor();
  assert.deepEqual(state(third), ['responding', user.id]);
  await citizen.getByRole('button', { name: 'Retry cancellation' }).click();
  await citizen.getByText('Request ' + third + ' · cancelled').waitFor();
  await responder.getByText('Refresh', { exact: true }).click();
  await responder.getByText('No open incidents').waitFor();
  assert.deepEqual(state(third), ['cancelled', user.id]);
  assert.deepEqual(errors, []);
  console.log([...events].join('\n'), '\nVerified', first, 'resolved and', second, 'cancelled after reload');
}

async function main() {
  const server = spawn(python, ['-B', '-m', 'uvicorn', 'main:app', '--app-dir', backend,
    '--host', '127.0.0.1', '--port', '0', '--no-access-log'], { cwd, env });
  let browser;
  try {
    for await (const line of createInterface({ input: server.stderr })) {
      const match = line.match(/Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/);
      if (!match) continue;
      browser = await chromium.launch({ executablePath: process.env.SOS_TEST_CHROMIUM });
      await exercise(browser, match[1]);
      return;
    }
    throw new Error('Isolated SOS backend did not start');
  } finally {
    server.kill();
    await browser?.close();
  }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
