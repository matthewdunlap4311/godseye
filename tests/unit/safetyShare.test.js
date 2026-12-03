import { describe, expect, it, vi } from 'vitest';
import {
    createShareId,
    isRemoteShareAvailable,
    publishShare,
    readShare,
} from '../../src/services/safetyShare';

describe('safetyShare', () => {
    it('creates an unguessable share id', () => {
        const a = createShareId();
        const b = createShareId();
        expect(a).toMatch(/^[a-z0-9-]{16,}$/i);
        expect(a).not.toBe(b);
    });

    it('is unavailable without a Firebase RTDB url', () => {
        expect(isRemoteShareAvailable({ dbUrl: '' })).toBe(false);
        expect(isRemoteShareAvailable({ dbUrl: 'https://demo.firebaseio.com' })).toBe(true);
    });

    it('refuses to publish during a normal session even with consent', async () => {
        const fetchImpl = vi.fn();
        const result = await publishShare({
            fetchImpl,
            dbUrl: 'https://demo.firebaseio.com',
            shareId: 'share-1',
            trigger: 'walk',
            payload: { consent: true, lastKnown: { lat: 1, lng: 2 } },
        });
        expect(result.ok).toBe(false);
        expect(result.error).toBe('privacy_local_only');
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('publishes an opt-in snapshot only on an emergency trigger', async () => {
        const fetchImpl = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
        const result = await publishShare({
            fetchImpl,
            dbUrl: 'https://demo.firebaseio.com',
            shareId: 'share-1',
            trigger: 'overdue',
            payload: { consent: true, lastKnown: { lat: 1, lng: 2 } },
        });
        expect(result.ok).toBe(true);
        const url = String(fetchImpl.mock.calls[0][0]);
        expect(url).toContain('/safetyShares/share-1.json');
        expect(fetchImpl.mock.calls[0][1].method).toBe('PUT');
        const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
        expect(body.consent).toBe(true);
        expect(body.contacts).toBeUndefined();
    });

    it('refuses to publish a snapshot that is not marked consent=true', async () => {
        const fetchImpl = vi.fn();
        const result = await publishShare({
            fetchImpl,
            dbUrl: 'https://demo.firebaseio.com',
            shareId: 'share-1',
            payload: { lastKnown: { lat: 1, lng: 2 } },
        });
        expect(result.ok).toBe(false);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('reads a share snapshot for a trusted contact link', async () => {
        const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
            consent: true,
            lastKnown: { lat: 30.3, lng: -95.4 },
        }), { status: 200 }));
        const result = await readShare({
            fetchImpl,
            dbUrl: 'https://demo.firebaseio.com',
            shareId: 'share-1',
        });
        expect(result.ok).toBe(true);
        expect(result.payload.lastKnown.lat).toBe(30.3);
    });
});
