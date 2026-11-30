function digitsOnly(value) {
    return String(value || '').replace(/[^\d+]/g, '');
}

export function normalizeContact(input = {}) {
    const name = String(input.name || '').trim();
    const channel = String(input.channel || 'sms').trim().toLowerCase() === 'email' ? 'email' : 'sms';
    const value = String(input.value || '').trim();
    if (!name || !value) {
        return { ok: false, error: 'Name and contact value are required.' };
    }
    if (channel === 'email' && !/.+@.+\..+/.test(value)) {
        return { ok: false, error: 'Enter a valid email.' };
    }
    if (channel === 'sms' && digitsOnly(value).replace(/\D/g, '').length < 7) {
        return { ok: false, error: 'Enter a valid phone number.' };
    }
    return {
        ok: true,
        contact: {
            id: input.id || `contact-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
            name,
            channel,
            value,
            notifyOnMissedCheckIn: Boolean(input.notifyOnMissedCheckIn),
            notifyOnEmergency: input.notifyOnEmergency !== false,
        },
    };
}

export function buildMapsLink(lat, lng) {
    return `https://maps.google.com/?q=${encodeURIComponent(`${lat},${lng}`)}`;
}

function formatCoords(point) {
    if (!point || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng))) {
        return 'location unknown';
    }
    return `${Number(point.lat).toFixed(5)}, ${Number(point.lng).toFixed(5)}`;
}

function whenText(ts) {
    if (!Number.isFinite(Number(ts))) return 'just now';
    return new Date(Number(ts)).toISOString();
}

export function buildCheckInMessage({ displayName = 'I', lastKnown } = {}) {
    const who = displayName || 'I';
    const maps = lastKnown ? buildMapsLink(lastKnown.lat, lastKnown.lng) : '';
    return `${who} is safe and checked in via GodsEye at ${formatCoords(lastKnown)} (${whenText(lastKnown?.ts)}). ${maps}`.trim();
}

export function buildMissedCheckInMessage({ displayName = 'A GodsEye user', lastKnown, shareUrl = '' } = {}) {
    const maps = lastKnown ? buildMapsLink(lastKnown.lat, lastKnown.lng) : '';
    const share = shareUrl ? ` Trail: ${shareUrl}` : '';
    return `${displayName} has not checked in on time. Last known whereabouts: ${formatCoords(lastKnown)} (${whenText(lastKnown?.ts)}). ${maps}${share}`.trim();
}

export function buildEmergencyMessage({ displayName = 'A GodsEye user', lastKnown, threat, shareUrl = '' } = {}) {
    const threatName = threat?.name || threat?.event || 'a nearby hazard';
    const maps = lastKnown ? buildMapsLink(lastKnown.lat, lastKnown.lng) : '';
    const share = shareUrl ? ` Trail: ${shareUrl}` : '';
    return `EMERGENCY from ${displayName} via GodsEye Get Me Out. Threat: ${threatName}. Last known: ${formatCoords(lastKnown)}. ${maps}${share}`.trim();
}

export function buildMailto(contact, subject, body) {
    const email = encodeURIComponent(String(contact?.value || '').trim());
    return `mailto:${decodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildSmsLink(contact, body) {
    const phone = digitsOnly(contact?.value);
    return `sms:${phone}?body=${encodeURIComponent(body)}`;
}

export function buildEmergencyTel(number = '911') {
    return `tel:${String(number).replace(/[^\d+]/g, '')}`;
}
