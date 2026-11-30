import { describe, expect, it } from 'vitest';
import {
    appendPoint,
    buildShareSnapshot,
    checkIn,
    createIdleState,
    evaluateOverdue,
    grantConsent,
    revokeConsent,
    startWalk,
    stopWalk,
} from '../../src/services/safetySession';

const NOW = Date.parse('2026-11-30T06:00:00Z');
const HOME_AT = NOW + 60 * 60 * 1000;
const POINT_A = { lat: 30.3119, lng: -95.456, ts: NOW, accuracy: 12 };
const POINT_B = { lat: 30.3219, lng: -95.446, ts: NOW + 60_000, accuracy: 8 };

describe('safetySession', () => {
    it('starts idle with tracking off and no trail', () => {
        const state = createIdleState();
        expect(state.consentGranted).toBe(false);
        expect(state.session).toBeNull();
        expect(state.contacts).toEqual([]);
    });

    it('refuses to start a walk without explicit consent', () => {
        const idle = createIdleState();
        const result = startWalk(idle, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        });
        expect(result.ok).toBe(false);
        expect(result.code).toBe('consent_required');
        expect(result.state.session).toBeNull();
    });

    it('starts an opt-in walk and records the first GPS point', () => {
        const consented = grantConsent(createIdleState(), { now: NOW, displayName: 'Matt' });
        const result = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        });
        expect(result.ok).toBe(true);
        expect(result.state.session.status).toBe('active');
        expect(result.state.session.purpose).toBe('night run');
        expect(result.state.session.points[0]).toMatchObject({ lat: POINT_A.lat, lng: POINT_A.lng });
    });

    it('appends later GPS points while walking', () => {
        const consented = grantConsent(createIdleState(), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const next = appendPoint(started, POINT_B);
        expect(next.session.points).toHaveLength(2);
        expect(next.session.points[1].lat).toBe(POINT_B.lat);
    });

    it('marks the walk overdue after the expected home time with no check-in', () => {
        const consented = grantConsent(createIdleState(), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const overdue = evaluateOverdue(started, HOME_AT + 1000);
        expect(overdue.session.status).toBe('overdue');
    });

    it('clears overdue status when the user checks in as safe', () => {
        const consented = grantConsent(createIdleState(), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const overdue = evaluateOverdue(started, HOME_AT + 1000);
        const safe = checkIn(overdue, { now: HOME_AT + 2000, location: POINT_B, note: "I'm safe" });
        expect(safe.session.status).toBe('safe');
        expect(safe.session.lastCheckInAt).toBe(HOME_AT + 2000);
    });

    it('keeps the last-known trail after the user stops the walk', () => {
        const consented = grantConsent(createIdleState(), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const withTrail = appendPoint(started, POINT_B);
        const stopped = stopWalk(withTrail, { now: NOW + 120_000, reason: 'home' });
        expect(stopped.session.status).toBe('home');
        expect(stopped.session.points).toHaveLength(2);
        expect(stopped.session.active).toBe(false);
    });

    it('share snapshots never include contacts', () => {
        const consented = grantConsent(createIdleState({
            contacts: [{ id: 'c1', name: 'Sam', channel: 'sms', value: '+15555550100' }],
        }), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const snapshot = buildShareSnapshot(started, { now: NOW });
        expect(snapshot.contacts).toBeUndefined();
        expect(JSON.stringify(snapshot)).not.toContain('5555550100');
        expect(snapshot.lastKnown.lat).toBe(POINT_A.lat);
        expect(snapshot.consent).toBe(true);
    });

    it('wipes the trail when consent is revoked', () => {
        const consented = grantConsent(createIdleState(), { now: NOW });
        const started = startWalk(consented, {
            purpose: 'night run',
            expectedHomeAt: HOME_AT,
            now: NOW,
            location: POINT_A,
        }).state;
        const revoked = revokeConsent(started, { now: NOW + 1 });
        expect(revoked.consentGranted).toBe(false);
        expect(revoked.session).toBeNull();
        expect(revoked.contacts).toEqual([]);
    });
});
