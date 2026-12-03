import { useEffect } from 'react';
import useStore from '../store/useStore';
import { loadSafetyState } from '../services/safetyStorage';
import { recordSafetyPoint, tickSafetyOverdue } from '../services/safetyActions';
import { watchUserLocation } from '../services/geolocation';
import { getSafetyDbUrl, parseShareHash, readShare } from '../services/safetyShare';
import { flyToLonLat } from '../services/globeNavigate';

export default function SafetyController() {
    const setSafetyState = useStore((s) => s.setSafetyState);
    const setSafetyViewerShare = useStore((s) => s.setSafetyViewerShare);
    const viewer = useStore((s) => s.viewerRef);
    const sessionActive = useStore((s) => Boolean(s.safety.session?.active));
    const consentGranted = useStore((s) => s.safety.consentGranted);

    useEffect(() => {
        setSafetyState(loadSafetyState());
    }, [setSafetyState]);

    useEffect(() => {
        const shareId = parseShareHash(typeof window !== 'undefined' ? window.location.hash : '');
        if (!shareId) return undefined;
        const dbUrl = getSafetyDbUrl();
        let cancelled = false;
        readShare({ dbUrl, shareId }).then((result) => {
            if (cancelled || !result.ok) return;
            setSafetyViewerShare(result.payload);
            const last = result.payload?.lastKnown;
            const currentViewer = useStore.getState().viewerRef;
            if (currentViewer && last) {
                flyToLonLat(currentViewer, last.lng, last.lat, 2200, { pitch: -40, duration: 1.8 });
            }
        }).catch(() => {});
        const onHash = () => {
            const nextId = parseShareHash(window.location.hash);
            if (!nextId) setSafetyViewerShare(null);
        };
        window.addEventListener('hashchange', onHash);
        return () => {
            cancelled = true;
            window.removeEventListener('hashchange', onHash);
        };
    }, [setSafetyViewerShare, viewer]);

    useEffect(() => {
        if (!sessionActive || !consentGranted) return undefined;
        const stop = watchUserLocation({
            onPoint: (point) => recordSafetyPoint(point),
            onError: (error) => useStore.getState().setSafetyError(error?.message || 'Location watch failed.'),
        });
        const timer = setInterval(() => tickSafetyOverdue(), 15000);
        tickSafetyOverdue();
        return () => {
            stop();
            clearInterval(timer);
        };
    }, [sessionActive, consentGranted]);

    return null;
}
