import { describe, expect, it } from 'vitest';
import {
    canTransmitLocation,
    EMERGENCY_SHARE_TRIGGERS,
    shouldPublishTrail,
} from '../../src/services/safetyPrivacy';

describe('safetyPrivacy', () => {
    it('lists only user-triggered emergency share events', () => {
        expect([...EMERGENCY_SHARE_TRIGGERS].sort()).toEqual(
            ['evacuate', 'missed-checkin', 'overdue'].sort()
        );
    });

    it('blocks location transmission during a normal Safe Walk session', () => {
        expect(canTransmitLocation(null)).toBe(false);
        expect(canTransmitLocation('walk')).toBe(false);
        expect(canTransmitLocation('point')).toBe(false);
        expect(canTransmitLocation('checkin')).toBe(false);
        expect(canTransmitLocation('home')).toBe(false);
        expect(canTransmitLocation('share-link')).toBe(false);
    });

    it('allows transmission only for Get Me Out, missed check-in, or an expired timer', () => {
        expect(canTransmitLocation('evacuate')).toBe(true);
        expect(canTransmitLocation('overdue')).toBe(true);
        expect(canTransmitLocation('missed-checkin')).toBe(true);
    });

    it('does not publish a trail unless the user already chose contacts or a share link', () => {
        expect(shouldPublishTrail({
            trigger: 'evacuate',
            consentGranted: true,
            shareId: null,
            contacts: [],
        })).toBe(false);
        expect(shouldPublishTrail({
            trigger: 'overdue',
            consentGranted: true,
            shareId: 'abc',
            contacts: [],
        })).toBe(true);
        expect(shouldPublishTrail({
            trigger: 'evacuate',
            consentGranted: true,
            shareId: null,
            contacts: [{ notifyOnEmergency: true }],
        })).toBe(true);
        expect(shouldPublishTrail({
            trigger: 'overdue',
            consentGranted: true,
            shareId: null,
            contacts: [{ notifyOnMissedCheckIn: true }],
        })).toBe(true);
        expect(shouldPublishTrail({
            trigger: 'checkin',
            consentGranted: true,
            shareId: 'abc',
            contacts: [{ notifyOnEmergency: true }],
        })).toBe(false);
        expect(shouldPublishTrail({
            trigger: 'evacuate',
            consentGranted: false,
            shareId: null,
            contacts: [{ notifyOnEmergency: true }],
        })).toBe(true);
        expect(shouldPublishTrail({
            trigger: 'overdue',
            consentGranted: false,
            shareId: 'abc',
            contacts: [],
        })).toBe(false);
    });
});
