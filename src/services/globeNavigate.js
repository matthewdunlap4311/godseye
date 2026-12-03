import * as Cesium from 'cesium';
import useStore from '../store/useStore';

export function flyToLonLat(viewer, longitude, latitude, height = 220000, options = {}) {
    if (!viewer || viewer.isDestroyed()) return Promise.resolve();
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return Promise.resolve();
    useStore.getState().setAutoRotating(false);
    const destination = Cesium.Cartesian3.fromDegrees(
        longitude,
        latitude,
        Number.isFinite(height) ? height : 220000
    );
    return viewer.camera.flyTo({
        destination,
        orientation: {
            heading: Cesium.Math.toRadians(options.heading || 0),
            pitch: Cesium.Math.toRadians(options.pitch ?? -42),
            roll: 0,
        },
        duration: options.duration ?? 2.1,
    });
}

export function inspectAndMaybeTrack(inspector, { follow = false, trackType, trackView } = {}) {
    const store = useStore.getState();
    store.setInspector(inspector);
    if (!follow || !inspector?._entityId) {
        return;
    }
    const type = trackType || inspector.type;
    store.setTrackingView(trackView || (type === 'satellites' ? 'ORBIT' : 'CHASE'));
    store.setTrackedTarget({
        entityId: inspector._entityId,
        type: type === 'militaryActivity' ? 'aircraft' : type,
        label: inspector.name || inspector.callsign || inspector.id || 'TARGET',
    });
}

export function enableLayer(layerName) {
    const store = useStore.getState();
    if (!store.layers[layerName]) return;
    if (store.layers[layerName].enabled) return;
    store.toggleLayer(layerName);
}

export function buildCameraInspector(feed) {
    return {
        type: 'cctv',
        name: feed.name,
        id: feed.id,
        city: feed.city || 'Unknown',
        provider: feed.provider || 'Public',
        latitude: Number(feed.lat).toFixed(4),
        longitude: Number(feed.lng).toFixed(4),
        cameraType: feed.agency ? 'AGENCY TRAFFIC' : 'PUBLIC',
        url: feed.url || null,
        videoUrl: feed.videoUrl || null,
        fallbackUrl: feed.fallbackUrl || null,
        detailsUrl: feed.detailsUrl || null,
        officialViewerUrl: feed.officialViewerUrl || feed.detailsUrl || null,
        mediaType: feed.mediaType || 'image',
        mediaEnabled: Boolean(feed.mediaEnabled),
        embedBlocked: Boolean(feed.embedBlocked),
        attribution: feed.attribution || '',
        legalNote: feed.legalNote || '',
        refreshSeconds: feed.refreshSeconds || 5,
        verificationStatus: feed.verificationStatus || 'catalog_verified',
        status: feed.embedBlocked ? 'OFFICIAL LINK ONLY' : (feed.videoUrl ? 'LIVE STREAM' : 'PUBLIC CAM'),
        _entityId: feed.id,
        _longitude: Number(feed.lng),
        _latitude: Number(feed.lat),
        _heightM: 140,
    };
}
