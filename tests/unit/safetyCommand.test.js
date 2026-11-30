import { describe, expect, it } from 'vitest';
import { parseCommand } from '../../src/services/commandParser';
import { handleSafetyCommand } from '../../src/services/safetyCommand';
import { createIdleState, grantConsent } from '../../src/services/safetySession';

const NOW = Date.parse('2026-11-30T06:00:00Z');

describe('safetyCommand', () => {
    it('opens a consent gate instead of auto-starting a first walk', () => {
        const parsed = parseCommand("I'm going for a night run");
        const result = handleSafetyCommand(parsed, { state: createIdleState(), now: NOW });
        expect(result.ok).toBe(true);
        expect(result.kind).toBe('safewalk-consent');
        expect(result.purpose).toMatch(/night run/i);
        expect(result.start).toBeUndefined();
    });

    it('starts a walk only after consent was already granted', () => {
        const parsed = parseCommand('safe walk');
        const state = grantConsent(createIdleState(), { now: NOW });
        const result = handleSafetyCommand(parsed, { state, now: NOW });
        expect(result.kind).toBe('safewalk-start');
        expect(result.expectedHomeAt).toBe(NOW + 90 * 60 * 1000);
    });

    it('never starts tracking from a check-in or evacuate command', () => {
        const idle = createIdleState();
        const checkin = handleSafetyCommand(parseCommand("I'm safe"), { state: idle, now: NOW });
        expect(checkin.kind).toBe('checkin');
        const evacuate = handleSafetyCommand(parseCommand('get me out'), { state: idle, now: NOW });
        expect(evacuate.kind).toBe('evacuate');
        expect(evacuate.autoNotify).toBe(false);
    });
});
