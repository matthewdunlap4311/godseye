/**
 * CelesTrak GP / SATCAT access using OMM JSON/CSV — not TLE.
 *
 * CelesTrak exhausted 5-digit catalog numbers in July 2026, so TLE line
 * fields are no longer a reliable catalog id. GP OMM (`FORMAT=JSON` or
 * `FORMAT=CSV`) carries the full NORAD_CAT_ID.
 *
 * Cache cadence is ~2 hours to match CelesTrak's GP update cycle.
 * Do not fetch per keystroke; lookups share an in-flight map.
 */
import { fetchJsonWithPolicy, fetchTextWithPolicy } from '../utils/network';
import { readLayerCache, writeLayerCache } from '../utils/layerCache';
import {
    isNoradCatalogNumber,
    normalizeSatelliteQuery,
    resolveSatelliteAlias,
} from '../constants/satelliteAliases';

export const CELESTRAK_GP_BASE = 'https://celestrak.org/NORAD/elements/gp.php';
export const CELESTRAK_SATCAT_BASE = 'https://celestrak.org/satcat/records.php';
export const CELESTRAK_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
export const CELESTRAK_ACTIVE_CACHE_KEY = 'celestrak-gp-active-omm-v1';

const inflight = new Map();

const OMM_FIELDS = [
    'OBJECT_NAME',
    'OBJECT_ID',
    'EPOCH',
    'MEAN_MOTION',
    'ECCENTRICITY',
    'INCLINATION',
    'RA_OF_ASC_NODE',
    'ARG_OF_PERICENTER',
    'MEAN_ANOMALY',
    'EPHEMERIS_TYPE',
    'CLASSIFICATION_TYPE',
    'NORAD_CAT_ID',
    'ELEMENT_SET_NO',
    'REV_AT_EPOCH',
    'BSTAR',
    'MEAN_MOTION_DOT',
    'MEAN_MOTION_DDOT',
];

function coalesce(key, factory) {
    if (inflight.has(key)) return inflight.get(key);
    const pending = Promise.resolve()
        .then(factory)
        .finally(() => inflight.delete(key));
    inflight.set(key, pending);
    return pending;
}

export function parseOmmCsv(text = '') {
    const lines = String(text || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    if (lines.length < 2) return [];
    const header = splitCsvLine(lines[0]).map((cell) => cell.trim().toUpperCase());
    const records = [];
    for (let i = 1; i < lines.length; i += 1) {
        const cells = splitCsvLine(lines[i]);
        if (!cells.length) continue;
        const row = {};
        header.forEach((name, index) => {
            row[name] = cells[index];
        });
        const record = normalizeOmmRecord(row);
        if (record) records.push(record);
    }
    return records;
}

function splitCsvLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current);
    return result;
}

function toNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeOmmRecord(raw = {}) {
    const norad = String(raw.NORAD_CAT_ID ?? raw.NORAD ?? raw.id ?? '').trim();
    const name = String(raw.OBJECT_NAME ?? raw.NAME ?? raw.name ?? '').trim();
    const epoch = String(raw.EPOCH || '').trim();
    const meanMotion = toNumber(raw.MEAN_MOTION);
    const inclination = toNumber(raw.INCLINATION);
    const eccentricity = toNumber(raw.ECCENTRICITY);
    if (!norad || !epoch || !Number.isFinite(meanMotion) || !Number.isFinite(inclination)) {
        return null;
    }
    const record = {
        OBJECT_NAME: name || `SAT-${norad}`,
        OBJECT_ID: String(raw.OBJECT_ID || raw.INTLDES || '').trim(),
        EPOCH: epoch,
        MEAN_MOTION: meanMotion,
        ECCENTRICITY: Number.isFinite(eccentricity) ? eccentricity : 0,
        INCLINATION: inclination,
        RA_OF_ASC_NODE: toNumber(raw.RA_OF_ASC_NODE) || 0,
        ARG_OF_PERICENTER: toNumber(raw.ARG_OF_PERICENTER) || 0,
        MEAN_ANOMALY: toNumber(raw.MEAN_ANOMALY) || 0,
        EPHEMERIS_TYPE: toNumber(raw.EPHEMERIS_TYPE) ?? 0,
        CLASSIFICATION_TYPE: String(raw.CLASSIFICATION_TYPE || 'U'),
        NORAD_CAT_ID: norad,
        ELEMENT_SET_NO: toNumber(raw.ELEMENT_SET_NO) ?? 0,
        REV_AT_EPOCH: toNumber(raw.REV_AT_EPOCH) ?? 0,
        BSTAR: toNumber(raw.BSTAR) ?? 0,
        MEAN_MOTION_DOT: toNumber(raw.MEAN_MOTION_DOT) ?? 0,
        MEAN_MOTION_DDOT: toNumber(raw.MEAN_MOTION_DDOT) ?? 0,
    };
    OMM_FIELDS.forEach((field) => {
        if (record[field] === undefined) record[field] = null;
    });
    return record;
}

function rankOmmMatches(records, query) {
    const needle = normalizeSatelliteQuery(query);
    const compactNeedle = needle.replace(/[\s-]+/g, '');
    return [...records].sort((a, b) => {
        const score = (record) => {
            const name = normalizeSatelliteQuery(record.OBJECT_NAME);
            const compact = name.replace(/[\s-]+/g, '');
            const norad = String(record.NORAD_CAT_ID || '');
            let points = 0;
            if (norad === needle) points += 1000;
            if (name === needle) points += 900;
            if (compact === compactNeedle) points += 850;
            if (name.startsWith(needle)) points += 400;
            if (name.includes(needle)) points += 200;
            if (compact.includes(compactNeedle)) points += 120;
            return points;
        };
        return score(b) - score(a);
    });
}

