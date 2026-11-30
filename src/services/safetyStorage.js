import { SAFETY_STORAGE_KEY } from '../constants/safety';
import { createIdleState } from './safetySession';

function getDefaultStorage() {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    return {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
    };
}

export function loadSafetyState(storage = getDefaultStorage()) {
    try {
        const raw = storage.getItem(SAFETY_STORAGE_KEY);
        if (!raw) return createIdleState();
        const parsed = JSON.parse(raw);
        return {
            ...createIdleState({
                displayName: parsed.displayName,
                contacts: parsed.contacts,
                shareId: parsed.shareId,
                updatedAt: parsed.updatedAt,
            }),
            consentGranted: Boolean(parsed.consentGranted),
            session: parsed.session || null,
        };
    } catch {
        return createIdleState();
    }
}

export function saveSafetyState(storage = getDefaultStorage(), state) {
    const payload = {
        consentGranted: Boolean(state?.consentGranted),
        displayName: state?.displayName || '',
        contacts: Array.isArray(state?.contacts) ? state.contacts : [],
        session: state?.session || null,
        shareId: state?.shareId || null,
        updatedAt: state?.updatedAt || Date.now(),
    };
    storage.setItem(SAFETY_STORAGE_KEY, JSON.stringify(payload));
}

export function clearSafetyState(storage = getDefaultStorage()) {
    storage.removeItem(SAFETY_STORAGE_KEY);
}
