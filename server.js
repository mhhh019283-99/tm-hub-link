'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = fs.realpathSync(__dirname);
const port = Number(process.env.PORT || 4181);
const host = process.env.HOST || '0.0.0.0';
const MAX_URL_LENGTH = 2048;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = Math.max(60, Number(process.env.RATE_LIMIT_MAX || 900));
const RATE_LIMIT_ENABLED = process.env.RATE_LIMIT !== 'off';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.txt': 'text/plain; charset=utf-8'
};

// These headers are sent with every response, including errors.
// The CSP allows only local scripts. Camera streams are the only reason
// images/media may come from a local http:// camera address.
const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: http: https:",
    "font-src 'self'",
    "media-src 'self' blob: data: http: https:",
    'connect-src \'self\' blob: https://nominatim.openstreetmap.org https://overpass-api.de https://overpass.kumi.systems https://overpass.private.coffee https://overpass.openstreetmap.fr https://www.googleapis.com',
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
    "worker-src 'self'",
    "manifest-src 'self'"
  ].join('; '),
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(self), fullscreen=(self "https://www.youtube.com" "https://www.youtube-nocookie.com"), payment=(), usb=(), bluetooth=(), serial=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '0',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'X-Robots-Tag': 'noindex, nofollow, noarchive'
});

const BLOCKED_NAMES = new Set([
  'server.js',
  'security-check.js',
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  '.env',
  '.gitignore',
  '.gitattributes',
  'thumbs.db',
  'desktop.ini'
]);

const BLOCKED_EXTENSIONS = new Set([
  '.md', '.markdown', '.log', '.bak', '.old', '.orig',
  '.ini', '.ps1', '.bat', '.cmd', '.sh', '.yml', '.yaml', '.env'
]);

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

const rateBuckets = new Map();
const apiBuckets = new Map();
const poiCache = new Map();
const feedCache = new Map();
const searchCache = new Map();
const tileCache = new Map();
const geocodeCache = new Map();
const POI_CACHE_TTL = 10 * 60 * 1000;
const GEOCODE_CACHE_TTL = 10 * 60 * 1000;
const FEED_CACHE_TTL = 5 * 60 * 1000;
const SEARCH_CACHE_TTL = 5 * 60 * 1000;
const TILE_CACHE_TTL = 6 * 60 * 60 * 1000;
const API_POI_MAX = 40;
const API_FEED_MAX = 80;
const API_SEARCH_MAX = 60;
const API_GEOCODE_MAX = 60;
const API_TILE_MAX = Math.max(300, Number(process.env.TILE_RATE_LIMIT_MAX || 2400));
const YOUTUBE_SEARCH_URL = 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false';
const YOUTUBE_WEB_CLIENT = Object.freeze({
  clientName: 'WEB',
  clientVersion: '2.20240101.00.00',
  hl: 'ar',
  gl: 'SA'
});

