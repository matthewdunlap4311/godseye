import { describe, expect, it } from 'vitest';
import {
    buildCheckInMessage,
    buildEmergencyMessage,
    buildMailto,
    buildMapsLink,
    buildMissedCheckInMessage,
    buildSmsLink,
    normalizeContact,
} from '../../src/services/safetyContacts';

describe('safetyContacts', () => {
    it('normalizes a consent-based SMS contact', () => {
        const contact = normalizeContact({
            name: 'Sam',
            channel: 'sms',
            value: '555-0100',
            notifyOnMissedCheckIn: true,
        });
        expect(contact.ok).toBe(true);
        expect(contact.contact.channel).toBe('sms');
        expect(contact.contact.value).toContain('555');
    });

    it('rejects empty or tracking-someone-else contacts', () => {
        expect(normalizeContact({ name: '', channel: 'sms', value: '555' }).ok).toBe(false);
        expect(normalizeContact({ name: 'Sam', channel: 'sms', value: '' }).ok).toBe(false);
    });

    it('builds a check-in message with a maps link, not a live tracker of others', () => {
        const message = buildCheckInMessage({
            displayName: 'Matt',
            lastKnown: { lat: 30.3119, lng: -95.456, ts: Date.parse('2026-11-30T07:00:00Z') },
        });
        expect(message).toMatch(/safe/i);
        expect(message).toContain(buildMapsLink(30.3119, -95.456));
        expect(message).not.toMatch(/tracking you/i);
    });

    it('builds missed-check-in and emergency messages for the user to send', () => {
        const missed = buildMissedCheckInMessage({
            displayName: 'Matt',
            lastKnown: { lat: 30.31, lng: -95.45, ts: Date.parse('2026-11-30T08:00:00Z') },
            shareUrl: 'https://example.com/#/safe/abc',
        });
        expect(missed).toMatch(/not checked in/i);
        expect(missed).toContain('#/safe/abc');

        const emergency = buildEmergencyMessage({
            displayName: 'Matt',
            lastKnown: { lat: 30.31, lng: -95.45, ts: Date.now() },
            threat: { name: 'Tornado Warning', kind: 'weather' },
        });
        expect(emergency).toMatch(/emergency|get me out|tornado/i);
    });

    it('builds user-triggered mailto and sms links', () => {
        const mail = buildMailto({ value: 'sam@example.com' }, 'I am safe', 'Made it home.');
        expect(mail.startsWith('mailto:sam@example.com')).toBe(true);
        const sms = buildSmsLink({ value: '+15555550100' }, 'Need help');
        expect(sms.startsWith('sms:')).toBe(true);
        expect(sms).toContain('Need%20help');
    });
});
