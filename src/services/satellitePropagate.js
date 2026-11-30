import * as satellite from 'satellite.js';
import { getSatelliteLiveView } from '../constants/satelliteLiveViews';

export function ommToSatrec(omm) {
    if (!omm) return null;
    try {
        const satrec = satellite.json2satrec(omm);
        if (!satrec || satrec.error) return null;
        return satrec;
    } catch {
        return null;
    }
}

export function tleToSatrec(line1, line2) {
    try {
        const satrec = satellite.twoline2satrec(line1, line2);
        if (!satrec || satrec.error) return null;
        return satrec;
    } catch {
        return null;
    }
}

export function propagateSatrec(satrec, when = new Date()) {
    if (!satrec) return null;
    const positionAndVelocity = satellite.propagate(satrec, when);
    const posEci = positionAndVelocity?.position;
    if (!posEci || typeof posEci === 'boolean') return null;

    const gmst = satellite.gstime(when);
    const posGd = satellite.eciToGeodetic(posEci, gmst);
    const longitude = satellite.degreesLong(posGd.longitude);
    const latitude = satellite.degreesLat(posGd.latitude);
    const heightKm = posGd.height;
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || !Number.isFinite(heightKm)) {
        return null;
    }

    const velocityData = positionAndVelocity.velocity;
    const velocityKmh = velocityData
        ? Math.round(Math.sqrt(velocityData.x ** 2 + velocityData.y ** 2 + velocityData.z ** 2) * 3600)
        : null;
    const orbitalPeriodMinutes = satrec.no ? (2 * Math.PI) / satrec.no : null;

    return {
        longitude,
        latitude,
        heightKm,
        heightM: heightKm * 1000,
        velocityKmh,
        orbitalPeriodMinutes,
        inclinationDeg: ((satrec.inclo || 0) * 180) / Math.PI,
    };
}

export function hydrateOmmRecords(rawRecords = []) {
    const records = [];
    for (const raw of rawRecords) {
        const omm = raw?.OBJECT_NAME ? raw : null;
        if (!omm) continue;
        const satrec = ommToSatrec(omm);
        if (!satrec) continue;
        const id = String(omm.NORAD_CAT_ID || satrec.satnum || '');
        const name = omm.OBJECT_NAME || `SAT-${id}`;
        records.push({
            id,
            name,
            omm,
            satrec,
            liveView: getSatelliteLiveView(name),
            sourceFormat: 'omm',
        });
    }
    return records;
}

export function buildSatelliteInspector(record, position, extra = {}) {
    const liveView = record.liveView || getSatelliteLiveView(record.name);
    return {
        type: 'satellites',
        name: record.name,
        designator: record.id,
        altitude: position ? `${Math.round(position.heightKm)} km` : 'N/A',
        velocity: position?.velocityKmh != null ? `${position.velocityKmh} km/h` : 'N/A',
        period: position?.orbitalPeriodMinutes ? `${position.orbitalPeriodMinutes.toFixed(1)} min` : 'N/A',
        inclination: position ? `${position.inclinationDeg.toFixed(2)}°` : 'N/A',
        latitude: position ? position.latitude.toFixed(4) : 'N/A',
        longitude: position ? position.longitude.toFixed(4) : 'N/A',
        mediaEnabled: Boolean(liveView?.mediaEnabled),
        url: liveView?.url || null,
        videoUrl: liveView?.videoUrl || null,
        fallbackUrl: liveView?.fallbackUrl || liveView?.url || null,
        detailsUrl: liveView?.detailsUrl || null,
        mediaType: liveView?.mediaType || null,
        refreshSeconds: liveView?.refreshSeconds || 600,
        liveView: liveView?.liveView || 'ORBIT TRACKING',
        liveSource: liveView?.liveSource || 'CelesTrak OMM',
        status: 'ORBIT TRACKING',
        elements: 'OMM / GP',
        _entityId: `satellite-${record.id}`,
        _longitude: position?.longitude,
        _latitude: position?.latitude,
        _heightM: position?.heightM,
        ...extra,
    };
}
