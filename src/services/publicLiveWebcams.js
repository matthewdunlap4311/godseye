/**
 * Curated, keyless public live webcams.
 *
 * Only intentionally public YouTube live streams published by their owners
 * for viewing (tourism boards, EarthCam destination cams, USGS, NASA, zoos,
 * aquariums, parks). No Insecam / private / unsecured cameras.
 */
import catalog from '../data/publicLiveWebcams.json';
import { isForbiddenCameraSource } from '../constants/cameraPolicy';
import { readEnvValue } from '../utils/runtimeEnv';
import { fetchJsonWithPolicy } from '../utils/network';

export const LIVE_WEBCAM_LAYER = 'liveWebcams';
export const LIVE_WEBCAM_ID_PREFIX = 'livecam-';

export const DROPPED_LIVE_WEBCAM_CANDIDATES = [
    { name: 'Shibuya Scramble (ANN / TV Asahi)', videoId: '8H3nRCFVR6Y', reason: 'oEmbed 403 — not embeddable without an API key' },
    { name: 'Venice Piazza San Marco (SkylineWebcams)', videoId: 'KTkxNT7slT8', reason: 'oEmbed OK but stream is recorded, not live' },
    { name: 'Dallas Reunion Tower', videoId: 'NyS2N9Ac-qU', reason: 'not an official owner-published cam' },
    { name: 'Cincinnati Zoo Fiona', reason: 'members-only / paywalled' },
    { name: 'Space Center Houston live', reason: 'no keyless public YouTube live webcam found' },
    { name: 'Visit Houston / Visit Galveston official YouTube lives', reason: 'no keyless embeddable live webcam found' },
    { name: 'Houston Zoo live', reason: 'no keyless public YouTube live webcam found' },
    { name: 'EarthCam Venice / Las Vegas / Yosemite destination pages', reason: 'no location-specific live video ID (footer IDs were time-lapses)' },
    { name: 'SeeJH Teton Village / HQ RSS ids', reason: 'oEmbed 401' },
    { name: 'Channel-wide EarthCam / USGS / Monterey / NASA / ABC13 / FNN / explore.org embeds', reason: 'multi-cam channels; a channel live_stream embed would show the wrong camera' },
];

const LANDMARK_PHRASES = [
    'times square',
    'abbey road',
    'shibuya',
    'coney island',
    'brooklyn bridge',
    'world trade center',
    'herald square',
    'galveston',
    'kilauea',
    'kīlauea',
    'western wall',
    'jackson hole',
    'brooks falls',
    'katmai',
    'monterey bay',
    'one vanderbilt',
    'lincoln harbor',
    'seaside heights',
    'anglins pier',
    'waikoloa',
];

const CATEGORY_WORDS = [
    'beach',
    'ski',
    'zoo',
    'aquarium',
    'volcano',
    'airport',
    'park',
    'skyline',
    'port',
    'observatory',
];

function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function normalizeText(value = '') {
    return String(value || '').replace(/\s+/g, ' ').trim();
}

export function isYouTubeSearchEnabled() {
    return Boolean(readEnvValue('VITE_YOUTUBE_API_KEY'));
}

export function buildLiveWebcamEmbedUrl(cam = {}) {
    const extra = 'autoplay=1&mute=1&rel=0&modestbranding=1&playsinline=1';
    if (cam.embed === 'channel' && cam.channelId) {
        return `https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(cam.channelId)}&${extra}`;
    }
    const videoId = String(cam.videoId || '').trim();
    if (!videoId) return '';
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${extra}`;
}

export function buildLiveWebcamWatchUrl(cam = {}) {
    if (cam.pageUrl) return cam.pageUrl;
    if (cam.embed === 'channel' && cam.channelId) {
        return `https://www.youtube.com/channel/${cam.channelId}/live`;
    }
    if (cam.videoId) return `https://www.youtube.com/watch?v=${cam.videoId}`;
    return '';
}

