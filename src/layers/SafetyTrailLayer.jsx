import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import useStore from '../store/useStore';

function clearEntities(viewer, list) {
    if (!viewer || viewer.isDestroyed()) return;
    list.forEach((entity) => {
        try {
            viewer.entities.remove(entity);
        } catch {
            // already gone
        }
    });
}

export default function SafetyTrailLayer({ viewer }) {
    const session = useStore((s) => s.safety.session);
    const threat = useStore((s) => s.safetyThreat);
    const route = useStore((s) => s.safetyRoute);
    const viewerShare = useStore((s) => s.safetyViewerShare);
    const entitiesRef = useRef([]);

    useEffect(() => {
        if (!viewer || viewer.isDestroyed()) return undefined;

        clearEntities(viewer, entitiesRef.current);
        entitiesRef.current = [];

        const trail = viewerShare?.trail || session?.points || [];
        const last = trail[trail.length - 1] || viewerShare?.lastKnown;
        const added = [];

        if (trail.length >= 2) {
            added.push(viewer.entities.add({
                id: 'safety-trail',
                polyline: {
                    positions: Cesium.Cartesian3.fromDegreesArray(trail.flatMap((point) => [point.lng, point.lat])),
                    width: 3,
                    material: Cesium.Color.fromCssColorString('#4ade80').withAlpha(0.85),
                    clampToGround: true,
                },
            }));
        }

        if (last && Number.isFinite(Number(last.lat))) {
            added.push(viewer.entities.add({
                id: 'safety-self',
                position: Cesium.Cartesian3.fromDegrees(last.lng, last.lat, 20),
                point: {
                    pixelSize: 12,
                    color: Cesium.Color.fromCssColorString('#4ade80'),
                    outlineColor: Cesium.Color.BLACK,
                    outlineWidth: 1,
                },
                label: {
                    text: viewerShare ? 'LAST KNOWN' : 'YOU (OPT-IN)',
                    font: '11px JetBrains Mono, monospace',
                    fillColor: Cesium.Color.WHITE,
                    pixelOffset: new Cesium.Cartesian2(0, -18),
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                },
            }));
        }

        if (threat && Number.isFinite(Number(threat.lat))) {
            const radius = Number(threat.radiusM) > 0
                ? Number(threat.radiusM)
                : 8000;
            added.push(viewer.entities.add({
                id: 'safety-danger-zone',
                position: Cesium.Cartesian3.fromDegrees(threat.lng, threat.lat),
                ellipse: {
                    semiMajorAxis: radius,
                    semiMinorAxis: radius,
                    material: Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.22),
                    outline: true,
                    outlineColor: Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.8),
                    height: 0,
                },
                label: {
                    text: String(threat.name || 'HAZARD'),
                    font: '11px JetBrains Mono, monospace',
                    fillColor: Cesium.Color.fromCssColorString('#fecaca'),
                    pixelOffset: new Cesium.Cartesian2(0, -22),
                },
            }));
        }

        const path = route?.path;
        if (Array.isArray(path) && path.length >= 2) {
            added.push(viewer.entities.add({
                id: 'safety-escape-route',
                polyline: {
                    positions: Cesium.Cartesian3.fromDegreesArray(path.flatMap((point) => [point.lng, point.lat])),
                    width: 4,
                    material: Cesium.Color.fromCssColorString('#38bdf8'),
                    clampToGround: true,
                },
            }));
        }

        entitiesRef.current = added;
        return () => {
            clearEntities(viewer, added);
        };
    }, [viewer, session, threat, route, viewerShare]);

    return null;
}
