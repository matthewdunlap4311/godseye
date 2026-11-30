import { describe, expect, it } from 'vitest';
import { clearSafetyState, loadSafetyState, saveSafetyState } from '../../src/services/safetyStorage';
import { createIdleState, grantConsent } from '../../src/services/safetySession';

function memoryStorage() {
    const map = new Map();
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)); },
        removeItem: (key) => { map.delete(key); },
        _map: map,
    };
}

describe('safetyStorage', () => {
    it('returns idle state when nothing is stored', () => {
        const state = loadSafetyState(memoryStorage());
        expect(state.consentGranted).toBe(false);
        expect(state.session).toBeNull();
    });

    it('persists consented local-only state', () => {
        const storage = memoryStorage();
        const consented = grantConsent(createIdleState(), { now: 1, displayName: 'Matt' });
        saveSafetyState(storage, consented);
        const loaded = loadSafetyState(storage);
        expect(loaded.consentGranted).toBe(true);
        expect(loaded.displayName).toBe('Matt');
    });

    it('clears local state on demand', () => {
        const storage = memoryStorage();
        saveSafetyState(storage, grantConsent(createIdleState(), { now: 1 }));
        clearSafetyState(storage);
        expect(loadSafetyState(storage).consentGranted).toBe(false);
    });
});