// Same-origin tile proxy. Phones that cannot reach external tile hosts
// (some mobile networks block *cartocdn.com / *openstreetmap.org) still get
// map tiles because they are fetched by this server over its own connection.
const TILE_PROVIDERS = Object.freeze({
  osm: {
    host: 'a.tile.openstreetmap.fr',
    maxZoom: 19,
    url: (z, x, y) => `https://a.tile.openstreetmap.fr/osmfr/${z}/${x}/${y}.png`
  },
  esri: {
    host: 'server.arcgisonline.com',
    maxZoom: 16,
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`
  }
});
const TILE_MAX_BYTES = 512 * 1024;
const TILE_CACHE_MAX_COUNT = 1200;
const TILE_CACHE_MAX_BYTES = 24 * 1024 * 1024;
const TILE_FETCH_TIMEOUT = 9000;
let tileCacheBytes = 0;

function isApiLimited(req, bucketName, max) {
  const key = `${bucketName}:${req.socket.remoteAddress || 'unknown'}`;
  const now = Date.now();
  let bucket = apiBuckets.get(key);
  if (!bucket || now - bucket.start >= RATE_WINDOW_MS) {
    bucket = { start: now, count: 0 };
    apiBuckets.set(key, bucket);
    if (apiBuckets.size > 5000) {
      apiBuckets.clear();
      apiBuckets.set(key, bucket);
    }
  }
  bucket.count += 1;
  return bucket.count > max;
}

function isRateLimited(req) {
  if (!RATE_LIMIT_ENABLED) return false;
  const key = req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start >= RATE_WINDOW_MS) {
    bucket = { start: now, count: 0 };
    rateBuckets.set(key, bucket);
    if (rateBuckets.size > 5000) {
      rateBuckets.clear();
      rateBuckets.set(key, bucket);
    }
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (now - bucket.start >= RATE_WINDOW_MS) rateBuckets.delete(key);
  }
  for (const [key, bucket] of apiBuckets) {
    if (now - bucket.start >= RATE_WINDOW_MS) apiBuckets.delete(key);
  }
  for (const [key, entry] of poiCache) {
    if (now - entry.at > POI_CACHE_TTL) poiCache.delete(key);
  }
  for (const [key, entry] of feedCache) {
    if (now - entry.at > FEED_CACHE_TTL) feedCache.delete(key);
  }
  for (const [key, entry] of searchCache) {
    if (now - entry.at > SEARCH_CACHE_TTL) searchCache.delete(key);
  }
  for (const [key, entry] of tileCache) {
    if (now - entry.at > TILE_CACHE_TTL) {
      tileCache.delete(key);
      tileCacheBytes -= entry.buffer.length;
    }
  }
  if (tileCacheBytes < 0) tileCacheBytes = 0;
}, RATE_WINDOW_MS);
cleanupTimer.unref();

function isInsideRoot(candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function safePath(urlPath) {
  if (typeof urlPath !== 'string' || urlPath.length > MAX_URL_LENGTH || urlPath.includes('\0')) {
    return null;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch (error) {
    return null;
  }

  if (!decoded || decoded.includes('\0')) return null;

  const normalized = path.normalize(decoded).replace(/^([/\\])+/, '');
  if (!normalized || normalized === '.' || normalized === '..') return null;

  const segments = normalized.split(/[\\/]+/);
  for (const segment of segments) {
    if (!segment) return null;
    if (segment.startsWith('.') || segment.endsWith('.') || segment.endsWith(' ')) return null;
    if (segment.includes(':') || /[<>"|?*]/.test(segment)) return null;
    if (WINDOWS_RESERVED.test(segment)) return null;
  }

  const baseName = segments[segments.length - 1].toLowerCase();
  if (BLOCKED_NAMES.has(baseName)) return null;
  if (BLOCKED_EXTENSIONS.has(path.extname(baseName))) return null;

  const full = path.resolve(root, normalized);
  if (!isInsideRoot(full)) return null;
  return full;
}

function isSecureRequest(req) {
  if (req.socket && req.socket.encrypted) return true;
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return forwarded === 'https';
}

function sendText(res, status, message, extraHeaders = {}) {
  const body = Buffer.from(message, 'utf8');
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  if (res.req && isSecureRequest(res.req)) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(status, headers);
  res.end(res.req && res.req.method === 'HEAD' ? undefined : body);
}

function sendFile(res, filePath, req) {
  fs.realpath(filePath, (realError, realPath) => {
    if (realError || !isInsideRoot(realPath)) {
      sendText(res, 404, 'Not found');
      return;
    }

    fs.stat(realPath, (statError, stat) => {
      if (statError || !stat.isFile()) {
        sendText(res, 404, 'Not found');
        return;
      }

      const ext = path.extname(realPath).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const isHtml = ext === '.html';
      const isServiceWorker = path.basename(realPath) === 'sw.js';
      const isDevAsset = ext === '.js' || ext === '.css';

      const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': type,
        'Content-Length': stat.size,
        'Cache-Control': isHtml || isServiceWorker || isDevAsset ? 'no-cache' : 'public, max-age=3600'
      };

      if (ext === '.webmanifest') headers['Cache-Control'] = 'no-cache';
      if (isSecureRequest(req)) {
        headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
      }

      res.writeHead(200, headers);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(realPath);
      stream.on('error', () => {
        if (!res.headersSent) sendText(res, 500, 'Internal server error');
        else res.destroy();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    });
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  };
  if (res.req && isSecureRequest(res.req)) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(status, headers);
  res.end(res.req && res.req.method === 'HEAD' ? undefined : body);
}

function cacheSet(map, key, value, ttl, maxSize) {
  const now = Date.now();
  map.set(key, { at: now, value });
  for (const [entryKey, entry] of map) {
    if (now - entry.at > ttl) map.delete(entryKey);
  }
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

async function fetchText(url, options = {}, timeoutMs = 25000, maxBytes = 2 * 1024 * 1024) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      ...options,
      signal: controller.signal
    });
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('Response too large');
    }
    return { status: response.status, ok: response.ok, text };
  } finally {
    clearTimeout(timer);
  }
}

const POI_LABELS = Object.freeze({
  hotel: 'فندق', motel: 'موتيل', hostel: 'نزل', guest_house: 'بيت ضيافة',
  apartment: 'شقق فندقية', resort: 'منتجع', attraction: 'معلم سياحي',
  restaurant: 'مطعم', cafe: 'مقهى', fast_food: 'وجبات سريعة', food_court: 'مطاعم',
  pharmacy: 'صيدلية', hospital: 'مستشفى', clinic: 'عيادة', doctors: 'طبيب', dentist: 'أسنان',
  bank: 'بنك', atm: 'صراف آلي', fuel: 'محطة وقود', parking: 'موقف سيارات',
  police: 'شرطة', post_office: 'بريد', bus_station: 'موقف حافلات', townhall: 'بلدية',
  school: 'مدرسة', university: 'جامعة', mosque: 'مسجد', place_of_worship: 'دار عبادة',
  cinema: 'سينما', theatre: 'مسرح', marketplace: 'سوق', library: 'مكتبة',
  park: 'حديقة', fitness_centre: 'نادٍ رياضي', stadium: 'ملعب', sports_centre: 'مركز رياضي',
  supermarket: 'سوبرماركت', convenience: 'بقالة', mall: 'مركز تجاري', clothes: 'متجر ملابس',
  electronics: 'إلكترونيات', bakery: 'مخبز', butcher: 'ملحمة', car: 'معرض سيارات',
  jewelry: 'مجوهرات', mobile_phone: 'جوالات', furniture: 'أثاث', hardware: 'أدوات',
  chemist: 'صيدلية', books: 'مكتبة كتب', sports: 'رياضة', toys: 'ألعاب', gift: 'هدايا'
});

const POI_LABELS_EN = Object.freeze({
  hotel: 'Hotel', motel: 'Motel', hostel: 'Hostel', guest_house: 'Guest house',
  apartment: 'Serviced apartments', resort: 'Resort', attraction: 'Attraction',
  restaurant: 'Restaurant', cafe: 'Cafe', fast_food: 'Fast food', food_court: 'Food court',
  pharmacy: 'Pharmacy', hospital: 'Hospital', clinic: 'Clinic', doctors: 'Doctor', dentist: 'Dentist',
  bank: 'Bank', atm: 'ATM', fuel: 'Fuel station', parking: 'Parking',
  police: 'Police', post_office: 'Post office', bus_station: 'Bus station', townhall: 'Municipality',
  school: 'School', university: 'University', mosque: 'Mosque', place_of_worship: 'Place of worship',
  cinema: 'Cinema', theatre: 'Theatre', marketplace: 'Market', library: 'Library',
  park: 'Park', fitness_centre: 'Gym', stadium: 'Stadium', sports_centre: 'Sports centre',
  supermarket: 'Supermarket', convenience: 'Convenience store', mall: 'Mall', clothes: 'Clothing store',
  electronics: 'Electronics', bakery: 'Bakery', butcher: 'Butcher', car: 'Car dealer',
  jewelry: 'Jewellery', mobile_phone: 'Mobile phones', furniture: 'Furniture', hardware: 'Hardware',
  chemist: 'Pharmacy', books: 'Bookstore', sports: 'Sports', toys: 'Toys', gift: 'Gifts'
});

function poiLabel(tags, lang = 'ar') {
  const labels = lang === 'en' ? POI_LABELS_EN : POI_LABELS;
  const raw = tags.tourism || tags.amenity || tags.shop || tags.leisure;
  if (raw) return labels[raw] || (lang === 'en' ? 'Place' : 'مكان');
  if (tags.historic) return lang === 'en' ? 'Historic site' : 'معلم تاريخي';
  return lang === 'en' ? 'Place' : 'مكان';
}

function poiGroup(tags) {
  if (tags.shop) return 'shops';
  if (['hotel', 'motel', 'hostel', 'guest_house', 'apartment', 'resort'].includes(tags.tourism)) return 'hotels';
  if (['restaurant', 'cafe', 'fast_food', 'food_court'].includes(tags.amenity)) return 'food';
  if (['pharmacy', 'hospital', 'clinic', 'doctors', 'dentist'].includes(tags.amenity)) return 'health';
  if (['bank', 'atm', 'fuel', 'parking', 'police', 'post_office', 'bus_station', 'townhall'].includes(tags.amenity)) return 'services';
  if (['cinema', 'theatre', 'marketplace', 'library'].includes(tags.amenity)) return 'fun';
  if (['park', 'fitness_centre', 'stadium', 'sports_centre'].includes(tags.leisure)) return 'fun';
  if (tags.historic || tags.tourism === 'attraction') return 'landmark';
  if (['school', 'university', 'mosque', 'place_of_worship'].includes(tags.amenity)) return 'public';
  return 'other';
}

function cleanText(value, maxLength = 160) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function poiQuery(lat, lng, radius) {
  const around = `(around:${radius},${lat},${lng})`;
  return '[out:json][timeout:25];(' +
    `nwr["name"]["shop"]${around};` +
    `nwr["name"]["tourism"~"hotel|motel|guest_house|hostel|apartment|resort|attraction"]${around};` +
    `nwr["name"]["amenity"~"restaurant|cafe|fast_food|food_court|pharmacy|hospital|clinic|doctors|dentist|bank|atm|fuel|parking|police|post_office|bus_station|townhall|school|university|mosque|place_of_worship|cinema|theatre|marketplace|library"]${around};` +
    `nwr["name"]["leisure"~"park|fitness_centre|stadium|sports_centre"]${around};` +
    `nwr["name"]["historic"]${around};` +
    ');out center 400;';
}

function parsePoi(elements, lang = 'ar') {
  const result = [];
  const seen = new Set();
  for (const item of elements) {
    const tags = item && item.tags ? item.tags : null;
    if (!tags) continue;
    const lat = Number(item.lat ?? (item.center && item.center.lat));
    const lng = Number(item.lon ?? (item.center && item.center.lon));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;

    const preferred = lang === 'en'
      ? (tags['name:en'] || tags.name || tags.brand)
      : (tags['name:ar'] || tags.name || tags.brand);
    const name = cleanText(preferred, 140);
    if (!name) continue;
    const id = `${item.type || 'node'}/${item.id || `${lat},${lng}`}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const address = cleanText([
      tags['addr:street'],
      tags['addr:housenumber'],
      tags['addr:district'] || tags['addr:city']
    ].filter(Boolean).join(' · '), 180);

    result.push({
      id,
      lat,
      lng,
      name,
      label: poiLabel(tags, lang),
      group: poiGroup(tags),
      address,
      phone: cleanText(tags.phone || tags['contact:phone'], 40)
    });
  }
  return result;
}

async function handlePois(requestUrl, res) {
  if (isApiLimited(res.req, 'pois', API_POI_MAX)) {
    sendJson(res, 429, { error: 'rate_limited', message: 'طلبات الأماكن كثيرة. انتظر دقيقة.' }, { 'Retry-After': '60' });
    return;
  }

  const lat = Number(requestUrl.searchParams.get('lat'));
  const lng = Number(requestUrl.searchParams.get('lng'));
  const radiusRaw = Number(requestUrl.searchParams.get('radius'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    sendJson(res, 400, { error: 'bad_coordinates' });
    return;
  }
  if (!Number.isFinite(radiusRaw) || radiusRaw < 100 || radiusRaw > 8000) {
    sendJson(res, 400, { error: 'bad_radius' });
    return;
  }

  const lang = requestUrl.searchParams.get('lang') === 'en' ? 'en' : 'ar';
  const radius = Math.round(radiusRaw / 50) * 50;
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${radius},${lang}`;
  const cached = poiCache.get(cacheKey);
  if (cached && Date.now() - cached.at < POI_CACHE_TTL) {
    sendJson(res, 200, { ...cached.value, cached: true });
    return;
  }

  const query = poiQuery(lat.toFixed(6), lng.toFixed(6), radius);
  const endpoints = [
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  let parsed = null;
  let source = null;
  for (const endpoint of endpoints) {
    try {
      const response = await fetchText(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'TM-HUB/1.1 (local PWA)'
        },
        body: `data=${encodeURIComponent(query)}`
      }, 26000);
      if (!response.ok) continue;
      const data = JSON.parse(response.text);
      if (!data || !Array.isArray(data.elements)) continue;
      parsed = parsePoi(data.elements, lang);
      source = new URL(endpoint).hostname;
      break;
    } catch (error) {
      // Try the next mirror.
    }
  }

  if (!parsed) {
    sendJson(res, 503, {
      error: 'overpass_unavailable',
      message: 'خدمة أسماء الأماكن غير متاحة الآن. جرّب بعد قليل.'
    });
    return;
  }

  const payload = { count: parsed.length, source, lang, elements: parsed };
  cacheSet(poiCache, cacheKey, payload, POI_CACHE_TTL, 120);
  sendJson(res, 200, { ...payload, cached: false });
}

async function handleGeocode(requestUrl, res) {
  if (isApiLimited(res.req, 'geocode', API_GEOCODE_MAX)) {
    sendJson(res, 429, { error: 'rate_limited', message: 'طلبات البحث كثيرة. انتظر دقيقة.' }, { 'Retry-After': '60' });
    return;
  }

  const query = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 160);
  if (!query) {
    sendJson(res, 400, { error: 'bad_query' });
    return;
  }
  const lang = requestUrl.searchParams.get('lang') === 'en' ? 'en' : 'ar';
  const limitRaw = Number(requestUrl.searchParams.get('limit'));
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(8, Math.round(limitRaw))) : 8;
  const cacheKey = `${lang}|${limit}|${query.toLowerCase()}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached && Date.now() - cached.at < GEOCODE_CACHE_TTL) {
    sendJson(res, 200, { ...cached.value, cached: true });
    return;
  }

  const url = 'https://nominatim.openstreetmap.org/search' +
    `?format=jsonv2&addressdetails=1&limit=${limit}&accept-language=${lang}&q=${encodeURIComponent(query)}`;

  try {
    const response = await fetchText(url, {
      headers: {
        'Accept': 'application/json',
        'Accept-Language': lang,
        'User-Agent': 'TM-HUB/1.1 (local PWA; geocode proxy)'
      }
    }, 15000);
    if (!response.ok) {
      sendJson(res, 502, { error: 'geocode_unavailable' });
      return;
    }
    const data = JSON.parse(response.text);
    if (!Array.isArray(data)) {
      sendJson(res, 502, { error: 'geocode_bad_response' });
      return;
    }
    const results = data.slice(0, limit).map((item) => {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return {
        name: cleanText(item.name || item.display_name, 200),
        display_name: cleanText(item.display_name, 300),
        lat,
        lon,
        class: cleanText(item.class, 40),
        type: cleanText(item.type, 40)
      };
    }).filter(Boolean);

    const payload = { count: results.length, lang, results };
    cacheSet(geocodeCache, cacheKey, payload, GEOCODE_CACHE_TTL, 120);
    sendJson(res, 200, { ...payload, cached: false });
  } catch (error) {
    sendJson(res, 502, { error: 'geocode_unavailable' });
  }
}

function decodeXml(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (match, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseYouTubeFeed(xml, channelId) {
  const head = xml.split('<entry>')[0];
  const channelTitleMatch = head.match(/<title>([\s\S]*?)<\/title>/);
  const channelTitle = cleanText(decodeXml(channelTitleMatch ? channelTitleMatch[1] : ''), 120);
  const items = [];

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  for (const entry of entries.slice(0, 15)) {
    const idMatch = entry.match(/<yt:videoId>\s*([A-Za-z0-9_-]{11})\s*<\/yt:videoId>/);
    if (!idMatch) continue;
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);
    const thumbMatch = entry.match(/<media:thumbnail[^>]*\burl="([^"]+)"/);
    const viewsMatch = entry.match(/<media:statistics[^>]*\bviews="(\d+)"/);
    const authorMatch = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/);

    let thumbnail = '';
    if (thumbMatch) {
      try {
        const thumbUrl = new URL(decodeXml(thumbMatch[1]));
        if (thumbUrl.protocol === 'https:' &&
            (thumbUrl.hostname === 'i.ytimg.com' || thumbUrl.hostname.endsWith('.ytimg.com'))) {
          thumbnail = thumbUrl.href;
        }
      } catch (error) {
        // Ignore malformed thumbnail URLs.
      }
    }

    items.push({
      id: idMatch[1],
      title: cleanText(decodeXml(titleMatch ? titleMatch[1] : ''), 300),
      published: cleanText(publishedMatch ? publishedMatch[1] : '', 40),
      thumbnail,
      views: viewsMatch ? Number(viewsMatch[1]) : null,
      channelTitle: cleanText(decodeXml(authorMatch ? authorMatch[1] : channelTitle), 120)
    });
  }

  return { channel: { id: channelId, title: channelTitle }, items };
}

