import { API_URLS } from '../constants/dataSources';
import { ESCAPE_DISTANCE_M } from '../constants/safety';
import {
    collectThreats,
    dangerRadiusM,
    findNearestThreat,
} from './hazardThreats';
import {
    fetchWindFromDeg,
    planEscape,
    snapEscapeToRoads,
} from './escapeRoute';

async function fetchJson(url, fetchImpl) {
    const response = await fetchImpl(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

export async function gatherThreatCatalog({ store, fetchImpl = fetch } = {}) {
    const layers = store?.layers || {};
    let weatherAlerts = layers.weatherAlerts?.data || [];
    let fires = layers.fireHotspots?.data || [];
    let quakes = layers.seismic?.data || [];

    const jobs = [];
    if (!weatherAlerts.length) {
        jobs.push(
            fetchJson(API_URLS.NWS_ALERTS_ACTIVE, fetchImpl)
                .then((payload) => {
                    weatherAlerts = (payload?.features || []).map((feature) => {
                        const coords = feature?.geometry?.coordinates;
                        let lng;
                        let lat;
                        if (feature?.geometry?.type === 'Point' && Array.isArray(coords)) {
                            [lng, lat] = coords;
                        } else if (Array.isArray(coords)) {
                            let sample = coords;
                            while (Array.isArray(sample?.[0])) sample = sample[0];
                            [lng, lat] = sample || [];
                        }
                        return {
                            id: feature?.id,
                            name: feature?.properties?.event,
                            event: feature?.properties?.event,
                            lat,
                            lng,
                            severity: feature?.properties?.severity,
                            headline: feature?.properties?.headline,
                            source: 'NOAA / NWS',
                        };
                    });
                })
                .catch(() => {})
        );
    }
    if (!quakes.length) {
        jobs.push(
            fetchJson(API_URLS.USGS_EARTHQUAKES_DAY, fetchImpl)
                .then((payload) => {
                    quakes = payload?.features || [];
                })
                .catch(() => {})
        );
    }
    await Promise.all(jobs);
    return collectThreats({ weatherAlerts, fires, quakes });
}

export async function planGetMeOut({
    origin,
    store,
    fetchImpl = fetch,
} = {}) {
    if (!origin || !Number.isFinite(Number(origin.lat)) || !Number.isFinite(Number(origin.lng))) {
        return { ok: false, error: 'location_required' };
    }
    const threats = await gatherThreatCatalog({ store, fetchImpl });
    const nearest = findNearestThreat(origin, threats);
    if (!nearest.threat) {
        return {
            ok: true,
            threat: null,
            message: 'No active NOAA / FIRMS / USGS threat was found near you.',
            threats,
        };
    }
    const windFromDeg = await fetchWindFromDeg(origin, { fetchImpl });
    const heuristic = planEscape({
        user: origin,
        hazard: nearest.threat,
        windFromDeg,
        distanceM: Math.max(ESCAPE_DISTANCE_M, dangerRadiusM(nearest.threat) * 0.8),
    });
    const snapped = await snapEscapeToRoads(origin, heuristic.destination, { fetchImpl });
    const route = snapped
        ? { ...heuristic, ...snapped, heading: heuristic.heading }
        : heuristic;
    return {
        ok: true,
        threat: nearest.threat,
        distanceM: nearest.distanceM,
        radiusM: dangerRadiusM(nearest.threat),
        windFromDeg,
        route,
        threats,
        autoNotify: false,
    };
}