export function normalizeLiveWebcam(raw) {
    if (!raw) return null;
    if (isForbiddenCameraSource(raw)) return null;
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    const videoId = String(raw.videoId || '').trim();
    const channelId = String(raw.channelId || '').trim() || null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (!videoId && !(raw.embed === 'channel' && channelId)) return null;
    const id = String(raw.id || '').startsWith(LIVE_WEBCAM_ID_PREFIX)
        ? String(raw.id)
        : `${LIVE_WEBCAM_ID_PREFIX}${raw.id || videoId}`;
    const embedUrl = buildLiveWebcamEmbedUrl({ ...raw, videoId, channelId });
    if (!embedUrl) return null;
    const pageUrl = buildLiveWebcamWatchUrl({ ...raw, videoId, channelId });
    const owner = raw.owner || raw.source || 'Public webcam';
    const feed = {
        ...raw,
        id,
        name: raw.name || 'Public live webcam',
        lat,
        lng,
        city: raw.city || '',
        region: raw.region || '',
        country: raw.country || '',
        category: raw.category || 'skyline',
        owner,
        source: raw.source || owner,
        channelId,
        videoId: videoId || null,
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        pageUrl,
        embedUrl,
        videoUrl: embedUrl,
        url: embedUrl,
        detailsUrl: pageUrl,
        officialViewerUrl: pageUrl,
        provider: owner,
        mediaType: 'embed',
        mediaEnabled: true,
        isLive: true,
        publicPublished: true,
        embedBlocked: false,
        verificationStatus: 'oembed_embeddable',
        layerType: LIVE_WEBCAM_LAYER,
        feedKind: 'live-webcam',
        attribution: `${owner} — ${raw.source || owner}. Intentionally public live webcam.`,
    };
    if (isForbiddenCameraSource(feed)) return null;
    return feed;
}

export function getPublicLiveWebcams() {
    const cameras = Array.isArray(catalog?.cameras) ? catalog.cameras : [];
    return cameras.map(normalizeLiveWebcam).filter(Boolean);
}

export function queryMatchesLiveWebcamLandmark(text = '') {
    const source = normalizeText(text).toLowerCase();
    if (!source) return null;
    const phrase = LANDMARK_PHRASES.find((item) => source.includes(item));
    if (!phrase) return null;
    return getPublicLiveWebcams().find((cam) => {
        const haystack = [cam.name, cam.city, ...(cam.tags || [])].join(' ').toLowerCase();
        return haystack.includes(phrase);
    }) || { name: phrase };
}

export function extractLiveWebcamCategory(text = '') {
    const source = normalizeText(text).toLowerCase();
    return CATEGORY_WORDS.find((word) => source.includes(word)) || null;
}

export function isAgencyTrafficCameraQuery(parsed = {}) {
    const raw = `${parsed.raw || ''} ${parsed.query || ''}`;
    if ((parsed.highways || []).length >= 1) return true;
    return /\b(transtar|txdot|traffic\s*cam|jamcam)\b/i.test(raw);
}

export function scoreLiveWebcam(feed, { query = '', place = null, category = null } = {}) {
    if (!feed) return 0;
    const needle = normalizeText(query).toLowerCase();
    const haystack = [
        feed.name,
        feed.city,
        feed.region,
        feed.country,
        feed.category,
        feed.owner,
        feed.source,
        ...(feed.tags || []),
    ].join(' ').toLowerCase();
    let score = 0;

    if (needle && haystack.includes(needle)) score += 50;
    for (const phrase of LANDMARK_PHRASES) {
        if (needle.includes(phrase) && haystack.includes(phrase)) score += 90;
    }
    if (category) {
        const tags = (feed.tags || []).map((tag) => String(tag).toLowerCase());
        if (String(feed.category || '').toLowerCase() === category || tags.includes(category)) {
            score += 55;
        }
    }
    if (needle.includes('beach') && feed.category === 'beach') score += 20;
    if (needle.includes('live cam') || needle.includes('webcam') || /\bcams?\b/.test(needle)) {
        score += 12;
    }
    if (place?.name && haystack.includes(String(place.name).toLowerCase())) score += 45;
    if (place && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) {
        const km = haversineKm(
            { lat: feed.lat, lng: feed.lng },
            { lat: place.latitude, lng: place.longitude }
        );
        if (km <= 12) score += 80;
        else if (km <= 40) score += 55;
        else if (km <= 90) score += 25;
    }
    return score;
}

