import { parseCommand } from './commandParser';
import { resolveSatelliteOmm } from './celestrak';
import { hydrateOmmRecords, propagateSatrec, buildSatelliteInspector } from './satellitePropagate';
import { resolvePublicCameras } from './publicCameras';
import { resolveFlight, buildFlightInspector } from './flightLookup';
import { applyCameraEmbedPolicy } from './agencyCameras';
import { flyToLonLat, inspectAndMaybeTrack, enableLayer, buildCameraInspector } from './globeNavigate';
import {
    buildLiveWebcamInspector,
    isAgencyTrafficCameraQuery,
    matchLiveWebcams,
    searchYouTubeLiveWebcams,
} from './publicLiveWebcams';
import useStore from '../store/useStore';
import { handleSafetyCommand } from './safetyCommand';
import {
    beginSafeWalk,
    markMyselfSafe,
    runGetMeOut,
} from './safetyActions';

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForEntity(viewer, entityId, timeoutMs = 8000) {
    if (!viewer || !entityId) return null;
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        if (viewer.isDestroyed()) return null;
        const entity = viewer.entities.getById(entityId);
        if (entity) return entity;
        await wait(200);
    }
    return null;
}

async function resolveSatelliteTarget(parsed) {
    const query = parsed.noradId || parsed.query;
    const { records, source } = await resolveSatelliteOmm(query);
    if (!records.length) {
        return { ok: false, message: `No satellite matched “${query}”.` };
    }
    const hydrated = hydrateOmmRecords(records);
    if (!hydrated.length) {
        return { ok: false, message: `Found ${records.length} OMM row(s) but could not propagate them.` };
    }
    const record = hydrated[0];
    const position = propagateSatrec(record.satrec);
    if (!position) {
        return { ok: false, message: `Could not compute a live position for ${record.name}.` };
    }
    return {
        ok: true,
        kind: 'satellite',
        record,
        position,
        source,
        inspector: buildSatelliteInspector(record, position, { catalogSource: source }),
    };
}

async function resolveCameraTarget(parsed, context) {
    const trafficQuery = isAgencyTrafficCameraQuery(parsed);
    let live = trafficQuery ? [] : matchLiveWebcams(parsed);
    if (!trafficQuery && parsed.place?.name) {
        const youtube = await searchYouTubeLiveWebcams(parsed.place.name, parsed.place);
        const seen = new Set(live.map((cam) => cam.id));
        for (const feed of youtube) {
            if (feed && !seen.has(feed.id)) {
                live.push(feed);
                seen.add(feed.id);
            }
        }
    }

    if (live.length && !trafficQuery) {
        const best = live[0];
        if (live.length > 1 && (parsed.place || extractCategory(parsed))) {
            return {
                ok: true,
                kind: 'camera-picker',
                cameras: live.slice(0, 8),
                message: 'Several public live webcams match. Pick one.',
            };
        }
        return {
            ok: true,
            kind: best.feedKind === 'live-webcam' ? 'live-webcam' : 'camera',
            camera: best,
            cameras: live,
        };
    }

    const result = await resolvePublicCameras(parsed, { layerFeeds: context.cctvFeeds });
    const cameras = (result.cameras || []).map(applyCameraEmbedPolicy);
    if (!cameras.length) {
        return { ok: false, message: `No public camera matched “${parsed.query}”.` };
    }
    const best = cameras[0];
    if (cameras.length > 1 && (parsed.highways.length >= 2 || parsed.place)) {
        const top = cameras.slice(0, 8);
        const closeScores = top.length > 1;
        if (closeScores) {
            return {
                ok: true,
                kind: 'camera-picker',
                cameras: top,
                message: 'Several public cameras match. Pick one.',
            };
        }
    }
    const kind = best.feedKind === 'live-webcam' ? 'live-webcam' : 'camera';
    return { ok: true, kind, camera: best, cameras };
}

function extractCategory(parsed) {
    const text = `${parsed.query || ''} ${parsed.raw || ''}`.toLowerCase();
    return /\b(beach|ski|zoo|aquarium|volcano|airport|park|skyline|port)\b/.test(text);
}

async function resolveFlightTarget(parsed, context) {
    const query = parsed.flight?.value || parsed.query;
    const result = await resolveFlight(query, { feed: context.aircraftFeed });
    if (!result.flights.length) {
        return { ok: false, message: `No airborne flight matched “${query}”.` };
    }
    return {
        ok: true,
        kind: 'flight',
        flight: result.flights[0],
        flights: result.flights.slice(0, 8),
        source: result.source,
    };
}

function resolvePlaceTarget(parsed) {
    if (!parsed.place) {
        return { ok: false, message: `No place matched “${parsed.query}”.` };
    }
    return { ok: true, kind: 'place', place: parsed.place };
}

