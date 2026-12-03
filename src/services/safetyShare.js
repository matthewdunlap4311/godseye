import { SAFETY_SHARE_PATH } from '../constants/safety';
import { readEnvValue } from '../utils/runtimeEnv';
import { canTransmitLocation } from './safetyPrivacy';

function normalizeDbUrl(rawValue) {
    const trimmed = String(rawValue || '').trim().replace(/^['"]+|['"]+$/g, '');
    if (!trimmed) return '';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        const url = new URL(candidate);
        return url.toString().replace(/\/$/, '');
    } catch {
        return '';
    }
}

export function getSafetyDbUrl() {
    return normalizeDbUrl(readEnvValue('VITE_FIREBASE_RTDB_URL'));
}

export function isRemoteShareAvailable({ dbUrl } = {}) {
    return Boolean(normalizeDbUrl(dbUrl ?? getSafetyDbUrl()));
}

export function createShareId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function parseShareHash(hash = '') {
    const match = String(hash || '').match(/#\/?safe\/([a-z0-9-]+)/i);
    return match ? match[1] : null;
}

export function buildShareUrl(shareId, origin = '') {
    const base = origin || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
    return `${base}#/safe/${shareId}`;
}

function shareEndpoint(dbUrl, shareId) {
    return `${normalizeDbUrl(dbUrl)}/${SAFETY_SHARE_PATH}/${encodeURIComponent(shareId)}.json`;
}

export async function publishShare({
    fetchImpl = fetch,
    dbUrl,
    shareId,
    payload,
    trigger,
} = {}) {
    if (!canTransmitLocation(trigger)) {
        return { ok: false, error: 'privacy_local_only' };
    }
    if (!payload?.consent) {
        return { ok: false, error: 'consent_required' };
    }
    if (!isRemoteShareAvailable({ dbUrl })) {
        return { ok: false, error: 'firebase_unconfigured' };
    }
    if (!shareId) {
        return { ok: false, error: 'missing_share_id' };
    }
    const body = { ...payload };
    delete body.contacts;
    await fetchImpl(shareEndpoint(dbUrl, shareId), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    return { ok: true, shareId };
}

export async function readShare({
    fetchImpl = fetch,
    dbUrl,
    shareId,
} = {}) {
    if (!isRemoteShareAvailable({ dbUrl }) || !shareId) {
        return { ok: false, error: 'unavailable' };
    }
    const response = await fetchImpl(shareEndpoint(dbUrl, shareId), { cache: 'no-store' });
    if (!response.ok) return { ok: false, error: `http_${response.status}` };
    const payload = await response.json();
    if (!payload) return { ok: false, error: 'empty' };
    return { ok: true, payload };
}
