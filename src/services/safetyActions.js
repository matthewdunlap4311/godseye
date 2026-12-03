import useStore from '../store/useStore';
import {
    appendPoint,
    buildShareSnapshot,
    checkIn,
    evaluateOverdue,
    grantConsent,
    revokeConsent,
    startWalk,
    stopWalk,
    lastKnownFromSession,
} from './safetySession';
import { saveSafetyState, clearSafetyState } from './safetyStorage';
import {
    buildShareUrl,
    createShareId,
    getSafetyDbUrl,
    isRemoteShareAvailable,
    publishShare,
} from './safetyShare';
import { canTransmitLocation, emergencyTriggerFromSession, shouldPublishTrail } from './safetyPrivacy';
import { requestUserLocation } from './geolocation';
import { planGetMeOut } from './evacuate';
import { flyToLonLat, inspectAndMaybeTrack, enableLayer } from './globeNavigate';
import { DEFAULT_WALK_MINUTES } from '../constants/safety';
import { normalizeContact } from './safetyContacts';

function persist(state) {
    saveSafetyState(undefined, state);
    useStore.getState().setSafetyState(state);
}

function localShareUrl(shareId) {
    if (!shareId) return '';
    const origin = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return buildShareUrl(shareId, origin);
}

async function publishEmergencyTrail(state, trigger) {
    const store = useStore.getState();
    if (!shouldPublishTrail({
        trigger,
        consentGranted: state.consentGranted,
        shareId: state.shareId,
        contacts: state.contacts,
    })) {
        return '';
    }
    const dbUrl = getSafetyDbUrl();
    let next = state;
    if (!next.shareId) {
        next = { ...next, shareId: createShareId() };
        persist(next);
    }
    const shareUrl = localShareUrl(next.shareId);
    store.setSafetyShareUrl(shareUrl);
    if (!isRemoteShareAvailable({ dbUrl })) {
        return shareUrl;
    }
    const snapshot = buildShareSnapshot(next, { now: Date.now(), shareUrl });
    await publishShare({
        dbUrl,
        shareId: next.shareId,
        payload: snapshot,
        trigger,
    });
    return shareUrl;
}

export async function enableSafetyConsent({ displayName } = {}) {
    const store = useStore.getState();
    const next = grantConsent(store.safety, { now: Date.now(), displayName: displayName || store.safety.displayName });
    persist(next);
    return next;
}

export async function disableSafetyTracking() {
    const next = revokeConsent(useStore.getState().safety, { now: Date.now() });
    clearSafetyState();
    persist(next);
    const store = useStore.getState();
    store.setSafetyThreat(null);
    store.setSafetyRoute(null);
    store.setSafetyShareUrl('');
    return next;
}

export async function beginSafeWalk({
    purpose = 'safe walk',
    minutes = DEFAULT_WALK_MINUTES,
    expectedHomeAt,
    geolocation,
} = {}) {
    const store = useStore.getState();
    store.setSafetyBusy(true);
    store.setSafetyError(null);
    try {
        let state = store.safety;
        if (!state.consentGranted) {
            state = grantConsent(state, { now: Date.now() });
        }
        const location = await requestUserLocation({ geolocation }).catch((error) => {
            throw new Error(error?.message || 'Location permission is required for Safe Walk.');
        });
        const homeAt = Number(expectedHomeAt) || Date.now() + Number(minutes) * 60 * 1000;
        const started = startWalk(state, {
            purpose,
            expectedHomeAt: homeAt,
            now: Date.now(),
            location,
        });
        if (!started.ok) {
            store.setSafetyError('Turn Safe Walk on and grant location access first.');
            return started;
        }
        const next = started.state;
        persist(next);
        const viewer = store.viewerRef;
        if (viewer) {
            await flyToLonLat(viewer, location.lng, location.lat, 1800, { pitch: -40, duration: 1.6 });
        }
        inspectAndMaybeTrack({
            type: 'safety',
            name: `Safe Walk · ${purpose}`,
            status: 'LOCAL ONLY',
            purpose,
            latitude: location.lat.toFixed(4),
            longitude: location.lng.toFixed(4),
            expectedHome: new Date(homeAt).toISOString(),
            share: 'on this device until an emergency',
            _latitude: location.lat,
            _longitude: location.lng,
            _heightM: 0,
            _entityId: 'safety-self',
        });
        return { ok: true, state: next, shareUrl: localShareUrl(next.shareId) };
    } catch (error) {
        store.setSafetyError(error.message || 'Could not start Safe Walk.');
        return { ok: false, error: error.message };
    } finally {
        store.setSafetyBusy(false);
    }
}

export function recordSafetyPoint(point) {
    const store = useStore.getState();
    if (!store.safety.session?.active) return store.safety;
    const next = evaluateOverdue(appendPoint(store.safety, point), Date.now());
    persist(next);
    const trigger = emergencyTriggerFromSession(next.session);
    if (canTransmitLocation(trigger)) {
        publishEmergencyTrail(next, trigger).catch(() => {});
    }
    return next;
}

