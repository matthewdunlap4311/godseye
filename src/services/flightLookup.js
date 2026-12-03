/**
 * Flight lookup for the command box.
 *
 * Live positions come from the in-memory ADS-B union first (OpenSky is a
 * last-resort source). OpenSky Network terms require a written license for
 * operational / live-public use. ADS-B Exchange (and similar non-commercial
 * mirrors) are non-commercial only — this app is a BYOK OSINT viewer, not an
 * operational ATC product.
 */
import { parseAdsbPayload } from '../utils/adsbParser';
import { fetchJsonWithPolicy } from '../utils/network';
import { API_URLS } from '../constants/dataSources';

function normalizeCallsign(value) {
    return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
}

function matchesFlight(flight, query) {
    const needle = normalizeCallsign(query);
    if (!needle) return false;
    const callsign = normalizeCallsign(flight.callsign);
    const icao = String(flight.id || flight.icao24 || '').trim().toLowerCase();
    const registration = normalizeCallsign(flight.registration);
    if (icao === needle.toLowerCase()) return true;
    if (callsign === needle) return true;
    if (registration === needle) return true;
    if (callsign.includes(needle) || needle.includes(callsign)) return true;
    return false;
}

export function findFlightInFeed(feed, query) {
    const flights = Array.isArray(feed) ? feed : [];
    const exact = flights.filter((flight) => matchesFlight(flight, query));
    if (exact.length) return exact;
    const needle = normalizeCallsign(query);
    return flights.filter((flight) => normalizeCallsign(flight.callsign).startsWith(needle));
}

async function fetchAdsbByQuery(query) {
    const needle = normalizeCallsign(query);
    if (!needle) return [];
    const isIcao = /^[A-F0-9]{6}$/i.test(needle);
    const urls = isIcao
        ? [
            `/api/flights?icao=${encodeURIComponent(needle.toLowerCase())}`,
            `https://api.adsb.lol/v2/hex/${encodeURIComponent(needle.toLowerCase())}`,
        ]
        : [
            `/api/flights?callsign=${encodeURIComponent(needle)}`,
            `https://api.adsb.lol/v2/callsign/${encodeURIComponent(needle)}`,
        ];

    for (const url of urls) {
        try {
            const payload = await fetchJsonWithPolicy(url, {
                timeoutMs: 8000,
                retries: 1,
                circuitKey: `flights:lookup:${url}`,
            });
            const parsed = parseAdsbPayload(payload, url.includes('adsb.lol') ? 'ADS-B.lol lookup' : 'Backend ADS-B lookup');
            if (parsed.length) return parsed;
        } catch {
            // Try next source.
        }
    }
    return [];
}

/**
 * OpenSky is kept as a last-resort fallback. Do not use it as the primary
 * public live layer without a written OpenSky license.
 */
async function fetchOpenSkyFallback(query) {
    const needle = normalizeCallsign(query);
    if (!needle) return [];
    try {
        const payload = await fetchJsonWithPolicy(API_URLS.OPENSKY_PROXY, {
            timeoutMs: 8000,
            retries: 0,
            circuitKey: 'flights:opensky-fallback',
        });
        const states = Array.isArray(payload?.states) ? payload.states : [];
        return states
            .map((row) => {
                const icao24 = String(row[0] || '').toLowerCase();
                const callsign = normalizeCallsign(row[1]);
                const longitude = Number(row[5]);
                const latitude = Number(row[6]);
                if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
                if (icao24 !== needle.toLowerCase() && callsign !== needle && !callsign.includes(needle)) {
                    return null;
                }
                return {
                    id: icao24,
                    callsign: callsign || icao24,
                    operator: 'OpenSky',
                    origin: row[2] || 'Unknown',
                    registration: 'N/A',
                    aircraftType: 'N/A',
                    provider: 'OpenSky (license-restricted fallback)',
                    longitude,
                    latitude,
                    altitudeM: Number(row[7]) || 10000,
                    velocityMps: Number(row[9]) || 0,
                    headingDeg: Number(row[10]) || 0,
                    flightClass: 'unknown',
                };
            })
            .filter(Boolean);
    } catch {
        return [];
    }
}

export async function resolveFlight(query, { feed = [] } = {}) {
    const local = findFlightInFeed(feed, query);
    if (local.length) {
        return { flights: local, source: 'live-feed' };
    }
    const remote = await fetchAdsbByQuery(query);
    if (remote.length) {
        return { flights: remote, source: 'adsb-lookup' };
    }
    const opensky = await fetchOpenSkyFallback(query);
    if (opensky.length) {
        return { flights: opensky, source: 'opensky-fallback' };
    }
    return { flights: [], source: 'not-found' };
}

export function buildFlightInspector(flight) {
    return {
        type: 'aircraft',
        name: flight.callsign,
        callsign: flight.callsign,
        operator: flight.operator,
        provider: flight.provider,
        class: String(flight.flightClass || 'unknown').toUpperCase(),
        icao24: flight.id,
        registration: flight.registration,
        aircraftType: flight.aircraftType,
        altitude: `${Math.round(flight.altitudeM)} m`,
        velocity: flight.velocityMps ? `${Math.round(flight.velocityMps * 3.6)} km/h` : 'N/A',
        heading: Number.isFinite(flight.headingDeg) ? `${Math.round(flight.headingDeg)}°` : 'N/A',
        latitude: Number(flight.latitude).toFixed(4),
        longitude: Number(flight.longitude).toFixed(4),
        status: 'AIRBORNE',
        _entityId: `aircraft-${flight.id}`,
        _longitude: flight.longitude,
        _latitude: flight.latitude,
        _heightM: flight.altitudeM,
        _headingDeg: flight.headingDeg,
    };
}