async function handleYouTubeFeed(requestUrl, res) {
  if (isApiLimited(res.req, 'feed', API_FEED_MAX)) {
    sendJson(res, 429, { error: 'rate_limited' });
    return;
  }

  const channel = String(requestUrl.searchParams.get('channel') || '').trim();
  if (!/^UC[A-Za-z0-9_-]{20,30}$/.test(channel)) {
    sendJson(res, 400, { error: 'bad_channel' });
    return;
  }

  const cached = feedCache.get(channel);
  if (cached && Date.now() - cached.at < FEED_CACHE_TTL) {
    sendJson(res, 200, { ...cached.value, cached: true });
    return;
  }

  try {
    const response = await fetchText(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel)}`,
      { headers: { 'Accept': 'application/atom+xml, application/xml, text/xml', 'User-Agent': 'Mozilla/5.0 TM-HUB/1.1' } },
      15000,
      1024 * 1024
    );
    if (!response.ok) {
      sendJson(res, response.status === 404 ? 404 : 502, { error: 'feed_unavailable' });
      return;
    }

    const parsed = parseYouTubeFeed(response.text, channel);
    if (!parsed.items.length) {
      sendJson(res, 502, { error: 'feed_empty' });
      return;
    }

    cacheSet(feedCache, channel, parsed, FEED_CACHE_TTL, 200);
    sendJson(res, 200, { ...parsed, cached: false });
  } catch (error) {
    sendJson(res, 503, { error: 'feed_unavailable' });
  }
}

function youtubeRunsText(value) {
  if (!value || typeof value !== 'object') return '';
  if (typeof value.simpleText === 'string') return value.simpleText;
  if (Array.isArray(value.runs)) {
    return value.runs.map((run) => (run && typeof run.text === 'string' ? run.text : '')).join('');
  }
  return '';
}

function isAllowedYouTubeThumbnail(value) {
  try {
    const parsed = new URL(String(value || ''));
    return parsed.protocol === 'https:' &&
      (parsed.hostname === 'i.ytimg.com' ||
        parsed.hostname === 'img.youtube.com' ||
        parsed.hostname.endsWith('.ytimg.com'));
  } catch (error) {
    return false;
  }
}

function parseYouTubeSearch(payload) {
  const items = [];
  const seen = new Set();
  let next = '';

  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 60) return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, depth + 1));
      return;
    }

    if (node.videoRenderer) {
      const video = node.videoRenderer;
      const id = String(video.videoId || '');
      if (/^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        seen.add(id);
        const title = cleanText(youtubeRunsText(video.title), 300);
        const channel = cleanText(
          youtubeRunsText(video.longBylineText) ||
          youtubeRunsText(video.ownerText) ||
          youtubeRunsText(video.shortBylineText),
          120
        );
        const thumbs = video.thumbnail && Array.isArray(video.thumbnail.thumbnails)
          ? video.thumbnail.thumbnails
          : [];
        let thumbnail = '';
        for (const thumb of thumbs) {
          if (thumb && isAllowedYouTubeThumbnail(thumb.url)) thumbnail = thumb.url;
        }
        if (!thumbnail) thumbnail = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

        const viewsText = youtubeRunsText(video.viewCountText);
        const normalizedViews = String(viewsText || '')
          .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
          .replace(/[^\d]/g, '');
        const views = normalizedViews ? Number(normalizedViews) : null;

        items.push({
          id,
          title: title || 'فيديو',
          channelTitle: channel || 'YouTube',
          thumbnail,
          published: cleanText(youtubeRunsText(video.publishedTimeText), 40),
          views: Number.isFinite(views) ? views : null
        });
      }
    }

    const continuation = node.continuationItemRenderer &&
      node.continuationItemRenderer.continuationEndpoint &&
      node.continuationItemRenderer.continuationEndpoint.continuationCommand;
    if (!next && continuation && typeof continuation.token === 'string') {
      next = continuation.token;
    }

    for (const key of Object.keys(node)) walk(node[key], depth + 1);
  };

  walk(payload);
  return { items, next };
}

async function handleYouTubeSearch(requestUrl, res) {
  if (isApiLimited(res.req, 'search', API_SEARCH_MAX)) {
    sendJson(res, 429, { error: 'rate_limited' });
    return;
  }

  const rawQuery = String(requestUrl.searchParams.get('q') || '').trim();
  if (!rawQuery || rawQuery.length > 200) {
    sendJson(res, 400, { error: 'bad_query' });
    return;
  }
  const query = cleanText(rawQuery, 200);

  const cursorRaw = String(requestUrl.searchParams.get('cursor') || '').trim();
  if (cursorRaw.length > 1600 || /[\u0000-\u001f\u007f]/.test(cursorRaw)) {
    sendJson(res, 400, { error: 'bad_cursor' });
    return;
  }

  const cacheKey = `${query}\u0000${cursorRaw}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL) {
    sendJson(res, 200, { ...cached.value, cached: true });
    return;
  }

  const body = cursorRaw
    ? { context: { client: YOUTUBE_WEB_CLIENT }, continuation: cursorRaw }
    : { context: { client: YOUTUBE_WEB_CLIENT }, query };

  try {
    const response = await fetchText(
      YOUTUBE_SEARCH_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Accept-Language': 'ar,en;q=0.8',
          'Origin': 'https://www.youtube.com',
          'Referer': 'https://www.youtube.com/',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
        },
        body: JSON.stringify(body)
      },
      15000,
      4 * 1024 * 1024
    );

    if (response.status !== 200) {
      sendJson(res, 502, { error: 'search_unavailable' });
      return;
    }

    let payload;
    try {
      payload = JSON.parse(response.text);
    } catch (error) {
      sendJson(res, 502, { error: 'search_unavailable' });
      return;
    }

    const parsed = parseYouTubeSearch(payload);
    if (!parsed.items.length) {
      sendJson(res, 502, { error: 'search_empty' });
      return;
    }

    const result = { query, items: parsed.items, next: parsed.next };
    cacheSet(searchCache, cacheKey, result, SEARCH_CACHE_TTL, 200);
    sendJson(res, 200, { ...result, cached: false });
  } catch (error) {
    sendJson(res, 503, { error: 'search_unavailable' });
  }
}

