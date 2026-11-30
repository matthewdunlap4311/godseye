import { DEFAULT_WALK_MINUTES } from '../constants/safety';

export function handleSafetyCommand(parsed, { state, now = Date.now() } = {}) {
    const intent = parsed?.intent;
    if (intent === 'safewalk') {
        const purpose = parsed.purpose || 'safe walk';
        if (!state?.consentGranted) {
            return { ok: true, kind: 'safewalk-consent', purpose };
        }
        return {
            ok: true,
            kind: 'safewalk-start',
            purpose,
            expectedHomeAt: now + DEFAULT_WALK_MINUTES * 60 * 1000,
        };
    }
    if (intent === 'checkin') {
        return { ok: true, kind: 'checkin', autoNotify: false };
    }
    if (intent === 'evacuate') {
        return { ok: true, kind: 'evacuate', autoNotify: false };
    }
    return { ok: false, kind: 'unknown' };
}
