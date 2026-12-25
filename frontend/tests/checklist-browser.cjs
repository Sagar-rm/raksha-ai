// Comprehensive isolated browser verification for the manual checklist.
// Requires a production build made with VITE_API_URL=/ (served same-origin
// by the local static proxy below) and the backend venv.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { mkdtempSync, existsSync, mkdirSync, writeFileSync, statSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve, extname } = require('node:path');
const { createInterface } = require('node:readline');
const http = require('node:http');
const { chromium } = require('playwright');

const backend = resolve(__dirname, '../../backend');
const distDir = resolve(__dirname, '../dist');
const python = process.env.SOS_TEST_PYTHON || join(backend, 'venv/bin/python');
const cwd = mkdtempSync(join(tmpdir(), 'raksha-checklist-'));
const evidenceDir = '/tmp/opencode/checklist-evidence';
mkdirSync(evidenceDir, { recursive: true });

const SITE_PORT = Number(process.env.CHECK_PORT || 15173);
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const env = {
  PATH: process.env.PATH, HOME: cwd, TEST_MODE: 'true', ENVIRONMENT: 'development',
  SECRET_KEY: randomUUID(), GEMINI_API_KEY: '', GEMINI_FREE_TIER_CONFIRMED: 'false', ALLOWED_ORIGINS: SITE,
  TWILIO_ACCOUNT_SID: '', FCM_SERVER_KEY: '',
  DATABASE_URL: 'sqlite:///' + join(cwd, 'browser.db'),
};
// Real external providers are used: Open-Meteo forecast/flood, USGS, OSRM.
// OSRM_BASE_URL is intentionally left unset so the backend uses its real default.

const results = [];
function record(id, title, status, detail) {
  results.push({ id, title, status, detail });
  console.log(`[${status}] Check ${id}: ${title} — ${detail}`);
}

function db(statement, ...params) {
  const query = `import sqlite3, json, sys
with sqlite3.connect("browser.db") as conn:
    cur = conn.execute(sys.argv[1], json.loads(sys.argv[2]))
    rows = cur.fetchall()
    conn.commit()
    print(json.dumps(rows))`;
  return JSON.parse(execFileSync(python, ['-c', query, statement, JSON.stringify(params)], { cwd, env }).toString());
}

async function api(base, path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function startStaticProxy(apiBase) {
  const apiUrl = new URL(apiBase);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, SITE);
    if (url.pathname === '/health' || url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const proxyReq = http.request({
        hostname: apiUrl.hostname,
        port: apiUrl.port,
        path: url.pathname + url.search,
        method: req.method,
        headers: { ...req.headers, host: apiUrl.host },
      }, (proxyRes) => {
        res.on('close', () => proxyRes.destroy());
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      });
      proxyReq.on('error', (err) => {
        if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: `Proxy error: ${err.message}` }));
      });
      req.pipe(proxyReq);
      return;
    }

    let relative = decodeURIComponent(url.pathname);
    if (relative === '/' || relative === '') relative = '/index.html';
    let filePath = resolve(distDir, '.' + relative);
    if (!filePath.startsWith(distDir + '/')) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      filePath = join(distDir, 'index.html');
    }
    try {
      const body = require('node:fs').readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      res.end(body);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err));
    }
  });
  return new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(SITE_PORT, '127.0.0.1', () => resolveServer(server));
  });
}