export function matchLiveWebcams(parsed = {}) {
    const query = parsed.query || parsed.raw || '';
    const place = parsed.place;
    const category = extractLiveWebcamCategory(query) || extractLiveWebcamCategory(parsed.raw || '');
    const scored = getPublicLiveWebcams()
        .map((feed) => ({ feed, score: scoreLiveWebcam(feed, { query, place, category }) }))
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score);
    return scored.map((row) => row.feed);
}

function offsetFromId(id, place) {
    const text = String(id || '');
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
        hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
    }
    const dLat = ((hash % 100) - 50) / 2500;
    const dLng = ((((hash / 100) >>> 0) % 100) - 50) / 2500;
    return {
        lat: Number(place.latitude) + dLat,
        lng: Number(place.longitude) + dLng,
    };
}

export async function searchYouTubeLiveWebcams(placeName, place = null) {
    const youtubeApiKey = readEnvValue('VITE_YOUTUBE_API_KEY');
    if (!youtubeApiKey || !placeName) return [];
    try {
        const params = new URLSearchParams({
            part: 'snippet',
            q: `live webcam ${placeName}`,
            type: 'video',
            eventType: 'live',
            maxResults: '8',
            order: 'viewCount',
            key: youtubeApiKey,
        });
        const payload = await fetchJsonWithPolicy(`https://www.googleapis.com/youtube/v3/search?${params}`, {
            timeoutMs: 8000,
            retries: 1,
            circuitKey: `live-webcams:youtube:${placeName}`,
        });
        const items = Array.isArray(payload?.items) ? payload.items : [];
        return items.map((item) => {
            const videoId = item.id?.videoId;
            if (!videoId) return null;
            const coords = place
                ? offsetFromId(videoId, place)
                : { lat: 0, lng: 0 };
            return normalizeLiveWebcam({
                id: `livecam-yt-${videoId}`,
                name: item.snippet?.title || `Live webcam ${placeName}`,
                lat: coords.lat,
                lng: coords.lng,
                city: placeName,
                category: 'skyline',
                owner: item.snippet?.channelTitle || 'YouTube Live',
                source: 'YouTube Data API live search',
                videoId,
                pageUrl: `https://www.youtube.com/watch?v=${videoId}`,
                tags: [String(placeName || '').toLowerCase(), 'youtube live'],
            });
        }).filter(Boolean);
    } catch {
        return [];
    }
}

export function buildLiveWebcamInspector(feed) {
    const cam = feed.feedKind === 'live-webcam' ? feed : normalizeLiveWebcam(feed);
    if (!cam) return null;
    return {
        type: LIVE_WEBCAM_LAYER,
        name: cam.name,
        id: cam.id,
        city: cam.city || 'Unknown',
        category: cam.category,
        owner: cam.owner,
        source: cam.source,
        provider: cam.provider,
        latitude: Number(cam.lat).toFixed(4),
        longitude: Number(cam.lng).toFixed(4),
        videoUrl: cam.embedUrl,
        embedUrl: cam.embedUrl,
        detailsUrl: cam.pageUrl,
        officialViewerUrl: cam.pageUrl,
        pageUrl: cam.pageUrl,
        mediaType: 'embed',
        mediaEnabled: true,
        embedBlocked: false,
        attribution: cam.attribution,
        status: 'PUBLIC LIVE WEBCAM',
        verificationStatus: cam.verificationStatus,
        _entityId: cam.id,
        _longitude: cam.lng,
        _latitude: cam.lat,
        _heightM: 140,
        feedKind: 'live-webcam',
        layerType: LIVE_WEBCAM_LAYER,
        videoId: cam.videoId,
        channelId: cam.channelId,
    };
}
