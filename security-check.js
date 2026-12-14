'use strict';

/*
 * TM HUB security regression check.
 * Run the app server first:  node server.js
 * Then run:                 node security-check.js
 *
 * Optional env:
 *   BASE_URL=http://localhost:4181
 */

const http = require('http');
const https = require('https');

const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4181}`;
const baseUrl = new URL(base);

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
    return;
  }
  failed += 1;
  failures.push({ name, detail });
  console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}

function request(rawPath, method = 'GET', timeout = 12000) {
  const isHttps = baseUrl.protocol === 'https:';
  const transport = isHttps ? https : http;
  const options = {
    protocol: baseUrl.protocol,
    hostname: baseUrl.hostname,
    port: baseUrl.port || (isHttps ? 443 : 80),
    path: rawPath,
    method,
    headers: {
      Host: baseUrl.host,
      'User-Agent': 'TM-HUB-Security-Check'
    }
  };

  return new Promise((resolve, reject) => {
    const req = transport.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, headers: res.headers, body });
      });
    });
    req.setTimeout(timeout, () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    req.end();
  });
}

function hasHeader(res, name, test) {
  const value = res.headers[name];
  return typeof value === 'string' && value.length > 0 && test(value);
}

function statusIs(res, allowed) {
  return allowed.includes(res.status);
}

function notInternalFile(res) {
  return statusIs(res, [400, 403, 404]) &&
    !/TM HUB running|createServer|require\('http'\)|process\.env/i.test(res.body);
}

(async () => {
  console.log(`TM HUB security check: ${base}`);

  let home;
  try {
    home = await request('/');
  } catch (error) {
    console.error(`\nCannot reach the server: ${error.message}`);
    console.error('Start it first with: node server.js');
    process.exit(1);
  }

  check('Home page returns 200', home.status === 200, `status ${home.status}`);
  check('No wildcard CORS', !home.headers['access-control-allow-origin'], String(home.headers['access-control-allow-origin'] || ''));
  check('No server version disclosure', !home.headers.server, String(home.headers.server || ''));
  check('No cookies set', !home.headers['set-cookie'], 'set-cookie present');

  check('CSP present', hasHeader(home, 'content-security-policy', (value) =>
    value.includes("default-src 'self'") &&
    value.includes("script-src 'self'") &&
    value.includes("frame-ancestors 'none'") &&
    value.includes("object-src 'none'") &&
    !value.includes("'unsafe-eval'")
  ));
  check('CSP blocks inline scripts', hasHeader(home, 'content-security-policy', (value) =>
    !/script-src[^;]*'unsafe-inline'/.test(value)
  ));
  check('CSP permits official YouTube iframe', hasHeader(home, 'content-security-policy', (value) =>
    value.includes('frame-src https://www.youtube.com')
  ));
  check('CSP permits map/YouTube API calls', hasHeader(home, 'content-security-policy', (value) =>
    value.includes('https://nominatim.openstreetmap.org') &&
    value.includes('https://www.googleapis.com') &&
    value.includes('https://overpass-api.de')
  ));
  check('CSP permits blob audio fetches', hasHeader(home, 'content-security-policy', (value) =>
    /connect-src[^;]*blob:/.test(value)
  ));
  check('CSP keeps map tiles same-origin', hasHeader(home, 'content-security-policy', (value) => {
    const connect = value.split(';').find((part) => part.trim().startsWith('connect-src')) || '';
    return connect.includes("'self'") &&
      !connect.includes('tile.openstreetmap') &&
      !connect.includes('cartocdn') &&
      !connect.includes('arcgisonline');
  }));

  check('X-Content-Type-Options nosniff', home.headers['x-content-type-options'] === 'nosniff');
  check('X-Frame-Options DENY', home.headers['x-frame-options'] === 'DENY');
  check('Referrer-Policy strict', hasHeader(home, 'referrer-policy', (value) => value.includes('strict-origin')));
  check('Permissions-Policy restricts devices', hasHeader(home, 'permissions-policy', (value) =>
    value.includes('camera=(self)') && value.includes('microphone=()')
  ));
  check('Cross-Origin-Opener-Policy set', hasHeader(home, 'cross-origin-opener-policy', (value) => value.startsWith('same-origin')));
  check('Cross-Origin-Resource-Policy set', hasHeader(home, 'cross-origin-resource-policy', (value) => value.length > 0));
  check('Robots noindex', hasHeader(home, 'x-robots-tag', (value) => value.includes('noindex')));

  const head = await request('/', 'HEAD');
  check('HEAD returns 200', head.status === 200, `status ${head.status}`);
  check('HEAD returns no body', head.body === '');
  check('HEAD includes security headers', hasHeader(head, 'content-security-policy', (value) => value.includes("default-src 'self'")));

  const html = home.body;
  check('No inline <script> without src', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
  check('No inline event handlers', !/\son[a-z]+\s*=/i.test(html));
  check('No javascript: URLs', !/(?:href|src)\s*=\s*["']javascript:/i.test(html));

  const app = await request('/js/app.js');
  check('App JS loads', app.status === 200, `status ${app.status}`);
  check('App JS has no eval()', !/\beval\s*\(/.test(app.body));
  check('App JS has no new Function()', !/\bnew\s+Function\s*\(/.test(app.body));
  check('App JS has no document.write()', !/\bdocument\.write\s*\(/.test(app.body));
  check('App JS has no dynamic innerHTML from template data', !/innerHTML\s*=\s*`/.test(app.body));

  const sw = await request('/sw.js');
  check('Service worker loads', sw.status === 200, `status ${sw.status}`);
  check('Service worker is not cached', hasHeader(sw, 'cache-control', (value) => value.includes('no-cache')));
  check('Service worker is JavaScript', String(sw.headers['content-type'] || '').includes('javascript'));

  const manifest = await request('/manifest.webmanifest');
  let manifestJson = null;
  try { manifestJson = JSON.parse(manifest.body); } catch (error) { /* checked below */ }
  check('Manifest loads', manifest.status === 200, `status ${manifest.status}`);
  check('Manifest is valid JSON', Boolean(manifestJson));
  check('Manifest has TM HUB name', Boolean(manifestJson && String(manifestJson.name || '').includes('TM HUB')));
  check('Manifest is not cached', hasHeader(manifest, 'cache-control', (value) => value.includes('no-cache')));
  check('Manifest has install icons', Boolean(manifestJson &&
    Array.isArray(manifestJson.icons) &&
    manifestJson.icons.some((entry) => entry.sizes === '1024x1024' && entry.purpose === 'any') &&
    manifestJson.icons.some((entry) => entry.purpose === 'maskable')));
  check('Home uses the new logo', html.includes('class="brand-logo"') && html.includes('icons/icon-192.png'));
  check('App JS has no external window.open', !/window\.open\s*\(/.test(app.body));

  const icon = await request('/icons/icon-512.png');
  check('Icon loads as PNG', icon.status === 200 && String(icon.headers['content-type'] || '').includes('image/png'));

  for (const blocked of [
    '/server.js',
    '/security-check.js',
    '/README.md',
    '/package.json',
    '/.env',
    '/.git/config',
    '/Thumbs.db',
    '/css/../server.js',
    '/css/%2e%2e/server.js'
  ]) {
    const res = await request(blocked);
    check(`Blocked internal file ${blocked}`, notInternalFile(res), `status ${res.status}`);
  }

  for (const attack of [
    '/../server.js',
    '/..%2fserver.js',
    '/%2e%2e/server.js',
    '/%2e%2e%2fserver.js',
    '/%2e%2e%5cserver.js',
    '/..%5cserver.js',
    '/%252e%252e%252fserver.js',
    '/css/../../server.js',
    '/css/%2e%2e/%2e%2e/server.js',
    '/%2e%2e/%2e%2e/Windows/win.ini',
    '/%00',
    '/index.html%00.css'
  ]) {
    const res = await request(attack);
    check(`Traversal blocked ${attack}`, notInternalFile(res), `status ${res.status}`);
  }

  const longUrl = `/${'a'.repeat(3000)}`;
  const longRes = await request(longUrl);
  check('Overlong URL rejected', statusIs(longRes, [400, 414, 431]), `status ${longRes.status}`);

  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const res = await request('/', method);
    check(`${method} rejected`, res.status === 405, `status ${res.status}`);
    if (res.status === 405) {
      check(`${method} advertises GET/HEAD`, String(res.headers.allow || '').includes('GET') && String(res.headers.allow || '').includes('HEAD'));
    }
  }

  const missing = await request('/this-file-does-not-exist.txt');
  check('404 is returned for missing file', missing.status === 404, `status ${missing.status}`);
  check('404 still has security headers', hasHeader(missing, 'content-security-policy', (value) => value.includes("default-src 'self'")));
  check('404 is not cached', hasHeader(missing, 'cache-control', (value) => value.includes('no-store')));

  const reflected = await request('/?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E');
  check('Query is not reflected into HTML', !reflected.body.includes('<script>alert(1)</script>'));

  // ---------- Nearby places API ----------
  const poisMissing = await request('/api/pois');
  check('POI API rejects missing coordinates', poisMissing.status === 400, `status ${poisMissing.status}`);
  check('POI API returns JSON', String(poisMissing.headers['content-type'] || '').includes('application/json'));
  check('POI API rejects bad latitude', (await request('/api/pois?lat=999&lng=46.6&radius=1500')).status === 400);
  check('POI API rejects bad longitude', (await request('/api/pois?lat=24.7&lng=999&radius=1500')).status === 400);
  check('POI API rejects tiny radius', (await request('/api/pois?lat=24.7&lng=46.6&radius=1')).status === 400);
  check('POI API rejects huge radius', (await request('/api/pois?lat=24.7&lng=46.6&radius=999999')).status === 400);
  const poisPost = await request('/api/pois?lat=24.7&lng=46.6&radius=1500', 'POST');
  check('POI API rejects POST', poisPost.status === 405, `status ${poisPost.status}`);
  check('POI API has no wildcard CORS', !poisMissing.headers['access-control-allow-origin']);
  check('POI API does not leak internals', !/createServer|require\('http'\)|process\.env|overpass\.private\.coffee/i.test(poisMissing.body));

  // ---------- YouTube feed API ----------
  const feedMissing = await request('/api/youtube/feed');
  check('Feed API rejects missing channel', feedMissing.status === 400, `status ${feedMissing.status}`);
  check('Feed API returns JSON', String(feedMissing.headers['content-type'] || '').includes('application/json'));
  check('Feed API rejects path-like channel', (await request('/api/youtube/feed?channel=..%2F..%2Fetc%2Fpasswd')).status === 400);
  check('Feed API rejects short channel', (await request('/api/youtube/feed?channel=UC123')).status === 400);
  const feedPost = await request('/api/youtube/feed?channel=UC_x5XG1OV2P6uZZ5FSM9Ttw', 'POST');
  check('Feed API rejects POST', feedPost.status === 405, `status ${feedPost.status}`);
  check('Feed API has no wildcard CORS', !feedMissing.headers['access-control-allow-origin']);
  check('Feed API does not leak internals', !/createServer|require\('http'\)|process\.env|youtube\.com\/feeds/i.test(feedMissing.body));

  // ---------- YouTube search API ----------
  const searchMissing = await request('/api/youtube/search');
  check('Search API rejects missing query', searchMissing.status === 400, `status ${searchMissing.status}`);
  check('Search API returns JSON', String(searchMissing.headers['content-type'] || '').includes('application/json'));
  check('Search API rejects overlong query', (await request(`/api/youtube/search?q=${'a'.repeat(201)}`)).status === 400);
  check('Search API rejects control chars in cursor', (await request('/api/youtube/search?q=test&cursor=%00%01')).status === 400);
  const searchPost = await request('/api/youtube/search?q=test', 'POST');
  check('Search API rejects POST', searchPost.status === 405, `status ${searchPost.status}`);
  check('Search API has no wildcard CORS', !searchMissing.headers['access-control-allow-origin']);
  check('Search API does not leak internals', !/createServer|require\('http'\)|process\.env|youtubei\/v1\/search/i.test(searchMissing.body));

  // ---------- Tile proxy (same-origin map tiles) ----------
  const tileOk = await request('/api/tiles/osm/0/0/0.png');
  check('Tile proxy serves an image', tileOk.status === 200 && /^image\//.test(String(tileOk.headers['content-type'] || '')), `status ${tileOk.status}`);
  check('Tile proxy sets long cache', hasHeader(tileOk, 'cache-control', (value) => value.includes('max-age')));
  check('Tile proxy rejects unknown provider', (await request('/api/tiles/evil/0/0/0.png')).status === 404);
  check('Tile proxy rejects too-high zoom', (await request('/api/tiles/osm/20/0/0.png')).status === 400);
  check('Tile proxy rejects out-of-range tile', (await request('/api/tiles/osm/2/9/9.png')).status === 400);
  check('Tile proxy rejects non-numeric tile', (await request('/api/tiles/osm/1/a/0.png')).status === 400);
  check('Tile proxy rejects path traversal', (await request('/api/tiles/osm/..%2f..%2fserver.js')).status === 400);
  check('Tile proxy rejects POST', (await request('/api/tiles/osm/0/0/0.png', 'POST')).status === 405);
  check('Tile proxy has no wildcard CORS', !tileOk.headers['access-control-allow-origin']);
  check('Tile proxy does not leak internals', !/createServer|require\('http'\)|process\.env|tile\.openstreetmap|arcgisonline/i.test(tileOk.body));

  const rows = [
    `Passed: ${passed}`,
    `Failed: ${failed}`
  ];
  console.log(`\n${rows.join('  |  ')}`);

  if (failed) {
    console.log('\nFailures:');
    failures.forEach((failure) => {
      console.log(`- ${failure.name}${failure.detail ? ` — ${failure.detail}` : ''}`);
    });
    process.exitCode = 1;
  } else {
    console.log('All security checks passed.');
  }
})().catch((error) => {
  console.error(`Security check crashed: ${error.stack || error.message}`);
  process.exit(1);
});
