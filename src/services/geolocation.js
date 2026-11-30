export function watchUserLocation({
    geolocation,
    onPoint,
    onError,
    options = { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 },
} = {}) {
    const geo = geolocation
        || (typeof navigator !== 'undefined' ? navigator.geolocation : null);
    if (!geo || typeof geo.watchPosition !== 'function') {
        onError?.(new Error('Geolocation is not available in this browser.'));
        return () => {};
    }
    const watchId = geo.watchPosition(
        (position) => {
            onPoint?.({
                lat: position.coords.latitude,
                lng: position.coords.longitude,
                accuracy: position.coords.accuracy,
                ts: position.timestamp || Date.now(),
            });
        },
        (error) => onError?.(error),
        options
    );
    return () => {
        if (typeof geo.clearWatch === 'function') geo.clearWatch(watchId);
    };
}

export function requestUserLocation({
    geolocation,
    options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
} = {}) {
    const geo = geolocation
        || (typeof navigator !== 'undefined' ? navigator.geolocation : null);
    return new Promise((resolve, reject) => {
        if (!geo || typeof geo.getCurrentPosition !== 'function') {
            reject(new Error('Geolocation is not available in this browser.'));
            return;
        }
        geo.getCurrentPosition(
            (position) => resolve({
                lat: position.coords.latitude,
                lng: position.coords.longitude,
                accuracy: position.coords.accuracy,
                ts: position.timestamp || Date.now(),
            }),
            (error) => reject(error),
            options
        );
    });
}