async function fetchGpJson(params, circuitKey) {
    const search = new URLSearchParams(params);
    search.set('FORMAT', 'JSON');
    const url = `${CELESTRAK_GP_BASE}?${search.toString()}`;
    const payload = await fetchJsonWithPolicy(url, {
        timeoutMs: 15000,
        retries: 1,
        circuitKey,
    });
    const rows = Array.isArray(payload) ? payload : [];
    return rows.map(normalizeOmmRecord).filter(Boolean);
}

async function fetchGpCsv(params, circuitKey) {
    const search = new URLSearchParams(params);
    search.set('FORMAT', 'CSV');
    const url = `${CELESTRAK_GP_BASE}?${search.toString()}`;
    const text = await fetchTextWithPolicy(url, {
        timeoutMs: 15000,
        retries: 1,
        circuitKey,
    });
    return parseOmmCsv(text);
}

async function fetchGp(params, circuitKey) {
    try {
        const jsonRows = await fetchGpJson(params, `${circuitKey}:json`);
        if (jsonRows.length) return jsonRows;
    } catch {
        // Fall through to CSV — CelesTrak documents both as OMM, not TLE.
    }
    return fetchGpCsv(params, `${circuitKey}:csv`);
}

export async function fetchActiveOmmCatalog({ force = false } = {}) {
    return coalesce('active', async () => {
        if (!force) {
            const cached = readLayerCache(CELESTRAK_ACTIVE_CACHE_KEY, CELESTRAK_CACHE_TTL_MS);
            if (Array.isArray(cached) && cached.length) return cached;
        }
        const records = await fetchGp({ GROUP: 'active' }, 'celestrak:gp-active');
        if (records.length) writeLayerCache(CELESTRAK_ACTIVE_CACHE_KEY, records);
        return records;
    });
}

export async function fetchOmmByCatalogNumber(noradId) {
    const id = String(noradId || '').trim();
    if (!id) return [];
    return coalesce(`catnr:${id}`, async () => {
        const cacheKey = `celestrak-gp-catnr-${id}`;
        const cached = readLayerCache(cacheKey, CELESTRAK_CACHE_TTL_MS);
        if (Array.isArray(cached) && cached.length) return cached;
        const records = await fetchGp({ CATNR: id }, `celestrak:gp-catnr:${id}`);
        if (records.length) writeLayerCache(cacheKey, records);
        return records;
    });
}

export async function fetchOmmByName(name) {
    const query = String(name || '').trim();
    if (!query) return [];
    return coalesce(`name:${query.toLowerCase()}`, async () => {
        const cacheKey = `celestrak-gp-name-${query.toLowerCase()}`;
        const cached = readLayerCache(cacheKey, CELESTRAK_CACHE_TTL_MS);
        if (Array.isArray(cached) && cached.length) return cached;
        const records = await fetchGp({ NAME: query }, `celestrak:gp-name:${query}`);
        const ranked = rankOmmMatches(records, query);
        if (ranked.length) writeLayerCache(cacheKey, ranked);
        return ranked;
    });
}

async function fetchSatcatByName(name) {
    const query = String(name || '').trim();
    if (!query) return [];
    try {
        const url = `${CELESTRAK_SATCAT_BASE}?NAME=${encodeURIComponent(query)}`;
        const payload = await fetchJsonWithPolicy(url, {
            timeoutMs: 12000,
            retries: 1,
            circuitKey: `celestrak:satcat:${query}`,
        });
        const rows = Array.isArray(payload) ? payload : [];
        return rows
            .map((row) => ({
                OBJECT_NAME: String(row.OBJECT_NAME || row.SATNAME || row.NAME || '').trim(),
                NORAD_CAT_ID: String(row.NORAD_CAT_ID || row.OBJECT_NUMBER || row.NORAD || '').trim(),
            }))
            .filter((row) => row.NORAD_CAT_ID);
    } catch {
        return [];
    }
}

export async function resolveSatelliteOmm(query) {
    const raw = String(query || '').trim();
    if (!raw) return { records: [], source: 'empty' };

    const aliasId = resolveSatelliteAlias(raw);
    if (aliasId) {
        const records = await fetchOmmByCatalogNumber(aliasId);
        if (records.length) return { records, source: 'alias', noradId: aliasId };
    }

    if (isNoradCatalogNumber(raw)) {
        const records = await fetchOmmByCatalogNumber(raw);
        if (records.length) return { records, source: 'catalog-number', noradId: raw };
    }

    const named = await fetchOmmByName(raw);
    if (named.length) {
        const exact = named.filter((row) => (
            normalizeSatelliteQuery(row.OBJECT_NAME) === normalizeSatelliteQuery(raw)
        ));
        return {
            records: exact.length ? exact : named,
            source: 'gp-name',
            noradId: (exact[0] || named[0])?.NORAD_CAT_ID || null,
        };
    }

    const satcat = await fetchSatcatByName(raw);
    if (satcat.length) {
        const ranked = rankOmmMatches(
            satcat.map((row) => ({ OBJECT_NAME: row.OBJECT_NAME, NORAD_CAT_ID: row.NORAD_CAT_ID })),
            raw
        );
        const bestId = ranked[0]?.NORAD_CAT_ID;
        if (bestId) {
            const records = await fetchOmmByCatalogNumber(bestId);
            if (records.length) return { records, source: 'satcat', noradId: bestId };
        }
    }

    return { records: [], source: 'not-found' };
}

export { rankOmmMatches };
