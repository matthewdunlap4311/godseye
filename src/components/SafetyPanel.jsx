import React, { useEffect, useMemo, useState } from 'react';
import useStore from '../store/useStore';
import { DEFAULT_WALK_MINUTES, EMERGENCY_DIAL, PRIVACY_RULES } from '../constants/safety';
import {
    addSafetyContact,
    beginSafeWalk,
    disableSafetyTracking,
    enableSafetyConsent,
    endSafeWalk,
    ensureShareLink,
    markMyselfSafe,
    removeSafetyContact,
    runGetMeOut,
} from '../services/safetyActions';
import {
    buildCheckInMessage,
    buildEmergencyMessage,
    buildEmergencyTel,
    buildMailto,
    buildMissedCheckInMessage,
    buildSmsLink,
} from '../services/safetyContacts';
import { lastKnownFromSession } from '../services/safetySession';
import { isRemoteShareAvailable, getSafetyDbUrl } from '../services/safetyShare';

function statusLabel(session, panelOpen) {
    if (session?.status === 'emergency') return 'GET ME OUT';
    if (session?.status === 'overdue') return 'OVERDUE';
    if (session?.status === 'safe') return 'SAFE';
    if (session?.active) return 'WALK ON';
    if (panelOpen) return 'READY';
    return 'OFF';
}