function tileLooksLikeImage(buffer, type) {
  if (!buffer || buffer.length < 12) return false;
  if (type === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (type === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (type === 'image/webp') {
    return buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

function storeTile(key, buffer, type) {
  const existing = tileCache.get(key);
  if (existing) tileCacheBytes -= existing.buffer.length;
  tileCache.set(key, { at: Date.now(), buffer, type });
  tileCacheBytes += buffer.length;
  while (tileCache.size > TILE_CACHE_MAX_COUNT || tileCacheBytes > TILE_CACHE_MAX_BYTES) {
    const oldestKey = tileCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = tileCache.get(oldestKey);
    tileCache.delete(oldestKey);
    if (oldest) tileCacheBytes -= oldest.buffer.length;
  }
  if (tileCacheBytes < 0) tileCacheBytes = 0;
}

function sendTile(res, req, entry) {
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': entry.type,
    'Content-Length': entry.buffer.length,
    'Cache-Control': 'public, max-age=86400'
  };
  if (isSecureRequest(req)) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : entry.buffer);
}

async function handleTiles(req, res) {
  if (isApiLimited(req, 'tiles', API_TILE_MAX)) {
    sendText(res, 429, 'Too many tile requests', { 'Retry-After': '60', 'Cache-Control': 'no-store' });
    return;
  }

  let requestUrl;
  try {
    requestUrl = new URL(req.url, 'http://localhost');
  } catch (error) {
    sendText(res, 400, 'Bad request');
    return;
  }

  const match = /^\/api\/tiles\/([a-z]+)\/(\d{1,2})\/(\d{1,8})\/(\d{1,8})\.png$/.exec(requestUrl.pathname);
  if (!match) {
    sendText(res, 400, 'Bad tile request');
    return;
  }

  const provider = TILE_PROVIDERS[match[1]];
  if (!provider) {
    sendText(res, 404, 'Unknown tile provider');
    return;
  }

  const z = Number(match[2]);
  const x = Number(match[3]);
  const y = Number(match[4]);
  const axisMax = z >= 0 && z <= 30 ? 2 ** z : 0;
  if (!Number.isInteger(z) || z < 0 || z > provider.maxZoom ||
      !Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || y < 0 || x >= axisMax || y >= axisMax) {
    sendText(res, 400, 'Tile out of range');
    return;
  }

  const key = `${match[1]}/${z}/${x}/${y}`;
  const cached = tileCache.get(key);
  if (cached) {
    cached.at = Date.now();
    sendTile(res, req, cached);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TILE_FETCH_TIMEOUT);
  try {
    const response = await fetch(provider.url(z, x, y), {
      redirect: 'follow',
      headers: {
        'Accept': 'image/png,image/jpeg,image/webp;q=0.9,image/*;q=0.5',
        'User-Agent': 'TM-HUB/1.1 (self-hosted PWA map proxy)'
      },
      signal: controller.signal
    });

    if (!response.ok) throw new Error(`upstream ${response.status}`);

    let finalHost = provider.host;
    try {
      const finalUrl = new URL(response.url || provider.url(z, x, y));
      if (finalUrl.protocol !== 'https:' || finalUrl.hostname !== provider.host) {
        throw new Error('unexpected upstream');
      }
      finalHost = finalUrl.hostname;
    } catch (error) {
      throw new Error('bad upstream redirect');
    }
    const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) {
      throw new Error('not an image');
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    // Reject obviously broken/placeholder payloads (tiny 1x1/blank PNGs, etc.).
    if (!buffer.length || buffer.length < 150 || buffer.length > TILE_MAX_BYTES || !tileLooksLikeImage(buffer, type)) {
      throw new Error('bad tile payload');
    }

    storeTile(key, buffer, type);
    sendTile(res, req, { type, buffer, host: finalHost });
  } catch (error) {
    const stale = tileCache.get(key);
    if (stale) {
      sendTile(res, req, stale);
      return;
    }
    sendText(res, 502, 'Tile unavailable', { 'Cache-Control': 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const isTileRequest = typeof req.url === 'string' &&
      (req.url === '/api/tiles' || req.url.startsWith('/api/tiles/'));

    if (!isTileRequest && isRateLimited(req)) {
      sendText(res, 429, 'Too many requests', { 'Retry-After': '60' });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
      return;
    }

    if (typeof req.url !== 'string' || req.url.length > MAX_URL_LENGTH) {
      sendText(res, 414, 'URI too long');
      return;
    }

    let pathname;
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch (error) {
      sendText(res, 400, 'Bad request');
      return;
    }

    if (pathname.startsWith('/api/tiles')) {
      await handleTiles(req, res);
      return;
    }
    if (pathname === '/api/pois') {
      await handlePois(new URL(req.url, 'http://localhost'), res);
      return;
    }
    if (pathname === '/api/geocode') {
      await handleGeocode(new URL(req.url, 'http://localhost'), res);
      return;
    }
    if (pathname === '/api/youtube/feed') {
      await handleYouTubeFeed(new URL(req.url, 'http://localhost'), res);
      return;
    }
    if (pathname === '/api/youtube/search') {
      await handleYouTubeSearch(new URL(req.url, 'http://localhost'), res);
      return;
    }

    if (pathname === '/') pathname = '/index.html';
    const filePath = safePath(pathname);
    if (!filePath) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    sendFile(res, filePath, req);
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!res.headersSent) sendText(res, 500, 'Internal server error');
    else res.destroy();
  }
});

server.headersTimeout = 10 * 1000;
server.requestTimeout = 20 * 1000;
server.keepAliveTimeout = 5 * 1000;
server.maxHeadersCount = 100;
server.maxRequestsPerSocket = 1000;

server.on('clientError', (error, socket) => {
  if (!socket.writable) return;
  const status = error.code === 'HPE_HEADER_OVERFLOW'
    ? '431 Request Header Fields Too Large'
    : '400 Bad Request';
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
});

server.on('error', (error) => {
  console.error(`Server error: ${error.message}`);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`TM HUB running at http://localhost:${port}`);
  const interfaces = os.networkInterfaces();
  Object.values(interfaces).forEach((addresses) => {
    (addresses || []).forEach((address) => {
      if (address.family === 'IPv4' && !address.internal) {
        console.log(`LAN: http://${address.address}:${port}`);
      }
    });
  });
  console.log(`Security: CSP, anti-framing, rate limit ${RATE_LIMIT_MAX}/min, path sandbox.`);
  console.log('Open the LAN URL on iPad/iPhone/Android. For offline service worker use HTTPS or localhost.');
});