export function tickSafetyOverdue() {
    const store = useStore.getState();
    if (!store.safety.session?.active) return store.safety;
    const previousStatus = store.safety.session?.status;
    const next = evaluateOverdue(store.safety, Date.now());
    if (next.session?.status !== previousStatus) {
        persist(next);
        if (next.session?.status === 'overdue') {
            publishEmergencyTrail(next, 'overdue').catch(() => {});
        }
    }
    return next;
}

export async function markMyselfSafe({ note = "I'm safe", geolocation } = {}) {
    const store = useStore.getState();
    store.setSafetyBusy(true);
    store.setSafetyError(null);
    try {
        const location = await requestUserLocation({ geolocation }).catch(() => lastKnownFromSession(store.safety.session));
        const next = checkIn(store.safety, { now: Date.now(), location, note });
        persist(next);
        inspectAndMaybeTrack({
            type: 'safety',
            name: 'I AM SAFE',
            status: 'CHECKED IN',
            note,
            latitude: location?.lat?.toFixed?.(4) || 'n/a',
            longitude: location?.lng?.toFixed?.(4) || 'n/a',
            share: 'local only',
            _latitude: location?.lat,
            _longitude: location?.lng,
            _heightM: 0,
        });
        return { ok: true, state: next, shareUrl: '', lastKnown: location };
    } catch (error) {
        store.setSafetyError(error.message || 'Check-in failed.');
        return { ok: false, error: error.message };
    } finally {
        store.setSafetyBusy(false);
    }
}

export async function endSafeWalk({ reason = 'home' } = {}) {
    const next = stopWalk(useStore.getState().safety, { now: Date.now(), reason });
    persist(next);
    return next;
}

export async function runGetMeOut({ geolocation } = {}) {
    const store = useStore.getState();
    store.setSafetyBusy(true);
    store.setSafetyError(null);
    try {
        const origin = await requestUserLocation({ geolocation }).catch(
            () => lastKnownFromSession(store.safety.session)
        );
        if (!origin) {
            throw new Error('Location permission is required for Get Me Out.');
        }
        enableLayer('weatherAlerts');
        enableLayer('fireHotspots');
        enableLayer('seismic');
        const result = await planGetMeOut({ origin, store: store });
        store.setSafetyThreat(result.threat ? { ...result.threat, radiusM: result.radiusM } : null);
        store.setSafetyRoute(result.route || null);
        let next = store.safety;
        if (next.session?.active) {
            next = appendPoint(next, origin);
            if (next.session) {
                next.session.status = 'emergency';
            }
            persist(next);
        }
        const shareUrl = await publishEmergencyTrail(next, 'evacuate');
        const viewer = store.viewerRef;
        if (viewer && result.route?.destination) {
            await flyToLonLat(viewer, origin.lng, origin.lat, 4200, { pitch: -45, duration: 1.8 });
        }
        inspectAndMaybeTrack({
            type: 'safety',
            name: result.threat ? `GET ME OUT · ${result.threat.name}` : 'GET ME OUT',
            status: 'USER-TRIGGERED',
            threat: result.threat?.name || 'none nearby',
            distanceKm: result.distanceM ? `${(result.distanceM / 1000).toFixed(1)} km` : 'n/a',
            heading: result.route ? `${Math.round(result.route.heading)}°` : 'n/a',
            method: result.route?.method || 'heuristic',
            notify: shareUrl
                ? 'Last-known trail published because you triggered Get Me Out.'
                : 'Contacts are not notified until you tap send.',
            share: shareUrl || 'local only',
            latitude: origin.lat.toFixed(4),
            longitude: origin.lng.toFixed(4),
            _latitude: origin.lat,
            _longitude: origin.lng,
            _heightM: 0,
            _entityId: 'safety-self',
        });
        return { ok: true, ...result, origin, shareUrl };
    } catch (error) {
        store.setSafetyError(error.message || 'Get Me Out failed.');
        return { ok: false, error: error.message };
    } finally {
        store.setSafetyBusy(false);
    }
}

export function addSafetyContact(input) {
    const parsed = normalizeContact(input);
    if (!parsed.ok) return parsed;
    const store = useStore.getState();
    const contacts = [...(store.safety.contacts || []), parsed.contact];
    persist({ ...store.safety, contacts, updatedAt: Date.now() });
    return parsed;
}

export function removeSafetyContact(id) {
    const store = useStore.getState();
    persist({
        ...store.safety,
        contacts: (store.safety.contacts || []).filter((contact) => contact.id !== id),
        updatedAt: Date.now(),
    });
}

export async function ensureShareLink() {
    const store = useStore.getState();
    if (!store.safety.consentGranted) {
        return { ok: false, error: 'consent_required' };
    }
    const next = { ...store.safety, shareId: store.safety.shareId || createShareId() };
    persist(next);
    const shareUrl = localShareUrl(next.shareId);
    store.setSafetyShareUrl(shareUrl);
    return {
        ok: true,
        shareUrl,
        remote: false,
        dormant: true,
    };
}
