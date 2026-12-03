import { calculateDistanceM } from '../utils/geo';

const SEVERITY_RANK = {
    extreme: 4,
    severe: 3,
    moderate: 2,
    minor: 1,
    unknown: 1,
};

function toNumber(value) {
    const parsed = Number.parseFloat(String(value ?? '').replace('%', '').trim());
    return Number.isFinite(parsed) ? parsed : null;
}

function normalizeSeverity(value) {
    const key = String(value || 'unknown').trim().toLowerCase();
    if (SEVERITY_RANK[key]) return key;
    return 'unknown';
}

export function normalizeWeatherAlerts(alerts = []) {
    return (Array.isArray(alerts) ? alerts : [])
        .map((alert) => {
            const lat = Number(alert?.lat);
            const lng = Number(alert?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            return {
                id: String(alert.id || alert.name || `${lat},${lng}`),
                kind: 'weather',
                name: alert.name || alert.event || 'Weather alert',
                event: alert.event || alert.name || 'Weather alert',
                lat,
                lng,
                severity: normalizeSeverity(alert.severity),
                headline: alert.headline || alert.name || '',
                source: alert.source || 'NOAA / NWS',
            };
        })
        .filter(Boolean);
}

export function normalizeFires(hotspots = []) {
    return (Array.isArray(hotspots) ? hotspots : [])
        .map((fire) => {
            const lat = Number(fire?.lat);
            const lng = Number(fire?.lng ?? fire?.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const confidence = toNumber(fire.confidence);
            return {
                id: String(fire.id || `fire-${lat}-${lng}`),
                kind: 'fire',
                name: fire.name || 'Active fire hotspot',
                lat,
                lng,
                severity: confidence >= 85 ? 'extreme' : confidence >= 60 ? 'severe' : 'moderate',
                confidence,
                source: fire.source || 'NASA FIRMS',
            };
        })
        .filter(Boolean);
}

export function normalizeQuakes(features = []) {
    return (Array.isArray(features) ? features : [])
        .map((feature) => {
            const coords = feature?.geometry?.coordinates;
            const lat = Number(Array.isArray(coords) ? coords[1] : feature?.lat);
            const lng = Number(Array.isArray(coords) ? coords[0] : feature?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const magnitude = Number(feature?.properties?.mag ?? feature?.magnitude);
            return {
                id: String(feature.id || `eq-${lat}-${lng}`),
                kind: 'quake',
                name: feature?.properties?.title || feature?.properties?.place || 'Earthquake',
                lat,
                lng,
                magnitude: Number.isFinite(magnitude) ? magnitude : 0,
                severity: magnitude >= 6 ? 'extreme' : magnitude >= 4.5 ? 'severe' : 'moderate',
                time: Number(feature?.properties?.time) || 0,
                source: feature?.properties?.source || 'USGS',
            };
        })
        .filter(Boolean);
}

export function collectThreats({ weatherAlerts = [], fires = [], quakes = [] } = {}) {
    return [
        ...normalizeWeatherAlerts(weatherAlerts),
        ...normalizeFires(fires),
        ...normalizeQuakes(quakes),
    ];
}

export function dangerRadiusM(threat) {
    if (!threat) return 3000;
    if (threat.kind === 'weather') {
        if (threat.severity === 'extreme') return 25000;
        if (threat.severity === 'severe') return 15000;
        if (threat.severity === 'moderate') return 8000;
        return 4000;
    }
    if (threat.kind === 'fire') {
        return threat.severity === 'extreme' ? 12000 : 8000;
    }
    const mag = Number(threat.magnitude) || 0;
    if (mag >= 6) return 30000;
    if (mag >= 5) return 18000;
    if (mag >= 4) return 10000;
    return 3000;
}

export function findNearestThreat(origin, threats = []) {
    const lat = Number(origin?.lat);
    const lng = Number(origin?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { threat: null, distanceM: Infinity };

    let best = null;
    let bestDistance = Infinity;
    let bestRank = -1;
    for (const threat of threats) {
        const distanceM = calculateDistanceM(lat, lng, threat.lat, threat.lng);
        if (!Number.isFinite(distanceM)) continue;
        const rank = SEVERITY_RANK[threat.severity] || 0;
        const closer = distanceM + (4 - rank) * 400 < bestDistance + (4 - bestRank) * 400;
        if (!best || closer) {
            best = threat;
            bestDistance = distanceM;
            bestRank = rank;
        }
    }
    return { threat: best, distanceM: bestDistance };
}
