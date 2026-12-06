import {
    TXDOT_ATTRIBUTION,
    TRANSTAR_OFFICIAL_VIEWER,
    TXDOT_HOU_OFFICIAL_VIEWER,
    isAgencyImageEmbedEnabled,
    shouldEmbedCameraImage,
} from '../constants/cameraPolicy.js';
import { fetchJsonWithPolicy } from '../utils/network.js';

export const TRANSTAR_CATALOG_URL = 'https://traffic.houstontranstar.org/data/layers/cctvSnapshots_json.js';
export const TRANSTAR_SNAPSHOT_BASE = 'https://www.houstontranstar.org/snapshots/cctv';
export const TXDOT_STATUS_URL =
    'https://its.txdot.gov/its/DistrictIts/GetCctvStatusListByDistrict?districtCode=HOU';
export const TXDOT_SNAPSHOT_URL =
    'https://its.txdot.gov/its/DistrictIts/GetCctvSnapshotByIcdId';

function toFiniteNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function extractJsonObject(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        const start = raw.search(/[{[]/);
        const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
        if (start < 0 || end <= start) return null;
        try {
            return JSON.parse(raw.slice(start, end + 1));
        } catch {
            return null;
        }
    }
}

export function parseTranstarCatalog(payload) {
    const parsed = typeof payload === 'string' ? extractJsonObject(payload) : payload;
    const cameras = Array.isArray(parsed?.cameras) ? parsed.cameras : Array.isArray(parsed) ? parsed : [];
    const feeds = [];

    for (const cam of cameras) {
        const lat = toFiniteNumber(cam.lat ?? cam.latitude);
        const lng = toFiniteNumber(cam.lng ?? cam.longitude);
        if (lat === null || lng === null) continue;
        const agencyId = String(cam.id || '').trim();
        const name = String(cam.location || cam.name || '').trim() || `TranStar camera ${agencyId}`;
        const urlField = String(cam.url || '');
        let loc = '';
        const locMatch = urlField.match(/loc=([^'")&]+)/i);
        if (locMatch) loc = locMatch[1];
        const snapshotId = agencyId && agencyId !== '0' ? agencyId : loc;
        let detailsUrl = TRANSTAR_OFFICIAL_VIEWER;
        if (agencyId && agencyId !== '0') {
            detailsUrl = `https://traffic.houstontranstar.org/layers/gc.aspx?cam=${encodeURIComponent(agencyId)}`;
            if (loc) detailsUrl += `&loc=${encodeURIComponent(loc)}`;
        } else if (loc) {
            detailsUrl = `https://traffic.houstontranstar.org/layers/gc.aspx?cam=${encodeURIComponent(loc)}`;
        }

        feeds.push({
            id: `transtar-${snapshotId || `${lat.toFixed(5)}-${lng.toFixed(5)}`}`,
            agencyId,
            snapshotId,
            name,
            lat,
            lng,
            city: 'Houston',
            region: 'Texas',
            provider: 'Houston TranStar',
            agency: 'transtar',
            detailsUrl,
            officialViewerUrl: detailsUrl,
            attribution: TXDOT_ATTRIBUTION,
            embedPolicy: 'official-link-only',
            embedBlocked: !isAgencyImageEmbedEnabled(),
            mediaEnabled: isAgencyImageEmbedEnabled(),
            mediaType: isAgencyImageEmbedEnabled() ? 'image' : 'link',
            snapshotUrl: snapshotId ? `${TRANSTAR_SNAPSHOT_BASE}/${snapshotId}.jpg` : null,
            verificationStatus: 'catalog_verified',
            publicPublished: true,
        });
    }

    return feeds;
}

export function parseTxdotCatalog(payload, districtCode = 'HOU') {
    const parsed = typeof payload === 'string' ? extractJsonObject(payload) : payload;
    const groups = parsed?.roadwayCctvStatuses && typeof parsed.roadwayCctvStatuses === 'object'
        ? parsed.roadwayCctvStatuses
        : {};
    const feeds = [];

    for (const [roadway, cameras] of Object.entries(groups)) {
        if (!Array.isArray(cameras)) continue;
        for (const cam of cameras) {
            const lat = toFiniteNumber(cam.latitude ?? cam.lat);
            const lng = toFiniteNumber(cam.longitude ?? cam.lng);
            if (lat === null || lng === null) continue;
            const icdId = String(cam.icd_Id || cam.name || '').trim();
            if (!icdId) continue;
            const name = String(cam.name || icdId).trim();
            feeds.push({
                id: `txdot-${districtCode}-${icdId}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
                agencyId: icdId,
                snapshotId: icdId,
                name,
                lat,
                lng,
                city: 'Houston',
                region: 'Texas',
                roadway: String(roadway || cam.equipLoc?.roadway || ''),
                direction: cam.dirDescription || cam.equipLoc?.direction || '',
                status: cam.statusDescription || '',
                provider: 'TxDOT ITS',
                agency: 'txdot',
                detailsUrl: TXDOT_HOU_OFFICIAL_VIEWER,
                officialViewerUrl: TXDOT_HOU_OFFICIAL_VIEWER,
                attribution: TXDOT_ATTRIBUTION,
                embedPolicy: 'official-link-only',
                embedBlocked: !isAgencyImageEmbedEnabled(),
                mediaEnabled: isAgencyImageEmbedEnabled(),
                mediaType: isAgencyImageEmbedEnabled() ? 'image' : 'link',
                snapshotUrl: `${TXDOT_SNAPSHOT_URL}?icdId=${encodeURIComponent(icdId)}&districtCode=${encodeURIComponent(districtCode)}`,
                verificationStatus: 'catalog_verified',
                publicPublished: true,
            });
        }
    }

    return feeds;
}

export function applyCameraEmbedPolicy(feed) {
    if (!feed) return feed;
    if (feed.feedKind === 'live-webcam' || feed.layerType === 'liveWebcams') {
        return feed;
    }
    const embed = shouldEmbedCameraImage(feed);
    if (!embed) {
        return {
            ...feed,
            embedBlocked: true,
            mediaEnabled: false,
            mediaType: 'link',
            url: null,
            videoUrl: null,
            fallbackUrl: null,
            officialViewerUrl: feed.officialViewerUrl || feed.detailsUrl || null,
            attribution: feed.attribution || TXDOT_ATTRIBUTION,
            legalNote: 'Image embed disabled. Open the official agency viewer.',
        };
    }
    return {
        ...feed,
        embedBlocked: false,
        mediaEnabled: true,
        mediaType: feed.mediaType || 'image',
        url: feed.url || `/api/cameras/snapshot?provider=${encodeURIComponent(feed.agency || 'transtar')}&id=${encodeURIComponent(feed.snapshotId || feed.agencyId || '')}`,
        officialViewerUrl: feed.officialViewerUrl || feed.detailsUrl || null,
        attribution: feed.attribution || TXDOT_ATTRIBUTION,
    };
}

export async function loadHoustonCameraCatalog() {
    try {
        const local = await fetchJsonWithPolicy('/manifests/houston-cameras.json', {
            timeoutMs: 8000,
            retries: 1,
            circuitKey: 'cameras:houston-manifest',
        });
        if (Array.isArray(local?.cameras) && local.cameras.length) {
            return local.cameras.map((cam) => applyCameraEmbedPolicy({
                ...cam,
                provider: cam.provider || 'Houston TranStar',
                agency: cam.agency || 'transtar',
                officialViewerUrl: cam.detailsUrl,
            }));
        }
    } catch {
        // Fall through to live API catalog.
    }

    try {
        const payload = await fetchJsonWithPolicy('/api/cameras?provider=all', {
            timeoutMs: 12000,
            retries: 1,
            circuitKey: 'cameras:api-catalog',
        });
        const cameras = Array.isArray(payload?.cameras) ? payload.cameras : [];
        return cameras.map(applyCameraEmbedPolicy);
    } catch {
        return [];
    }
}

export function scoreCameraMatch(feed, { query = '', highways = [], place = null } = {}) {
    const name = String(feed?.name || '').toUpperCase();
    const haystack = `${name} ${feed?.city || ''} ${feed?.roadway || ''} ${feed?.provider || ''}`.toUpperCase();
    const needle = String(query || '').toUpperCase();
    let score = 0;
    if (needle && haystack.includes(needle)) score += 40;
    const matchedHighways = highways.filter((num) => {
        const token = String(num);
        return new RegExp(`(?:^|[^0-9])0*${token}(?:[^0-9]|$)`).test(haystack);
    });
    if (matchedHighways.length >= 2) score += 100;
    else if (matchedHighways.length === 1) score += 25;
    if (place) {
        const dLat = Math.abs(Number(feed.lat) - Number(place.latitude));
        const dLng = Math.abs(Number(feed.lng) - Number(place.longitude));
        if (dLat < 0.35 && dLng < 0.35) score += 35;
        if (String(place.name || '').toLowerCase() === 'houston' && /houston|transtar|txdot/i.test(String(feed.provider))) {
            score += 20;
        }
    }
    if (/transtar|txdot/i.test(String(feed.provider || ''))) score += 8;
    return score;
}