export async function executeParsedCommand(parsed, context = {}, forcedIntent = null) {
    const intent = forcedIntent || parsed.intent;
    if (intent === 'ambiguous') {
        return {
            ok: false,
            ambiguous: true,
            options: parsed.options,
            parsed,
            message: 'Which kind of target?',
        };
    }
    if (intent === 'satellite') return resolveSatelliteTarget(parsed);
    if (intent === 'camera') return resolveCameraTarget(parsed, context);
    if (intent === 'flight') return resolveFlightTarget(parsed, context);
    if (intent === 'place') return resolvePlaceTarget(parsed);
    if (intent === 'safewalk' || intent === 'checkin' || intent === 'evacuate') {
        const safety = handleSafetyCommand(parsed, {
            state: useStore.getState().safety,
            now: Date.now(),
        });
        return { ...safety, message: safety.kind };
    }
    return { ok: false, message: `Could not parse “${parsed.raw}”. Try “show me the ISS”, “cam in Tokyo”, or “flight UAL123”.` };
}

export async function flyResolvedTarget(viewer, result) {
    if (!result?.ok || !viewer) return;

    if (result.kind === 'satellite') {
        enableLayer('satellites');
        const height = Math.max(180000, (result.position.heightM || 400000) + 180000);
        await flyToLonLat(viewer, result.position.longitude, result.position.latitude, height, {
            pitch: -28,
            duration: 2.4,
        });
        inspectAndMaybeTrack(result.inspector, {
            follow: true,
            trackType: 'satellites',
            trackView: 'ORBIT',
        });
        useStore.getState().setPendingFocus?.({
            type: 'satellites',
            entityId: result.inspector._entityId,
            noradId: result.record.id,
        });
        await waitForEntity(viewer, result.inspector._entityId, 6000);
        return;
    }

    if (result.kind === 'live-webcam') {
        enableLayer('liveWebcams');
        const cam = result.camera;
        await flyToLonLat(viewer, Number(cam.lng), Number(cam.lat), 2800, { pitch: -35, duration: 2 });
        inspectAndMaybeTrack(buildLiveWebcamInspector(cam), { follow: false });
        useStore.getState().setLiveWebcamPlayer?.(cam);
        return;
    }

    if (result.kind === 'camera') {
        enableLayer('cctv');
        const cam = result.camera;
        await flyToLonLat(viewer, Number(cam.lng), Number(cam.lat), 2400, { pitch: -35, duration: 2 });
        inspectAndMaybeTrack(buildCameraInspector(cam), { follow: false });
        return;
    }

    if (result.kind === 'flight') {
        enableLayer('aircraft');
        const flight = result.flight;
        const inspector = buildFlightInspector(flight);
        await flyToLonLat(viewer, flight.longitude, flight.latitude, Math.max(8000, flight.altitudeM + 2500), {
            pitch: -25,
            heading: flight.headingDeg || 0,
            duration: 2.2,
        });
        inspectAndMaybeTrack(inspector, { follow: true, trackType: 'aircraft', trackView: 'CHASE' });
        useStore.getState().setPendingFocus?.({
            type: 'aircraft',
            entityId: inspector._entityId,
            icao24: flight.id,
        });
        await waitForEntity(viewer, inspector._entityId, 8000);
        return;
    }

    if (result.kind === 'place') {
        const place = result.place;
        await flyToLonLat(viewer, place.longitude, place.latitude, place.height || 180000, {
            pitch: place.pitch || -65,
            duration: 2,
        });
        inspectAndMaybeTrack({
            type: 'place',
            name: place.name,
            latitude: place.latitude.toFixed(4),
            longitude: place.longitude.toFixed(4),
            status: 'CITY FOCUS',
            _longitude: place.longitude,
            _latitude: place.latitude,
            _heightM: 0,
        }, { follow: false });
        return;
    }

}

async function applySafetyResult(result) {
    if (!result?.ok) return;
    if (result.kind !== 'safewalk-consent' && result.kind !== 'safewalk-start' && result.kind !== 'checkin' && result.kind !== 'evacuate') {
        return;
    }
    useStore.getState().setSafetyPanelOpen(true);
    if (result.kind === 'safewalk-start') {
        await beginSafeWalk({
            purpose: result.purpose,
            expectedHomeAt: result.expectedHomeAt,
        });
        return;
    }
    if (result.kind === 'checkin') {
        await markMyselfSafe();
        return;
    }
    if (result.kind === 'evacuate') {
        await runGetMeOut();
    }
}

export async function runCommand(text, { viewer, forcedIntent } = {}) {
    const parsed = parseCommand(text);
    const store = useStore.getState();
    const context = {
        aircraftFeed: store.aircraftFeedData || store.layers?.aircraft?.data || [],
        cctvFeeds: store.layers?.cctv?.data || [],
    };
    const result = await executeParsedCommand(parsed, context, forcedIntent);
    await applySafetyResult(result);
    if (result.ok && result.kind !== 'camera-picker' && viewer) {
        await flyResolvedTarget(viewer, result);
    }
    if (result.ok && result.kind === 'live-webcam' && !viewer) {
        useStore.getState().setLiveWebcamPlayer?.(result.camera);
    }
    return { parsed, result };
}
