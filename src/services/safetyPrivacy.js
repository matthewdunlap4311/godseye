export const EMERGENCY_SHARE_TRIGGERS = new Set(['evacuate', 'overdue', 'missed-checkin']);

export function canTransmitLocation(trigger) {
    return EMERGENCY_SHARE_TRIGGERS.has(String(trigger || ''));
}

function hasChosenEmergencyShare({ trigger, shareId, contacts = [] }) {
    if (shareId) return true;
    const list = Array.isArray(contacts) ? contacts : [];
    if (trigger === 'evacuate') {
        return list.some((contact) => contact?.notifyOnEmergency);
    }
    if (trigger === 'overdue' || trigger === 'missed-checkin') {
        return list.some((contact) => contact?.notifyOnMissedCheckIn || contact?.notifyOnEmergency);
    }
    return false;
}

export function shouldPublishTrail({
    trigger,
    consentGranted = false,
    shareId = null,
    contacts = [],
} = {}) {
    if (!canTransmitLocation(trigger)) return false;
    if (trigger !== 'evacuate' && !consentGranted) return false;
    return hasChosenEmergencyShare({ trigger, shareId, contacts });
}

export function emergencyTriggerFromSession(session, explicitTrigger) {
    if (canTransmitLocation(explicitTrigger)) return explicitTrigger;
    if (session?.status === 'emergency') return 'evacuate';
    if (session?.status === 'overdue') return 'overdue';
    return null;
}