function formatEta(ts) {
    if (!Number.isFinite(Number(ts))) return '—';
    return new Date(Number(ts)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function SafetyPanel() {
    const safety = useStore((s) => s.safety);
    const panelOpen = useStore((s) => s.safetyPanelOpen);
    const busy = useStore((s) => s.safetyBusy);
    const error = useStore((s) => s.safetyError);
    const threat = useStore((s) => s.safetyThreat);
    const route = useStore((s) => s.safetyRoute);
    const shareUrl = useStore((s) => s.safetyShareUrl);
    const viewerShare = useStore((s) => s.safetyViewerShare);
    const toggleSafetyPanel = useStore((s) => s.toggleSafetyPanel);
    const setSafetyPanelOpen = useStore((s) => s.setSafetyPanelOpen);

    const [consentChecked, setConsentChecked] = useState(Boolean(safety.consentGranted));
    const [purpose, setPurpose] = useState(safety.session?.purpose || 'night run');
    const [minutes, setMinutes] = useState(DEFAULT_WALK_MINUTES);
    const [displayName, setDisplayName] = useState(safety.displayName || '');
    const [contactName, setContactName] = useState('');
    const [contactValue, setContactValue] = useState('');
    const [contactChannel, setContactChannel] = useState('sms');
    const [contactError, setContactError] = useState('');

    useEffect(() => {
        setConsentChecked(Boolean(safety.consentGranted));
        if (safety.displayName) setDisplayName(safety.displayName);
        if (safety.session?.purpose && safety.session.purpose !== 'check-in') {
            setPurpose(safety.session.purpose);
        }
    }, [safety.consentGranted, safety.displayName, safety.session?.purpose]);

    const lastKnown = lastKnownFromSession(safety.session) || viewerShare?.lastKnown;
    const remoteShare = isRemoteShareAvailable({ dbUrl: getSafetyDbUrl() });
    const status = statusLabel(safety.session, panelOpen);
    const checkInBody = useMemo(
        () => buildCheckInMessage({ displayName: displayName || safety.displayName || 'I', lastKnown }),
        [displayName, safety.displayName, lastKnown]
    );
    const missedBody = useMemo(
        () => buildMissedCheckInMessage({
            displayName: displayName || safety.displayName || 'A GodsEye user',
            lastKnown,
            shareUrl,
        }),
        [displayName, safety.displayName, lastKnown, shareUrl]
    );
    const emergencyBody = useMemo(
        () => buildEmergencyMessage({
            displayName: displayName || safety.displayName || 'A GodsEye user',
            lastKnown,
            threat,
            shareUrl,
        }),
        [displayName, safety.displayName, lastKnown, threat, shareUrl]
    );

    const startWalk = async () => {
        if (!consentChecked) {
            useStore.getState().setSafetyError('Check the opt-in box to start Safe Walk.');
            return;
        }
        await enableSafetyConsent({ displayName });
        await beginSafeWalk({ purpose, minutes });
        setSafetyPanelOpen(true);
    };

    const addContact = (event) => {
        event.preventDefault();
        const result = addSafetyContact({
            name: contactName,
            channel: contactChannel,
            value: contactValue,
            notifyOnMissedCheckIn: true,
            notifyOnEmergency: true,
        });
        if (!result.ok) {
            setContactError(result.error);
            return;
        }
        setContactError('');
        setContactName('');
        setContactValue('');
    };

    return (
        <div className={`safety-dock ${panelOpen ? 'is-open' : ''} is-${String(status).toLowerCase().replace(/\s+/g, '-')}`}>
            {viewerShare && (
                <div className="safety-share-banner">
                    Trusted contact view · last known {viewerShare.lastKnown
                        ? `${Number(viewerShare.lastKnown.lat).toFixed(4)}, ${Number(viewerShare.lastKnown.lng).toFixed(4)}`
                        : 'unavailable'} · {viewerShare.status || 'idle'}
                </div>
            )}
            <div className="safety-dock__bar">
                <button
                    type="button"
                    className={`safety-pill is-${String(status).toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={toggleSafetyPanel}
                    aria-expanded={panelOpen}
                    aria-label="Open personal safety panel"
                >
                    <span className="safety-pill__dot" />
                    {status === 'OFF' ? 'SAFE WALK OFF' : status}
                </button>
                <button
                    type="button"
                    className="safety-btn safety-btn--walk"
                    onClick={() => {
                        setSafetyPanelOpen(true);
                        if (safety.consentGranted && !safety.session?.active) startWalk();
                    }}
                    disabled={busy || Boolean(safety.session?.active)}
                >
                    {safety.session?.active ? 'WALKING' : 'START WALK'}
                </button>
                <button
                    type="button"
                    className="safety-btn safety-btn--safe"
                    onClick={() => {
                        setSafetyPanelOpen(true);
                        markMyselfSafe({ note: "I'm safe" });
                    }}
                    disabled={busy}
                >
                    I&apos;M SAFE
                </button>
                <button
                    type="button"
                    className="safety-btn safety-btn--out"
                    onClick={() => {
                        setSafetyPanelOpen(true);
                        runGetMeOut();
                    }}
                    disabled={busy}
                >
                    GET ME OUT
                </button>
            </div>

            {panelOpen && (
                <div className="safety-panel glass-panel">
                    <div className="safety-panel__header">
                        <div>
                            <div className="safety-panel__kicker">LOCAL ONLY UNTIL AN EMERGENCY</div>
                            <div className="safety-panel__title">Personal safety</div>
                        </div>
                        <button type="button" className="safety-panel__close" onClick={() => setSafetyPanelOpen(false)}>✕</button>
                    </div>

                    <p className="safety-panel__copy">
                        You turn this on. You turn it off. During a normal walk your GPS stays only on this
                        device — nothing is sent to a server or a contact. Last-known location is shared only
                        if you hit Get Me Out, miss a check-in, or the Safe Walk timer expires, and only with
                        people or a share link you already chose.
                    </p>

                    <label className="safety-consent">
                        <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(event) => setConsentChecked(event.target.checked)}
                        />
                        I understand this records my GPS on this device only while Safe Walk is on. It is not
                        sent anywhere unless I trigger an emergency.
                    </label>

                    <div className="safety-grid">
                        <label>
                            Your name
                            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Matt" />
                        </label>
                        <label>
                            Purpose
                            <input value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="night run" />
                        </label>
                        <label>
                            Check in by (min)
                            <input
                                type="number"
                                min="10"
                                max="720"
                                value={minutes}
                                onChange={(event) => setMinutes(Number(event.target.value) || DEFAULT_WALK_MINUTES)}
                            />
                        </label>
                    </div>

                    <div className="safety-actions">
                        {!safety.session?.active ? (
                            <button type="button" className="safety-btn safety-btn--walk" onClick={startWalk} disabled={busy}>
                                Turn Safe Walk on
                            </button>
                        ) : (
                            <button type="button" className="safety-btn" onClick={() => endSafeWalk({ reason: 'home' })} disabled={busy}>
                                I&apos;m home · stop tracking
                            </button>
                        )}
                        <button type="button" className="safety-btn" onClick={() => disableSafetyTracking()} disabled={busy}>
                            Revoke &amp; wipe trail
                        </button>
                    </div>

                    {safety.session && (
                        <div className="safety-status-block">
                            <div>Status: {safety.session.status.toUpperCase()}</div>
                            <div>Expected home: {formatEta(safety.session.expectedHomeAt)}</div>
                            <div>
                                Last known:{' '}
                                {lastKnown ? `${lastKnown.lat.toFixed(5)}, ${lastKnown.lng.toFixed(5)}` : 'waiting for GPS'}
                            </div>
                            <div>Points recorded: {safety.session.points?.length || 0}</div>
                        </div>
                    )}

                    <div className="safety-section-label">Emergency contacts (shared only on Get Me Out / missed check-in)</div>
                    <form className="safety-contact-form" onSubmit={addContact}>
                        <input value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Name" />
                        <select value={contactChannel} onChange={(event) => setContactChannel(event.target.value)}>
                            <option value="sms">SMS</option>
                            <option value="email">Email</option>
                        </select>
                        <input value={contactValue} onChange={(event) => setContactValue(event.target.value)} placeholder="Phone or email" />
                        <button type="submit" className="safety-btn">Add</button>
                    </form>
                    {contactError && <div className="safety-error">{contactError}</div>}
                    <div className="safety-contact-list">
                        {(safety.contacts || []).map((contact) => (
                            <div key={contact.id} className="safety-contact-row">
                                <span>{contact.name} · {contact.channel} · {contact.value}</span>
                                <button type="button" onClick={() => removeSafetyContact(contact.id)}>remove</button>
                            </div>
                        ))}
                    </div>

                    <div className="safety-actions">
                        <button type="button" className="safety-btn" onClick={() => ensureShareLink()} disabled={busy || !consentChecked}>
                            Reserve emergency share link
                        </button>
                    </div>
                    {shareUrl && (
                        <div className="safety-share-url">
                            {remoteShare
                                ? 'This URL stays empty until Get Me Out, a missed check-in, or an expired timer. Give it only to people you trust.'
                                : 'Firebase is not configured, so even in an emergency the trail cannot leave this device except via SMS/email you tap yourself.'}
                            <code>{shareUrl}</code>
                        </div>
                    )}

                    {(safety.contacts || []).length > 0 && (
                        <div className="safety-notify">
                            <div className="safety-section-label">Send a check-in</div>
                            {safety.contacts.map((contact) => (
                                <a
                                    key={`safe-${contact.id}`}
                                    className="safety-btn safety-btn--link"
                                    href={contact.channel === 'email'
                                        ? buildMailto(contact, 'I am safe', checkInBody)
                                        : buildSmsLink(contact, checkInBody)}
                                >
                                    Tell {contact.name} I&apos;m safe
                                </a>
                            ))}
                            {safety.session?.status === 'overdue' && safety.contacts.map((contact) => (
                                <a
                                    key={`miss-${contact.id}`}
                                    className="safety-btn safety-btn--link"
                                    href={contact.channel === 'email'
                                        ? buildMailto(contact, 'Missed check-in', missedBody)
                                        : buildSmsLink(contact, missedBody)}
                                >
                                    Send missed-check-in to {contact.name}
                                </a>
                            ))}
                        </div>
                    )}

                    {route && (
                        <div className="safety-evac">
                            <div className="safety-section-label">Get Me Out</div>
                            <p>
                                {threat
                                    ? `Nearest threat: ${threat.name} (${threat.kind}). Head ${Math.round(route.heading)}° via ${route.method}.`
                                    : 'No nearby NOAA / FIRMS / USGS threat found. Stay put if you are already safe.'}
                            </p>
                            <p className="safety-panel__copy">Notifications and 911 are never sent unless you tap them.</p>
                            <div className="safety-actions">
                                <a className="safety-btn safety-btn--out safety-btn--link" href={buildEmergencyTel(EMERGENCY_DIAL)}>
                                    Call {EMERGENCY_DIAL}
                                </a>
                                {(safety.contacts || []).map((contact) => (
                                    <a
                                        key={`emg-${contact.id}`}
                                        className="safety-btn safety-btn--link"
                                        href={contact.channel === 'email'
                                            ? buildMailto(contact, 'Emergency — Get Me Out', emergencyBody)
                                            : buildSmsLink(contact, emergencyBody)}
                                    >
                                        Alert {contact.name}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {error && <div className="safety-error">{error}</div>}
                    {busy && <div className="safety-panel__copy">Working…</div>}

                    <ul className="safety-rules">
                        {PRIVACY_RULES.map((rule) => (
                            <li key={rule}>{rule}</li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
