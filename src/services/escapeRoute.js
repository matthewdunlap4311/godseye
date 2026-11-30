import { calculateDistanceM, toDegrees, toRadians } from '../utils/geo';
import { ESCAPE_DISTANCE_M } from '../constants/safety';
import { API_URLS } from '../constants/dataSources';
import { readEnvValue } from '../utils/runtimeEnv';

export function bearingDegrees(from, to) {
    const φ1 = toRadians(from.lat);
    const φ2 = toRadians(to.lat);
    const Δλ = toRadians(to.lng - from.lng);
    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function awayHeading(user, hazard) {
    return bearingDegrees(hazard, user);
}

export function upwindHeading(windFromDeg) {
    const heading = Number(windFromDeg);
    if (!Number.isFinite(heading)) return null;
    return (heading + 360) % 360;
}

export function blendHeadings(a, b, t = 0.5) {
    const weight = Math.max(0, Math.min(1, Number(t) || 0));
    const radA = toRadians(a);
    const radB = toRadians(b);
    const x = (1 - weight) * Math.cos(radA) + weight * Math.cos(radB);
    const y = (1 - weight) * Math.sin(radA) + weight * Math.sin(radB);
    return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function destinationPoint(from, bearingDeg, distanceM) {
    const angular = distanceM / 6371000;
    const bearing = toRadians(bearingDeg);
    const lat1 = toRadians(from.lat);
    const lon1 = toRadians(from.lng);
    const lat2 = Math.asin(
        Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing)
    );
    const lon2 = lon1 + Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
        Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2)
    );
    return {
        lat: toDegrees(lat2),
        lng: ((toDegrees(lon2) + 540) % 360) - 180,
    };
}

export function planEscape({
    user,
    hazard,
    windFromDeg = null,
    distanceM = ESCAPE_DISTANCE_M,
} = {}) {
    const away = awayHeading(user, hazard);
    const upwind = upwindHeading(windFromDeg);
    const wantsWind = hazard?.kind === 'fire' || /storm|tornado|smoke|chemical/i.test(String(hazard?.name || hazard?.event || ''));
    const heading = wantsWind && Number.isFinite(upwind)
        ? blendHeadings(away, upwind, 0.45)
        : away;
    const destination = destinationPoint(user, heading, distanceM);
    return {
        method: 'heuristic',
        heading,
        distanceM,
        destination,
        awayHeading: away,
        upwindHeading: upwind,
        path: [user, destination],
    };
}

export async function fetchWindFromDeg(origin, { fetchImpl = fetch } = {}) {
    const lat = Number(origin?.lat);
    const lng = Number(origin?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const url = `${API_URLS.OPEN_METEO_CURRENT}&latitude=${lat}&longitude=${lng}`;
    try {
        const response = await fetchImpl(url, { cache: 'no-store' });
        if (!response.ok) return null;
        const payload = await response.json();
        const wind = Number(payload?.current?.wind_direction_10m);
        return Number.isFinite(wind) ? wind : null;
    } catch {
        return null;
    }
}

function decodePath(path) {
    if (!Array.isArray(path) || path.length < 2) return [];
    return path
        .map((pair) => {
            if (!Array.isArray(pair) || pair.length < 2) return null;
            const lng = Number(pair[0]);
            const lat = Number(pair[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            return { lat, lng };
        })
        .filter(Boolean);
}

export async function snapEscapeToRoads(origin, destination, { fetchImpl = fetch } = {}) {
    const from = `${origin.lng},${origin.lat}`;
    const to = `${destination.lng},${destination.lat}`;
    const mapbox = readEnvValue('VITE_MAPBOX_ACCESS_TOKEN');
    const urls = [];
    if (mapbox) {
        urls.push(
            `https://api.mapbox.com/directions/v5/mapbox/driving/${from};${to}?geometries=geojson&overview=full&access_token=${encodeURIComponent(mapbox)}`
        );
    }
    urls.push(`https://router.project-osrm.org/route/v1/driving/${from};${to}?overview=full&geometries=geojson`);

    for (const url of urls) {
        try {
            const response = await fetchImpl(url, { cache: 'no-store' });
            if (!response.ok) continue;
            const payload = await response.json();
            const coords = payload?.routes?.[0]?.geometry?.coordinates;
            const path = decodePath(coords);
            if (path.length >= 2) {
                return {
                    method: mapbox && url.includes('mapbox') ? 'mapbox' : 'osrm',
                    path,
                    destination: path[path.length - 1],
                    distanceM: Number(payload?.routes?.[0]?.distance) || calculateDistanceM(origin.lat, origin.lng, destination.lat, destination.lng),
                };
            }
        } catch {
            // Keyless heuristic remains the fallback.
        }
    }
    return null;
}
