import React from 'react';
import useStore from '../store/useStore';
import { buildMapsLink } from '../services/safetyContacts';

export default function SafetyShareView() {
    const share = useStore((s) => s.safetyViewerShare);
    if (!share) return null;
    const last = share.lastKnown;
    return (
        <div className="safety-share-view">
            <div className="safety-share-view__card glass-panel">
                <div className="safety-panel__kicker">CONSENT-BASED LAST KNOWN</div>
                <div className="safety-panel__title">{share.displayName || 'GodsEye user'}</div>
                <p>
                    This page only shows a trail the person chose to share. It does not track you
                    and it does not access cameras.
                </p>
                <div>Status: {String(share.status || 'unknown').toUpperCase()}</div>
                {last && (
                    <>
                        <div>Last known: {Number(last.lat).toFixed(5)}, {Number(last.lng).toFixed(5)}</div>
                        <a href={buildMapsLink(last.lat, last.lng)} target="_blank" rel="noopener noreferrer">
                            Open in maps
                        </a>
                    </>
                )}
                <div>Updated: {share.updatedAt ? new Date(share.updatedAt).toISOString() : 'n/a'}</div>
            </div>
        </div>
    );
}
