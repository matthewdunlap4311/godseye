import fs from 'node:fs';
import path from 'node:path';
import { MemoryCache } from '../cache.mjs';
import {
  parseTranstarCatalog,
  parseTxdotCatalog,
  TRANSTAR_CATALOG_URL,
  TRANSTAR_SNAPSHOT_BASE,
  TXDOT_STATUS_URL,
  TXDOT_SNAPSHOT_URL,
} from '../../src/services/agencyCameras.js';
import { TXDOT_ATTRIBUTION, TRANSTAR_OFFICIAL_VIEWER, TXDOT_HOU_OFFICIAL_VIEWER } from '../../src/constants/cameraPolicy.js';

const catalogCache = new MemoryCache(8);
const CATALOG_TTL_MS = 30 * 60 * 1000;
const USER_AGENT = 'GodsEyeTactical/2.0 (public traffic-camera catalog proxy; no image hotlink by default)';

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': extraHeaders['Cache-Control'] || 'public, max-age=120',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function isEmbedEnabled() {
  const value = process.env.TXDOT_EMBED_IMAGES || process.env.VITE_TXDOT_EMBED_IMAGES || '';
  return /^(1|true|yes|on)$/i.test(String(value).trim());
}

function readBundledHoustonCatalog() {
  const candidates = [
    path.resolve(process.cwd(), 'public/manifests/houston-cameras.json'),
    path.resolve(process.cwd(), 'dist/manifests/houston-cameras.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed?.cameras) && parsed.cameras.length) {
        return parsed.cameras.map((cam) => ({
          ...cam,
          provider: cam.provider || 'Houston TranStar',
          agency: cam.agency || 'transtar',
          officialViewerUrl: cam.detailsUrl || TRANSTAR_OFFICIAL_VIEWER,
          attribution: cam.attribution || TXDOT_ATTRIBUTION,
        }));
      }
    } catch {
      // try next
    }
  }
  return [];
}

async function fetchText(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json,text/plain,*/*',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function loadLiveCatalogs() {
  const cached = catalogCache.get('agency-cameras');
  if (cached) return cached;

  const [transtarRes, txdotRes] = await Promise.allSettled([
    fetchText(TRANSTAR_CATALOG_URL, 12000),
    fetchText(TXDOT_STATUS_URL, 12000),
  ]);

  const transtar = transtarRes.status === 'fulfilled' ? parseTranstarCatalog(transtarRes.value) : [];
  const txdot = txdotRes.status === 'fulfilled' ? parseTxdotCatalog(txdotRes.value, 'HOU') : [];
  const bundled = readBundledHoustonCatalog();
  const merged = [];
  const seen = new Set();
  for (const cam of [...transtar, ...txdot, ...bundled]) {
    if (!cam?.id || seen.has(cam.id)) continue;
    seen.add(cam.id);
    merged.push(cam);
  }
  const payload = {
    generatedAt: new Date().toISOString(),
    cameraCount: merged.length,
    sources: {
      transtar: transtar.length || bundled.length,
      txdot: txdot.length,
    },
    officialViewers: {
      transtar: TRANSTAR_OFFICIAL_VIEWER,
      txdot: TXDOT_HOU_OFFICIAL_VIEWER,
    },
    attribution: TXDOT_ATTRIBUTION,
    embedEnabled: isEmbedEnabled(),
    cameras: merged,
  };
  catalogCache.set('agency-cameras', payload, CATALOG_TTL_MS);
  return payload;
}

export async function handleAgencyCameras(req, res, searchParams) {
  const provider = String(searchParams.get('provider') || 'all').toLowerCase();
  const payload = await loadLiveCatalogs();
  let cameras = payload.cameras;
  if (provider === 'transtar' || provider === 'houston') {
    cameras = cameras.filter((cam) => cam.agency === 'transtar');
  } else if (provider === 'txdot') {
    cameras = cameras.filter((cam) => cam.agency === 'txdot');
  }
  sendJson(res, 200, {
    ...payload,
    cameraCount: cameras.length,
    cameras,
  }, { 'X-Cache': catalogCache.get('agency-cameras') ? 'HIT' : 'MISS' });
}

async function fetchTranstarSnapshot(id) {
  const url = `${TRANSTAR_SNAPSHOT_BASE}/${encodeURIComponent(id)}.jpg`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/jpeg,image/*' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    return { buffer, contentType: response.headers.get('content-type') || 'image/jpeg' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTxdotSnapshot(id) {
  const url = `${TXDOT_SNAPSHOT_URL}?icdId=${encodeURIComponent(id)}&districtCode=HOU`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json,image/jpeg,*/*' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('image/')) {
      return { buffer: Buffer.from(await response.arrayBuffer()), contentType };
    }
    const body = await response.text();
    let base64 = body.trim();
    try {
      const parsed = JSON.parse(body);
      base64 = parsed.image || parsed.snapshot || parsed.base64 || parsed.data || base64;
    } catch {
      // raw base64
    }
    const cleaned = String(base64).replace(/^data:image\/jpeg;base64,/i, '').replace(/\s+/g, '');
    return { buffer: Buffer.from(cleaned, 'base64'), contentType: 'image/jpeg' };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleAgencyCameraSnapshot(req, res, searchParams) {
  if (!isEmbedEnabled()) {
    sendJson(res, 403, {
      error: 'agency_image_embed_disabled',
      message: 'TranStar/TxDOT terms prohibit hotlinking camera images without written consent. Enable VITE_TXDOT_EMBED_IMAGES only after permission is obtained.',
      officialViewers: {
        transtar: TRANSTAR_OFFICIAL_VIEWER,
        txdot: TXDOT_HOU_OFFICIAL_VIEWER,
      },
    }, { 'Cache-Control': 'no-store' });
    return;
  }

  const provider = String(searchParams.get('provider') || 'transtar').toLowerCase();
  const id = String(searchParams.get('id') || '').trim();
  if (!id) {
    sendJson(res, 400, { error: 'missing_id' }, { 'Cache-Control': 'no-store' });
    return;
  }

  try {
    const image = provider === 'txdot'
      ? await fetchTxdotSnapshot(id)
      : await fetchTranstarSnapshot(id);
    res.writeHead(200, {
      'Content-Type': image.contentType,
      'Content-Length': image.buffer.length,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=6',
    });
    res.end(image.buffer);
  } catch (err) {
    sendJson(res, 502, { error: 'snapshot_upstream_failed', detail: err.message }, { 'Cache-Control': 'no-store' });
  }
}
