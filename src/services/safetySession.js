import { calculateDistanceM } from '../utils/geo';
import {
    MAX_TRAIL_POINTS,
    MIN_POINT_DISTANCE_M,
    SHARE_TRAIL_LIMIT,
    SAFETY_SCHEMA,
} from '../constants/safety';

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function normalizePoint(point) {
    const lat = Number(point?.lat);
    const lng = Number(point?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
        lat,
        lng,
        ts: Number(point?.ts) || Date.now(),
        accuracy: Number.isFinite(Number(point?.accuracy)) ? Number(point.accuracy) : null,
    };
}

export function createIdleState(seed = {}) {
    return {
        consentGranted: false,
        displayName: String(seed.displayName || ''),
        contacts: Array.isArray(seed.contacts) ? seed.contacts.map((contact) => ({ ...contact })) : [],
        session: null,
        shareId: seed.shareId || null,
        updatedAt: Number(seed.updatedAt) || 0,
    };
}

export function grantConsent(state, { now = Date.now(), displayName } = {}) {
    const next = clone(state || createIdleState());
    next.consentGranted = true;
    if (displayName) next.displayName = String(displayName).trim();
    next.updatedAt = now;
    return next;
}

export function revokeConsent(state, { now = Date.now() } = {}) {
    return {
        ...createIdleState(),
        updatedAt: now,
    };
}

export function startWalk(state, {
    purpose = 'safe walk',
    expectedHomeAt,
    now = Date.now(),
    location = null,
} = {}) {
    const current = clone(state || createIdleState());
    if (!current.consentGranted) {
        return { ok: false, code: 'consent_required', state: current };
    }
    const point = normalizePoint(location);
    current.session = {
        id: `walk-${now}`,
        active: true,
        status: 'active',
        purpose: String(purpose || 'safe walk').trim() || 'safe walk',
        startedAt: now,
        expectedHomeAt: Number(expectedHomeAt) || now,
        lastCheckInAt: null,
        endedAt: null,
        points: point ? [point] : [],
    };
    current.updatedAt = now;
    return { ok: true, state: current };
}

export function appendPoint(state, rawPoint, {
    maxPoints = MAX_TRAIL_POINTS,
    minDistanceM = MIN_POINT_DISTANCE_M,
} = {}) {
    const next = clone(state || createIdleState());
    if (!next.session?.active) return next;
    const point = normalizePoint(rawPoint);
    if (!point) return next;
    const points = next.session.points || [];
    const last = points[points.length - 1];
    if (last) {
        const distance = calculateDistanceM(last.lat, last.lng, point.lat, point.lng);
        if (Number.isFinite(distance) && distance < minDistanceM) {
            last.ts = point.ts;
            last.accuracy = point.accuracy;
            next.session.points = points;
            return next;
        }
    }
    points.push(point);
    next.session.points = points.slice(-maxPoints);
    return next;
}

export function evaluateOverdue(state, now = Date.now()) {
    const next = clone(state || createIdleState());
    const session = next.session;
    if (!session?.active) return next;
    if (session.status === 'safe' || session.status === 'home') return next;
    if (!Number.isFinite(session.expectedHomeAt)) return next;
    const checkedInLate = Number(session.lastCheckInAt) >= session.expectedHomeAt;
    if (now > session.expectedHomeAt && !checkedInLate) {
        session.status = 'overdue';
        next.updatedAt = now;
    }
    return next;
}

export function checkIn(state, { now = Date.now(), location = null, note = '' } = {}) {
    const next = clone(state || createIdleState());
    if (location) {
        Object.assign(next, appendPoint(next, location));
    }
    if (!next.session) {
        next.session = {
            id: `checkin-${now}`,
            active: false,
            status: 'safe',
            purpose: 'check-in',
            startedAt: now,
            expectedHomeAt: now,
            lastCheckInAt: now,
            endedAt: now,
            points: location ? [normalizePoint(location)].filter(Boolean) : [],
            note: String(note || '').trim(),
        };
        next.updatedAt = now;
        return next;
    }
    next.session.status = 'safe';
    next.session.lastCheckInAt = now;
    next.session.note = String(note || "I'm safe").trim();
    next.updatedAt = now;
    return next;
}

export function stopWalk(state, { now = Date.now(), reason = 'home' } = {}) {
    const next = clone(state || createIdleState());
    if (!next.session) return next;
    next.session.active = false;
    next.session.status = reason === 'cancel' ? 'cancelled' : 'home';
    next.session.endedAt = now;
    next.updatedAt = now;
    return next;
}

export function lastKnownFromSession(session) {
    const points = Array.isArray(session?.points) ? session.points : [];
    return points.length ? points[points.length - 1] : null;
}

export function buildShareSnapshot(state, { now = Date.now(), shareUrl = '' } = {}) {
    const session = state?.session || null;
    const lastKnown = lastKnownFromSession(session);
    const trail = (session?.points || []).slice(-SHARE_TRAIL_LIMIT).map((point) => ({
        lat: point.lat,
        lng: point.lng,
        ts: point.ts,
    }));
    return {
        schema: SAFETY_SCHEMA,
        consent: Boolean(state?.consentGranted),
        displayName: state?.displayName || 'GodsEye user',
        status: session?.status || 'idle',
        purpose: session?.purpose || '',
        expectedHomeAt: session?.expectedHomeAt || null,
        lastCheckInAt: session?.lastCheckInAt || null,
        updatedAt: now,
        lastKnown,
        trail,
        shareUrl: shareUrl || '',
        note: session?.note || '',
    };
}