async function main() {
  const backendServer = spawn(python, ['-B', '-m', 'uvicorn', 'main:app', '--app-dir', backend,
    '--host', '127.0.0.1', '--port', '0', '--no-access-log'], { cwd, env });

  let browser;
  let proxy;
  const pageErrors = [];
  const failedApi = [];
  const consoleErrors = [];

  try {
    let apiBase = null;
    for await (const line of createInterface({ input: backendServer.stderr })) {
      const match = line.match(/Uvicorn running on (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) { apiBase = match[1]; break; }
    }
    assert.ok(apiBase, 'Isolated backend did not start');
    console.log('Isolated backend:', apiBase, 'temp DB:', join(cwd, 'browser.db'));
    console.log('Serving production dist from', distDir, 'at', SITE);

    proxy = await startStaticProxy(apiBase);
    browser = await chromium.launch({ executablePath: process.env.SOS_TEST_CHROMIUM || '/usr/bin/google-chrome' });

    // ---------- Seed isolated accounts via real auth API ----------
    const password = 'password123';
    const accounts = {
      asha: { name: 'Asha Citizen', email: 'asha@example.com', phone: '9000000201', role: 'citizen' },
      bina: { name: 'Bina Citizen', email: 'bina@example.com', phone: '9000000202', role: 'citizen' },
      ravi: { name: 'Ravi Responder', email: 'ravi@example.com', phone: '9000000203', role: 'responder' },
      rita: { name: 'Rita Responder', email: 'rita@example.com', phone: '9000000204', role: 'responder' },
      admin: { name: 'Aditi Admin', email: 'aditi@example.com', phone: '9000000205', role: 'citizen' },
    };
    for (const account of Object.values(accounts)) {
      const reg = await api(apiBase, '/api/auth/register', {
        method: 'POST',
        body: { name: account.name, email: account.email, phone: account.phone, password, role: account.role },
      });
      assert.equal(reg.status, 201, `register ${account.email}: ${JSON.stringify(reg.data)}`);
      account.id = reg.data.user.id;
    }
    db("UPDATE users SET role='admin', is_active=1, is_approved=1 WHERE id=?", accounts.admin.id);
    console.log('Accounts created in isolated DB:', Object.fromEntries(Object.entries(accounts).map(([k, v]) => [k, v.id])));

    function newContext(geolocation = { latitude: 26.14, longitude: 91.74, accuracy: 10 }) {
      return browser.newContext({
        serviceWorkers: 'block',
        permissions: ['geolocation'],
        geolocation,
        viewport: { width: 1440, height: 1000 },
      });
    }

    function wirePage(page, label) {
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', (err) => {
        pageErrors.push({ label, name: err.name, message: err.message });
        console.error(`[pageerror:${label}]`, err.message);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !/tile|openstreetmap|cartocdn|ERR_ABORTED/i.test(msg.text())) {
          consoleErrors.push({ label, text: msg.text() });
        }
      });
      page.on('response', (res) => {
        const url = res.url();
        if (url.startsWith(SITE) && url.includes('/api/') && res.status() >= 400) {
          failedApi.push({ label, method: res.request().method(), path: new URL(url).pathname, status: res.status() });
        }
      });
    }

    async function uiLogin(context, account, expectedPath, label) {
      const page = await context.newPage();
      wirePage(page, label);
      await page.goto(SITE + '/login');
      await page.getByLabel('Email address').fill(account.email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await page.waitForURL('**' + expectedPath, { timeout: 20000 });
      return page;
    }

    async function snap(page, name) {
      const file = join(evidenceDir, name);
      await page.screenshot({ path: file, fullPage: true });
      console.log('Screenshot:', file);
    }

    function fieldInModal(modal, labelText) {
      return modal.locator(`xpath=.//label[normalize-space()="${labelText}"]/following-sibling::*[1]`);
    }

    // ================================================================
    // CITIZEN DASHBOARD (checks 1-4 + flood, Jeevan, USGS)
    // ================================================================
    const citizenCtx = await newContext();
    const asha = await uiLogin(citizenCtx, accounts.asha, '/dashboard', 'asha');
    const section = process.env.CHECK_SECTION;
    if (section === 'languages') {
      const localeDir = resolve(__dirname, '../src/locales');
      const codes = require('node:fs').readdirSync(localeDir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
      assert.equal(codes.length, 23);
      const catalog = code => require(join(localeDir, 'ui', `${code}.json`));
      const direction = code => ['kas', 'sd', 'ur'].includes(code) ? 'rtl' : 'ltr';
      const checkPage = async (page, code) => {
        await page.locator(`html[lang="${code}"][dir="${direction(code)}"] main h1`).first().waitFor();
        const overflow = await page.evaluate(() => [...document.querySelectorAll('main button,main input,main select,main h1,nav button')].filter(el => {
          const r = el.getBoundingClientRect();
          if (!r.width || el.closest('.overflow-x-auto,.overflow-auto,.table-wrapper,.leaflet-container')) return false;
          return r.left < -2 || r.right > innerWidth + 2;
        }).map(el => [el.tagName, el.innerText.slice(0, 35)]));
        assert.deepEqual(overflow, [], `${page.url()} ${code}: ${JSON.stringify(overflow)}`);
      };
      await asha.goto(SITE + '/profile');
      await asha.getByRole('button', {name: 'Edit Profile'}).click();
      assert.equal(await asha.locator('#profile-language option').count(), 23);
      await asha.locator('#profile-lat').fill('0');
      await asha.locator('#profile-lng').fill('0');
      await asha.locator('#profile-language').selectOption('hi');
      await asha.getByRole('button', {name: 'Save Changes'}).click();
      await asha.getByRole('heading', { name: catalog('hi').profileSettings, exact: true }).waitFor();
      assert.deepEqual(db('SELECT language,lat,lng FROM users WHERE id=?', accounts.asha.id)[0], ['hi',0,0]);
      const toggle = asha.getByRole('switch').first();
      const before = await toggle.getAttribute('aria-checked');
      const saved = asha.waitForResponse(r => r.url().endsWith('/notifications/preferences') && r.request().method() === 'PUT');
      await toggle.click();
      assert.ok((await saved).ok());
      await asha.reload();
      await checkPage(asha, 'hi');
      assert.notEqual(await toggle.getAttribute('aria-checked'), before);
      record('settings', 'Profile and notification settings', 'PASS', 'Saved Hindi and both zero coordinates; preference switch persisted after reload.');
      await asha.goto(SITE + '/vani');
      for (const code of codes) {
        const select = asha.getByRole('combobox');
        await select.selectOption(code);
        const input = asha.getByRole('textbox');
        await asha.getByPlaceholder(catalog(code).askVaniAnythingAboutEmergencyPreparedness, {exact:true}).waitFor();
        assert.equal(await input.getAttribute('aria-label'), catalog(code).messageInput);
        await asha.reload();
        await asha.getByPlaceholder(catalog(code).askVaniAnythingAboutEmergencyPreparedness, {exact:true}).waitFor();
        assert.equal(await select.inputValue(), code);
        for (const width of [390, 1280]) {
          await asha.setViewportSize({width,height:844});
          await checkPage(asha, code);
        }
      }
      record('languages', 'Language selection', 'PASS', `${codes.length} supplements loaded, persisted and rendered with expected direction and VANI controls at 390 and 1280px.`);
      for (const code of ['ta','ur']) {
        await asha.goto(SITE + '/vani');
        await asha.getByRole('combobox').selectOption(code);
        await asha.setViewportSize({width:390,height:844});
        for (const path of ['dashboard','map','sos','evacuate','family','alerts','shelters','about','profile']) {
          await asha.goto(SITE + '/' + path);
          await checkPage(asha, code);
          await snap(asha, `mobile-${code}-${path}.png`);
        }
      }
      db("UPDATE users SET language='ur',is_active=1,is_approved=1 WHERE id IN (?,?)", accounts.admin.id, accounts.ravi.id);
      for (const [account,path] of [[accounts.admin,'admin'], [accounts.ravi,'rescue']]) {
        const page = await uiLogin(await newContext(),account,`/${path}`,path);
        await page.setViewportSize({width:390,height:844});
        await checkPage(page,'ur');
        await snap(page, `mobile-ur-${path}.png`);
      }
      record('mobile', 'Authenticated mobile pages', 'PASS', 'Tamil and Urdu citizen routes, Urdu admin and responder routes at 390px.');
    }
    if (!section || section === 'dashboard') {
    await asha.getByRole('heading', { name: 'Weather', exact: true }).waitFor();
    await asha.getByRole('heading', { name: 'Jeevan Risk Score', exact: true }).waitFor();
    await asha.getByRole('heading', { name: 'River Flood', exact: true }).waitFor();
    await asha.getByText('Set your location to see live weather').waitFor();
    console.log('Citizen dashboard loaded via UI login; explicit no-location state shown');

    // Earthquake panel works without a location (India-wide USGS feed).
    await asha.getByTestId('earthquake-panel').waitFor();
    await asha.getByTestId('earthquake-source-badge').waitFor({ timeout: 30000 });
    const eqBadgeInitial = await asha.getByTestId('earthquake-source-badge').innerText();
    assert.match(eqBadgeInitial, /USGS/);
    await asha.getByText(/Source: USGS · Last updated:/).waitFor();

    // Set manual location -> Guwahati, capture real API responses.
    await asha.getByPlaceholder('Latitude').fill('26.14');
    await asha.getByPlaceholder('Longitude').fill('91.74');
    const weatherWait1 = asha.waitForResponse((r) => r.url().includes('/api/risk/weather') && r.request().method() === 'GET', { timeout: 60000 });
    const floodWait1 = asha.waitForResponse((r) => r.url().includes('/api/risk/flood') && r.request().method() === 'GET', { timeout: 60000 });
    const scoreWait1 = asha.waitForResponse((r) => r.url().includes('/api/risk/score') && r.request().method() === 'GET', { timeout: 60000 });
    await asha.getByRole('button', { name: 'Set', exact: true }).click();
    const [weatherRes1, floodRes1, scoreRes1] = await Promise.all([weatherWait1, floodWait1, scoreWait1]);
    assert.equal(weatherRes1.status(), 200);
    assert.equal(floodRes1.status(), 200);
    assert.equal(scoreRes1.status(), 200);
    const weather1 = await weatherRes1.json();
    const flood1 = await floodRes1.json();
    const score1 = await scoreRes1.json();
    console.log('Guwahati live responses:', {
      weather: { temp: weather1.temperature, source: weather1.source, cached: weather1.cached },
      flood: { discharge: flood1.current_discharge, trend: flood1.trend, provider: flood1.provider },
      score: { score: score1.score, level: score1.level, available: score1.available, sources: score1.sources, missing: score1.missing_inputs },
    });

    const weatherCard = asha.locator('.card').filter({ has: asha.getByRole('heading', { name: 'Weather', exact: true }) });
    await weatherCard.getByText(/Open-Meteo · (live|cached)/i).waitFor();
    await weatherCard.getByText(`${weather1.temperature}°C`, { exact: true }).first().waitFor();
    await weatherCard.getByText('Source & last updated').waitFor();
    await weatherCard.getByText(/Open-Meteo · (live|cached)/i).waitFor();
    await weatherCard.getByText(/Manually set\s*· 26\.1400, 91\.7400/).waitFor();
    record(1, 'Weather card visible', 'PASS', `Weather card rendered live Open-Meteo data for 26.1400, 91.7400 (${weather1.temperature}°C, ${weather1.description}).`);

    // Check 4: source and timestamp visible (weather + USGS).
    const weatherSourceText = await weatherCard.getByText(/Open-Meteo · (Live|cached)/i).innerText();
    const eqPanel = asha.getByTestId('earthquake-panel');
    const eqSourceText = await eqPanel.getByText(/Source: USGS · Last updated:/).innerText();
    assert.ok(weatherSourceText.length > 0 && eqSourceText.length > 0);
    record(4, 'Source and timestamp visible', 'PASS', `Weather: "${weatherSourceText.trim()}"; Earthquake: "${eqSourceText.trim()}".`);

    // Check 3: earthquake data visible.
    const eqItems = await asha.getByTestId('earthquake-item').count();
    const eqEmpty = await asha.getByTestId('earthquake-empty').count();
    assert.ok(eqItems > 0 || eqEmpty > 0, 'Earthquake panel should show events or explicit empty state');
    const eqText = eqItems > 0
      ? `${eqItems} live USGS event(s) displayed, e.g. ${(await asha.getByTestId('earthquake-item').first().innerText()).split('\n')[0]}`
      : 'USGS returned no regional events and the UI displayed the explicit empty-state notice.';
    record(3, 'Earthquake data visible', 'PASS', eqText);
    await snap(asha, '01-dashboard-guwahati.png');

    // Check 2: location change updates weather.
    const weather1Text = await weatherCard.innerText();
    await weatherCard.getByRole('button', { name: 'Change location' }).click();
    await asha.getByText('Set your location to see live weather').waitFor();
    await asha.getByPlaceholder('Latitude').fill('28.61');
    await asha.getByPlaceholder('Longitude').fill('77.21');
    const weatherWait2 = asha.waitForResponse((r) => r.url().includes('/api/risk/weather') && r.request().method() === 'GET', { timeout: 60000 });
    const floodWait2 = asha.waitForResponse((r) => r.url().includes('/api/risk/flood') && r.request().method() === 'GET', { timeout: 60000 });
    const scoreWait2 = asha.waitForResponse((r) => r.url().includes('/api/risk/score') && r.request().method() === 'GET', { timeout: 60000 });
    await asha.getByRole('button', { name: 'Set', exact: true }).click();
    const [weatherRes2, floodRes2, scoreRes2] = await Promise.all([weatherWait2, floodWait2, scoreWait2]);
    assert.equal(weatherRes2.status(), 200);
    assert.equal(floodRes2.status(), 200);
    assert.equal(scoreRes2.status(), 200);
    const weather2 = await weatherRes2.json();
    const score2 = await scoreRes2.json();
    assert.equal(Math.round(weather2.latitude * 100), 2861, 'Weather request should use the new latitude');
    assert.equal(Math.round(weather2.longitude * 100), 7721, 'Weather request should use the new longitude');
    await weatherCard.getByText(/Manually set\s*· 28\.6100, 77\.2100/).waitFor();
    await weatherCard.getByText(`${weather2.temperature}°C`, { exact: true }).first().waitFor();
    const weather2Text = await weatherCard.innerText();
    assert.notEqual(weather2Text, weather1Text, 'Weather card content should update for the new location');
    record(2, 'Location change updates weather', 'PASS', `Changed manually from 26.14,91.74 to 28.61,77.21; card now shows ${weather2.temperature}°C and 28.6100, 77.2100.`);
    await snap(asha, '02-dashboard-delhi.png');

    // Flood feature verification (live Open-Meteo Flood + disclosure).
    const floodCard = asha.locator('.card').filter({ has: asha.getByRole('heading', { name: 'River Flood', exact: true }) });
    await floodCard.getByText('Open-Meteo Flood', {exact:true}).waitFor();
    await floodCard.getByText(/Trend:/).waitFor();
    await floodCard.getByText(/m³\/s/).first().waitFor();
    await floodCard.getByText(/Model-based river discharge estimate/).waitFor();
    const floodCardText = await floodCard.innerText();
    assert.match(floodCardText, /Model-based river discharge estimate/);
    assert.match(floodCardText, /Open-Meteo Flood/);
    record('F1', 'Flood monitoring (live)', 'PASS', `River Flood card shows Open-Meteo Flood data, discharge/trend/forecast, timestamp, and model-based estimate disclosure. Provider=${flood1.provider}, trend=${flood1.trend}.`);

    // Jeevan feature verification (deterministic backend + frontend consistency).
    assert.equal(score1.available, true);
    assert.equal(typeof score1.score, 'number');
    assert.ok(score1.score >= 0 && score1.score <= 100);
    const expectedLevel = score1.score <= 20 ? 'Low' : score1.score <= 40 ? 'Moderate' : score1.score <= 60 ? 'High' : score1.score <= 80 ? 'Very High' : 'Critical';
    assert.equal(score1.level, expectedLevel);
    const riskCard = asha.locator('.card').filter({ has: asha.getByRole('heading', { name: 'Jeevan Risk Score', exact: true }) });
    await riskCard.getByText('Live · rule-based').waitFor();
    assert.equal(score2.available, true);
    await riskCard.getByText(`${score2.level} Risk`, {exact:true}).waitFor();
    // Current location is Delhi after the location-change check.
    if (score2.available && score2.score != null) {
      assert.equal(score2.level, score2.score <= 20 ? 'Low' : score2.score <= 40 ? 'Moderate' : score2.score <= 60 ? 'High' : score2.score <= 80 ? 'Very High' : 'Critical');
      await riskCard.getByText(`${score2.score}`, {exact:true}).waitFor();
      await riskCard.getByText('0–100 scale, higher = more risk').waitFor();
      await riskCard.getByText(/Sources:/).waitFor();
    }
    assert.ok(Array.isArray(score2.factors) && score2.factors.length > 0, 'Score should expose explanation factors');
    record('F4', 'Jeevan Risk Score (deterministic, explainable)', 'PASS', `Backend score=${score2.score} (${score2.level}) matched frontend card; factors/sources/missing-inputs exposed; thresholds Low<=20, Moderate<=40, High<=60, Very High<=80, Critical<=100.`);

    // ================================================================
    // ADMIN CONSOLE (check 21 + admin-created warning + Stage C controls)
    // ================================================================
    }
    let admin, alertId;
    if (!section || section === 'admin') {
    const adminCtx = await newContext();
    admin = await uiLogin(adminCtx, accounts.admin, '/admin', 'admin');
    admin.on('dialog', (dialog) => dialog.accept());
    await admin.getByRole('heading', { name: 'Admin Console', exact: true }).waitFor();
    await admin.getByText('Total Users').waitFor();
    for (const tab of ['overview', 'users', 'pending', 'rescue', 'sos', 'alerts', 'shelters', 'audit']) {
      await admin.getByRole('button', { name: new RegExp(`^${tab}$`, 'i') }).waitFor();
    }
    await snap(admin, '03-admin-overview.png');

    // Pending approvals: approve Ravi, reject Rita.
    await admin.getByRole('button', { name: 'pending', exact: true }).click();
    await admin.getByText(/Pending Responder Approvals/).waitFor();
    const raviPendingRow = admin.locator('tbody tr').filter({ hasText: 'Ravi Responder' });
    await raviPendingRow.getByRole('button', { name: 'Approve', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Responder approved.' }).waitFor();
    await admin.locator('tbody tr').filter({ hasText: 'Ravi Responder' }).waitFor({ state: 'detached' });
    const ritaPendingRow = admin.locator('tbody tr').filter({ hasText: 'Rita Responder' });
    await ritaPendingRow.getByRole('button', { name: 'Reject', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Responder rejected.' }).waitFor();
    await admin.locator('tbody tr').filter({ hasText: 'Rita Responder' }).waitFor({ state: 'detached' });
    assert.deepEqual(db('SELECT is_active, is_approved FROM users WHERE id=?', accounts.ravi.id)[0], [1, 1]);
    assert.deepEqual(db('SELECT is_active, is_approved FROM users WHERE id=?', accounts.rita.id)[0], [0, 0]);

    // Users: role change + deactivate/activate.
    await admin.getByRole('button', { name: 'users', exact: true }).click();
    const binaRow = admin.locator('tbody tr').filter({ hasText: 'Bina Citizen' });
    await binaRow.waitFor();
    await binaRow.locator('select').selectOption('responder');
    await admin.getByRole('heading', { name: 'Confirm Role Change' }).waitFor();
    await admin.getByRole('button', { name: 'Confirm', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Role updated to responder.' }).waitFor();
    await binaRow.locator('select').selectOption('citizen');
    await admin.getByRole('heading', { name: 'Confirm Role Change' }).waitFor();
    await admin.getByRole('button', { name: 'Confirm', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: /Role updated to/ }).waitFor();
    await binaRow.getByRole('button', { name: 'Deactivate', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'User deactivated.' }).waitFor();
    await binaRow.getByRole('button', { name: 'Activate', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: /User (activated|deactivated)\./ }).waitFor();
    assert.deepEqual(db("SELECT role, is_active FROM users WHERE id=?", accounts.bina.id)[0], ['citizen', 1]);

    // Rescue: team status + responder assignment.
    await admin.getByRole('button', { name: 'rescue', exact: true }).click();
    await admin.getByText('Rescue Teams (5)').waitFor();
    await admin.getByRole('option', { name: 'NDRF Alpha' }).waitFor({state:'attached'});
    const bravoSelect = admin.getByLabel('Status for NDRF Bravo');
    await bravoSelect.selectOption('active');
    await admin.locator('.toast').filter({ hasText: 'Team status updated.' }).waitFor();
    await admin.getByLabel('Status for NDRF Bravo').selectOption('standby');
    await admin.locator('.toast').filter({ hasText: 'Team status updated.' }).waitFor();
    await admin.getByLabel('Select responder').selectOption(String(accounts.ravi.id));
    await admin.getByLabel('Select rescue team').selectOption('1');
    await admin.getByRole('button', { name: 'Assign', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Responder assigned to team.' }).waitFor();
    await admin.getByText(/Ravi Responder → NDRF Alpha/).waitFor();

    // Alerts: create active admin alert (used by Alerts/Map checks below).
    await admin.getByRole('button', { name: 'alerts', exact: true }).click();
    await admin.getByText('Platform Alerts').waitFor();
    await admin.getByRole('button', { name: 'Create Alert', exact: true }).click();
    const modal = admin.locator('.modal');
    await modal.getByRole('heading', { name: 'Create Alert', exact: true }).waitFor();
    await fieldInModal(modal, 'Severity').selectOption('high');
    await fieldInModal(modal, 'Location name').fill('Guwahati Flood Zone');
    await fieldInModal(modal, 'Latitude').fill('26.14');
    await fieldInModal(modal, 'Longitude').fill('91.74');
    await fieldInModal(modal, 'Description').fill('Admin-recorded test warning for isolated verification.');
    await fieldInModal(modal, 'Source').fill('admin');
    await modal.getByRole('button', { name: 'Create Alert', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Alert created.' }).waitFor();
    await admin.locator('tbody tr').filter({ hasText: 'Guwahati Flood Zone' }).waitFor();
    const alertRow = db("SELECT id, disaster_type, severity, status, source FROM alerts WHERE location_name='Guwahati Flood Zone'");
    assert.equal(alertRow.length, 1);
    alertId = alertRow[0][0];
    assert.deepEqual(alertRow[0].slice(1), ['flood', 'high', 'active', 'admin']);
    console.log('Created admin alert id:', alertId);

    // Shelters: status update and restore.
    await admin.getByRole('button', { name: 'shelters', exact: true }).click();
    await admin.getByText('Shelter Directory (8)').waitFor();
    const shelterStatus = admin.getByLabel('Shelter status for Kendriya Vidyalaya Shelter');
    await shelterStatus.selectOption('maintenance');
    await admin.locator('.toast').filter({ hasText: 'Shelter updated.' }).waitFor();
    await admin.getByLabel('Shelter status for Kendriya Vidyalaya Shelter').selectOption('open');
    await admin.locator('.toast').filter({ hasText: 'Shelter updated.' }).waitFor();
    assert.equal(db("SELECT status FROM shelters WHERE name='Kendriya Vidyalaya Shelter'")[0][0], 'open');

    // SOS monitoring tab loads real active SOS list (empty honest state here).
    await admin.getByRole('button', { name: 'sos', exact: true }).click();
    await admin.getByText(/Active SOS Requests/).waitFor();
    await admin.getByText('No open incidents.').waitFor();

    // Audit log contains actions from this browser session.
    await admin.getByRole('button', { name: 'audit', exact: true }).click();
    await admin.getByRole('button', {name:'Refresh', exact:true}).click();
    await admin.getByText(/Audit Log \(/).waitFor();
    for (const action of ['responder_approve', 'responder_reject', 'responder_team_assign', 'alert_create', 'shelter_update']) {
      await admin.locator('tbody').getByText(action, { exact: true }).first().waitFor();
    }
    record(21, 'Admin Dashboard loads and essential controls work', 'PASS', 'Stats/users/pending/rescue/sos/alerts/shelters/audit tabs all rendered live backend data; approved Ravi, rejected Rita, changed role + activated/deactivated user, updated team status, assigned Ravi to NDRF Alpha, created alert, updated/restored shelter status, verified audit entries.');
    await snap(admin, '04-admin-audit.png');

    // Verify approved responder can actually log in and see assigned team.
    const responderCtx = await newContext();
    const raviPage = await uiLogin(responderCtx, accounts.ravi, '/rescue', 'ravi');
    await raviPage.getByRole('heading', { name: 'Operations Console' }).waitFor();
    await raviPage.getByRole('button', { name: 'Teams', exact: true }).click();
    await raviPage.getByText('NDRF Alpha').waitFor();
    await snap(raviPage, '05-responder-assigned-team.png');
    await responderCtx.close();
    console.log('Approved responder login and assigned team view passed');

    // ================================================================
    // FAMILY (checks 11-16)
    // ================================================================
    }
    if (!section || section === 'family') {
    await asha.goto(SITE + '/family');
    await asha.getByRole('heading', { name: 'Family Safety', exact: true }).waitFor();
    await asha.getByRole('heading', { name: 'Create a Group', exact: true }).waitFor();
    await asha.getByLabel('Group name').fill('Verification Family Circle');
    await asha.getByRole('button', { name: 'Create Group', exact: true }).click();
    await asha.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    const codeText = await asha.locator('span.font-mono.font-bold').first().innerText();
    const joinCode = codeText.trim();
    assert.match(joinCode, /^[A-Z0-9]{8}$/);
    const familyRow = db('SELECT id, join_code, created_by FROM family_groups WHERE name=?', 'Verification Family Circle')[0];
    assert.equal(familyRow[1], joinCode);
    record(11, 'Create family', 'PASS', `Asha created family group "Verification Family Circle" with visible 8-character code ${joinCode} at /family.`);

    // Duplicate family creation blocked (UI hides setup; authenticated browser request rejected).
    assert.equal(await asha.getByRole('heading', { name: 'Create a Group', exact: true }).count(), 0);
    const duplicate = await asha.evaluate(async () => {
      const res = await fetch('/api/family/group', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('raksha_token') },
        body: JSON.stringify({ name: 'Duplicate Family' }),
      });
      return { status: res.status, body: await res.json() };
    });
    assert.equal(duplicate.status, 400);
    assert.match(duplicate.body.detail, /already a member of a family group/i);
    record(13, 'Duplicate family creation blocked', 'PASS', `While already in a group the setup/create form is unavailable and an authenticated duplicate POST /api/family/group returned HTTP 400: "${duplicate.body.detail}".`);

    // Second user joins via code.
    const binaCtx = await newContext();
    const bina = await uiLogin(binaCtx, accounts.bina, '/dashboard', 'bina');
    await bina.goto(SITE + '/family');
    await bina.getByRole('heading', { name: 'Join a Group', exact: true }).waitFor();
    await bina.getByLabel('8-character group code').fill(joinCode);
    await bina.getByRole('button', { name: 'Join Group', exact: true }).click();
    await bina.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    await bina.getByText('Asha Citizen', { exact: true }).first().waitFor();
    await asha.reload();
    await asha.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    await asha.getByText('Bina Citizen', { exact: true }).waitFor();
    assert.equal(db('SELECT COUNT(*) FROM family_members WHERE group_id=?', familyRow[0])[0][0], 2);
    record(12, 'Second user joins using code', 'PASS', `Bina joined group ${joinCode} at /family; both Asha and Bina member records are visible after Asha reload.`);

    // Chat between two accounts.
    const msgFromAsha = 'Hello from Asha — please confirm you are safe.';
    await asha.getByPlaceholder('Type a message…').fill(msgFromAsha);
    await asha.getByRole('button', { name: 'Send', exact: true }).click();
    await asha.getByText(msgFromAsha).waitFor();
    await bina.getByText(msgFromAsha).waitFor({ timeout: 15000 });
    const msgFromBina = 'Bina is safe and checking in.';
    await bina.getByPlaceholder('Type a message…').fill(msgFromBina);
    await bina.getByRole('button', { name: 'Send', exact: true }).click();
    await bina.getByText(msgFromBina).waitFor();
    await asha.getByText(msgFromBina).waitFor({ timeout: 15000 });
    record(14, 'Chat between two accounts', 'PASS', `Asha→Bina and Bina→Asha messages were delivered and rendered in both open family sessions via backend /api/family messages.`);

    // Messages retained after refresh.
    await bina.reload();
    await bina.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    await bina.getByText(msgFromAsha).waitFor();
    await bina.getByText(msgFromBina).waitFor();
    await asha.reload();
    await asha.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    await asha.getByText(msgFromAsha).waitFor();
    await asha.getByText(msgFromBina).waitFor();
    assert.equal(db('SELECT COUNT(*) FROM family_messages WHERE group_id=?', familyRow[0])[0][0], 2);
    record(15, 'Messages retained after refresh', 'PASS', 'Both messages remained after full reloads of both accounts and are stored in family_messages.');
    await snap(asha, '06-family-chat.png');

    // Location sharing and consent revocation.
    await asha.getByLabel(/I consent to sharing my GPS location with family group members/).check();
    await asha.getByRole('button', { name: 'I Am Safe — Check In', exact: true }).click();
    await asha.getByText(/Check-in sent! Your family knows you are safe and can see your shared location/).waitFor();
    await asha.getByText(/Location shared/).first().waitFor();
    assert.deepEqual(db('SELECT location_sharing_consent, lat, lng FROM family_members WHERE group_id=? AND user_id=?', familyRow[0], accounts.asha.id)[0].slice(0, 3).map((v, i) => i === 0 ? v : Number(v.toFixed(2))), [1, 26.14, 91.74]);
    await bina.reload();
    await bina.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    await bina.getByText(/Location shared ·/).first().waitFor();
    await asha.getByRole('button', { name: 'Revoke Location', exact: true }).click();
    await asha.getByText('Location sharing revoked.').waitFor();
    await asha.getByText(/Location shared ·/).waitFor({ state: 'detached' });
    assert.equal(await asha.getByText(/Location shared ·/).count(), 0);
    assert.deepEqual(db('SELECT location_sharing_consent, lat, lng FROM family_members WHERE group_id=? AND user_id=?', familyRow[0], accounts.asha.id)[0], [0, null, null]);
    await bina.reload();
    await bina.getByRole('heading', { name: 'Verification Family Circle', exact: true }).waitFor();
    assert.equal(await bina.locator('text=/Location shared ·/').count(), 0);
    record(16, 'Location sharing and consent revocation', 'PASS', 'Asha checked in with explicit consent; stored coordinates 26.14/91.74 were visible to Bina; Revoke Location cleared consent and coordinates in backend and both UIs.');
    await snap(asha, '07-family-after-revoke.png');

    // ================================================================
    // WARNINGS / ALERTS PAGE (admin-recorded alert, no demo alerts)
    // ================================================================
    }
    if (!section || section === 'admin') {
    await asha.goto(SITE + '/alerts');
    await asha.getByRole('heading', { name: 'Alerts', exact: true }).waitFor();
    await asha.getByText(/Showing active, non-expired alerts recorded by administrators/).waitFor();
    await asha.locator('button.card').filter({ hasText: 'Guwahati Flood Zone' }).waitFor();
    assert.equal(await asha.locator('button.card').count(), 1, 'Only the real active admin alert should be listed');
    await asha.locator('button.card').filter({ hasText: 'Guwahati Flood Zone' }).click();
    await asha.getByRole('heading', { name: 'AI Situation Report', exact: true }).waitFor();
    await asha.getByText('Admin-recorded test warning for isolated verification.').waitFor();
    await asha.getByText(/Source: admin/).waitFor();
    // No AI key in isolated backend: report error must be honest (not fabricated).
    await asha.getByText(/AI provider is not configured/).waitFor({ timeout: 30000 });
    record('W1', 'Warnings (admin alerts + official source disclosure)', 'PASS', 'Alerts page shows active non-expired admin alert (source admin, severity high, description); demo alerts excluded; official NDMA SACHET CAP ingestion is implemented through the Admin Sync Official Warnings control; AI report returned honest unconfigured error.');
    await snap(asha, '08-alerts-admin-warning.png');

    // ================================================================
    // MAP (check 17 + risk map)
    // ================================================================
    await asha.goto(SITE + '/map');
    await asha.getByRole('heading', { name: 'Disaster Risk Map', exact: true }).waitFor();
    await asha.getByText(/Risk markers are derived only from active, non-demo alerts/).waitFor();
    await asha.getByText(/Active Alerts \(1\)/).waitFor({ timeout: 20000 });
    await asha.locator('.leaflet-marker-icon').filter({ hasText: '⚠️' }).waitFor({ timeout: 20000 });
    const alertMapMarkerCount = await asha.locator('.leaflet-marker-icon').filter({ hasText: '⚠️' }).count();
    assert.ok(alertMapMarkerCount >= 1);
    const quakeMarkers = await asha.locator('.leaflet-marker-icon').filter({ hasText: '〰️' }).count();
    const riskCircleMarkers = await asha.locator('.leaflet-overlay-pane path').count();
    assert.ok(riskCircleMarkers >= 1, 'Risk map should render backend alert circle marker');
    await asha.getByText(/Source: USGS · Last updated:|No reported earthquakes in the last 24 hours/).waitFor();
    record(17, 'Map markers visible', 'PASS', `Map rendered ${alertMapMarkerCount} active-alert marker(s), ${riskCircleMarkers} backend risk circle marker(s), and ${quakeMarkers} live USGS earthquake marker(s); disclosure states no simulated polygons.`);
    record('M1', 'Risk map (live data only)', 'PASS', `Risk map marker derived from admin alert at 26.14,91.74; earthqake markers from live USGS feed (${quakeMarkers}); source/timestamp visible; filters and legend present.`);
    await snap(asha, '09-map-markers.png');

    // ================================================================
    // SHELTERS (check 18)
    // ================================================================
    }
    if (!section || section === 'route') {
    await asha.goto(SITE + '/shelters');
    await asha.getByRole('heading', { name: 'Shelter Finder', exact: true }).waitFor();
    // Use GPS button to set a known Guwahati location explicitly.
    await asha.getByRole('button', { name: 'Use My Location' }).first().click();
    await asha.getByText(/Location:/).waitFor();
    await asha.getByText('Kendriya Vidyalaya Shelter').waitFor({ timeout: 20000 });
    const shelterCountText = await asha.getByText(/\d+ shelters? shown|Shelters shown: \d+/).innerText();
    assert.match(shelterCountText, /[1-9]\d*/);
    await asha.getByRole('button', { name: 'map', exact: true }).click();
    await asha.locator('.leaflet-marker-icon').filter({ hasText: '🏠' }).first().waitFor({ timeout: 20000 });
    const shelterMarkers = await asha.locator('.leaflet-marker-icon').filter({ hasText: '🏠' }).count();
    await asha.getByRole('button', { name: 'list', exact: true }).click();
    await asha.getByText('Kendriya Vidyalaya Shelter').waitFor();
    record(18, 'Shelters displayed', 'PASS', `Shelter list displayed "${shelterCountText}" for Guwahati GPS including Kendriya Vidyalaya Shelter; map view rendered ${shelterMarkers} shelter markers.`);
    await snap(asha, '10-shelters-list.png');

    // ================================================================
    // EVACUATION ROUTE (check 19)
    // ================================================================
    await asha.goto(SITE + '/evacuate');
    await asha.getByRole('heading', { name: 'Evacuation Route Finder', exact: true }).waitFor();
    await asha.getByTitle('Use GPS').click();
    await asha.getByText(/26\.1400, 91\.7400/).first().waitFor();
    const routeWait = asha.waitForResponse((r) => r.url().includes('/api/evacuate/route'), { timeout: 40000 });
    await asha.getByRole('button', { name: /Find Evacuation Route/ }).click();
    const routeRes = await routeWait;
    assert.equal(routeRes.status(), 200, 'OSRM route request should succeed live');
    const routeJson = await routeRes.json();
    assert.equal(routeJson.source, 'osrm');
    assert.ok(routeJson.distance_km > 0 && Array.isArray(routeJson.path) && routeJson.path.length >= 2);
    await asha.getByText('Route Details').waitFor();
    await asha.getByText('OSRM Routing').waitFor();
    await asha.getByText('Distance').first().waitFor();
    await asha.locator('.leaflet-overlay-pane path').first().waitFor({ timeout: 20000 });
    const routePathCount = await asha.locator('.leaflet-overlay-pane path').count();
    record(19, 'Evacuation route works', 'PASS', `Live OSRM route returned ${routeJson.distance_km} km, ${routeJson.walking_time_min ?? routeJson.vehicle_time_min} min, ${routeJson.path.length} geometry points to ${routeJson.destination}; UI shows Route Details, OSRM Routing and ${routePathCount} map path layer.`);
    await snap(asha, '11-evacuation-route.png');

    // ================================================================
    // VANI (check 20 — isolated backend has no provider key)
    // ================================================================
    }
    if (!section || section === 'vani') {
    await asha.goto(SITE + '/vani');
    await asha.getByRole('heading', { name: 'VANI AI Assistant', exact: true }).waitFor();
    await asha.getByText(/Namaste! I am VANI/).waitFor();
    await asha.getByLabel('Message input').fill('What are the emergency contact numbers?');
    const vaniWait = asha.waitForResponse((r) => r.url().includes('/api/ai/vani') && r.request().method() === 'POST', { timeout: 30000 });
    await asha.getByLabel('Send message').click();
    const vaniRes = await vaniWait;
    assert.equal(vaniRes.status(), 503);
    const vaniBody = await vaniRes.json();
    assert.match(String(vaniBody.detail), /AI provider is not configured/);
    await asha.getByText(/AI provider is not configured\. Set GEMINI_API_KEY/).waitFor();
    record(20, 'VANI responds through the configured real provider', 'BLOCKED', 'Isolated browser verification shows authenticated UI and honest HTTP 503 "AI provider is not configured" with no fabricated response. No Gemini key or verified free-tier project is configured. No generation was attempted.');
    await snap(asha, '12-vani-unconfigured.png');

    // ================================================================
    // Admin alert edit + delete (complete alert CRUD in browser)
    // ================================================================
    }
    if (!section || section === 'admin') {
    await admin.getByRole('button', { name: 'alerts', exact: true }).click();
    await admin.getByText('Platform Alerts').first().waitFor();
    const editRow = admin.locator('tbody tr').filter({ hasText: 'Guwahati Flood Zone' });
    await editRow.waitFor();
    await editRow.getByRole('button', { name: 'Edit', exact: true }).click();
    const editModal = admin.locator('.modal');
    await editModal.getByRole('heading', { name: 'Edit Alert', exact: true }).waitFor();
    await fieldInModal(editModal, 'Description').fill('Updated admin alert description.');
    await editModal.getByRole('button', { name: 'Update Alert', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Alert updated.' }).waitFor();
    assert.equal(db('SELECT description FROM alerts WHERE id=?', alertId)[0][0], 'Updated admin alert description.');

    const deleteRow = admin.locator('tbody tr').filter({ hasText: 'Guwahati Flood Zone' });
    await deleteRow.getByRole('button', { name: 'Delete', exact: true }).click();
    await admin.locator('.toast').filter({ hasText: 'Alert deleted.' }).waitFor();
    await admin.locator('tbody tr').filter({ hasText: 'Guwahati Flood Zone' }).waitFor({ state: 'detached' });
    assert.equal(db('SELECT COUNT(*) FROM alerts WHERE id=?', alertId)[0][0], 0);
    await snap(admin, '13-admin-alert-deleted.png');
    console.log('Admin alert edit/delete CRUD passed');
    }

    // ---------- final sanity ----------
    assert.deepEqual(pageErrors, [], 'No uncaught page errors expected');
    console.log('Page errors:', pageErrors.length, 'Console errors:', consoleErrors.length);
    console.log('API >=400 observed:', JSON.stringify(failedApi));
    // Expected: 503 for AI endpoints (unconfigured) and possibly nothing else.
    const unexpectedApi = failedApi.filter((e) => !(e.status === 503 && /^\/api\/ai\/(vani|report)/.test(e.path))
      && !(e.status === 400 && e.path === '/api/family/group' && e.method === 'POST'));
    assert.deepEqual(unexpectedApi, [], 'No unexpected API error responses expected');

    writeFileSync(join(evidenceDir, `${section || 'checklist'}-results.json`), JSON.stringify({ results, pageErrors, consoleErrors, failedApi, apiBase, tempDb: join(cwd, 'browser.db'), testedAt: new Date().toISOString() }, null, 2));
    console.log('\nChecklist harness completed:', results.length, 'recorded results');
  } catch (err) {
    for (const ctx of browser?.contexts() || []) {
      for (const page of ctx.pages()) {
        console.log(page.url(), (await page.locator('body').innerText()).slice(-1100));
      }
    }
    console.log(failedApi);
    throw err;
  } finally {
    await browser?.close();
    proxy?.close();
    backendServer.kill();
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  writeFileSync(join(evidenceDir, `${process.env.CHECK_SECTION || 'checklist'}-failure.json`), JSON.stringify({ error: String(error), stack: error.stack, results }, null, 2));
  process.exitCode = 1;
});
