import React from 'react';
import useStore from '../store/useStore';
import { LIVE_WEBCAM_LAYER } from '../services/publicLiveWebcams';

export default function LiveWebcamPlayer() {
    const player = useStore((s) => s.liveWebcamPlayer);
    const inspector = useStore((s) => s.inspector);
    const clearLiveWebcamPlayer = useStore((s) => s.clearLiveWebcamPlayer);

    const feed = player || (inspector?.type === LIVE_WEBCAM_LAYER || inspector?.feedKind === 'live-webcam'
        ? inspector
        : null);
    if (!feed) return null;

    const embedUrl = feed.embedUrl || feed.videoUrl;
    const pageUrl = feed.pageUrl || feed.officialViewerUrl || feed.detailsUrl;
    const owner = feed.owner || feed.provider || feed.source || 'Public webcam';

    return (
        <aside className="live-webcam-player glass-panel" role="dialog" aria-label="Public live webcam">
            <header className="live-webcam-player__header">
                <div>
                    <div className="live-webcam-player__kicker">PUBLIC LIVE WEBCAM</div>
                    <h2 className="live-webcam-player__title">{feed.name}</h2>
                </div>
                <button
                    type="button"
                    className="live-webcam-player__close"
                    onClick={clearLiveWebcamPlayer}
                    aria-label="Close live webcam"
                >
                    ✕
                </button>
            </header>
            {embedUrl ? (
                <div className="live-webcam-player__frame">
                    <iframe
                        title={feed.name}
                        src={embedUrl}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                    />
                </div>
            ) : (
                <p className="live-webcam-player__copy">This camera has no keyless embed URL.</p>
            )}
            <p className="live-webcam-player__copy">
                Source: {owner}
                {feed.source && feed.source !== owner ? ` / ${feed.source}` : ''}
                {feed.city ? ` · ${feed.city}` : ''}
                {feed.category ? ` · ${feed.category}` : ''}
            </p>
            {pageUrl ? (
                <a
                    className="live-webcam-player__link"
                    href={pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Open original page
                </a>
            ) : null}
            <p className="live-webcam-player__legal">
                Intentionally public owner-published feed. No private cameras. No facial or plate recognition.
            </p>
        </aside>
    );
}
