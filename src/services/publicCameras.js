/**
 * Public-camera discovery used by the command box.
 *
 * Sources are intentionally published feeds only: Houston TranStar / TxDOT
 * catalogs, existing municipal 511 / Caltrans / TfL / Austin feeds, curated
 * WorldCams, and optional YouTube Data API live-webcam search.
 */
import { WORLDCAMS_FEEDS } from '../constants/worldcamsFeeds';
import { isForbiddenCameraSource } from '../constants/cameraPolicy';
import { getRuntimeKey } from '../utils/runtimeEnv';
import { fetchJsonWithPolicy } from '../utils/network';
import { loadHoustonCameraCatalog, scoreCameraMatch } from './agencyCameras';

function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function normalizeWorldcam(feed) {
    return {
        ...feed,
        publicPublished: true,
        provider: feed.provider || 'WorldCams',
        mediaEnabled: Boolean(feed.videoUrl || feed.url),
        officialViewerUrl: feed.detailsUrl || feed.videoUrl || null,
    };
}

async function searchYouTubeLiveForPlace(placeName) {
    const youtubeApiKey = getRuntimeKey('VITE_YOUTUBE_API_KEY', ' YouTube live CCTV discovery');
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
            circuitKey: `cameras:youtube:${placeName}`,
        });
        const items = Array.isArray(payload?.items) ? payload.items : [];
        return items.map((item) => {
            const videoId = item.id?.videoId;
            if (!videoId) return null;
            return {
                id: `yt-live-${videoId}`,
                name: item.snippet?.title || `Live webcam ${placeName}`,
                city: placeName,
                provider: 'YouTube Live',
                mediaType: 'embed',
                mediaEnabled: true,
                isLive: true,
                publicPublished: true,
                videoUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`,
                fallbackUrl: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
                detailsUrl: `https://www.youtube.com/watch?v=${videoId}`,
                officialViewerUrl: `https://www.youtube.com/watch?v=${videoId}`,
            };
        }).filter(Boolean);
    } catch {
        return [];
    }
}

export async function collectPublicCameras({ layerFeeds = [] } = {}) {
    const agency = await loadHoustonCameraCatalog();
    const world = (WORLDCAMS_FEEDS || []).map(normalizeWorldcam);
    const live = Array.isArray(layerFeeds) ? layerFeeds : [];
    const merged = [...agency, ...live, ...world].filter((feed) => (
        feed &&
        Number.isFinite(Number(feed.lat)) &&
        Number.isFinite(Number(feed.lng)) &&
        !isForbiddenCameraSource(feed)
    ));
    return merged;
}

export async function resolvePublicCameras(parsed, { layerFeeds = [] } = {}) {
    const cameras = await collectPublicCameras({ layerFeeds });
    const highways = parsed.highways || [];
    const place = parsed.place;
    const query = parsed.query || parsed.raw || '';

    const scored = cameras
        .map((feed) => ({ feed, score: scoreCameraMatch(feed, { query, highways, place }) }))
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score);

    if (place && scored.length < 3) {
        const nearby = cameras
            .map((feed) => ({
                feed,
                km: haversineKm(
                    { lat: Number(feed.lat), lng: Number(feed.lng) },
                    { lat: place.latitude, lng: place.longitude }
                ),
            }))
            .filter((row) => row.km <= 80)
            .sort((a, b) => a.km - b.km)
            .slice(0, 12)
            .map((row) => ({ feed: row.feed, score: Math.max(10, 80 - row.km) }));
        for (const row of nearby) {
            if (!scored.some((existing) => existing.feed.id === row.feed.id)) {
                scored.push(row);
            }
        }
        scored.sort((a, b) => b.score - a.score);
    }

    let youtube = [];
    if (place?.name) {
        youtube = await searchYouTubeLiveForPlace(place.name);
        youtube = youtube.map((feed) => ({
            ...feed,
            lat: place.latitude + (Math.random() - 0.5) * 0.04,
            lng: place.longitude + (Math.random() - 0.5) * 0.04,
        }));
    }

    const rankedFeeds = scored.map((row) => row.feed);
    return {
        cameras: [...youtube, ...rankedFeeds],
        best: youtube[0] || rankedFeeds[0] || null,
    };
}
