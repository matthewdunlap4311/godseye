import React, { useCallback, useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import useStore from '../store/useStore';
import { getPublicLiveWebcams, LIVE_WEBCAM_LAYER } from '../services/publicLiveWebcams';

function createLiveWebcamIcon() {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.82)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(8, 10, 32, 24, 3);
    } else {
        ctx.rect(8, 10, 32, 24);
    }
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(24, 22, 7, 0, Math.PI * 2);
    ctx.strokeStyle = '#7dd3fc';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(24, 22, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.beginPath();
    ctx.moveTo(18, 36);
    ctx.lineTo(24, 42);
    ctx.lineTo(30, 36);
    ctx.fill();
    return canvas.toDataURL('image/png');
}

export default function PublicLiveWebcamLayer({ viewer }) {
    const isEnabled = useStore((s) => s.layers.liveWebcams?.enabled);
    const updateData = useStore((s) => s.updateLayerData);
    const setStatus = useStore((s) => s.setLayerStatus);
    const markLayerFetchStart = useStore((s) => s.markLayerFetchStart);
    const entitiesRef = useRef([]);

    const clearEntities = useCallback(() => {
        if (!viewer || viewer.isDestroyed()) return;
        entitiesRef.current.forEach((entity) => viewer.entities.remove(entity));
        entitiesRef.current = [];
    }, [viewer]);

    useEffect(() => {
        if (!viewer || viewer.isDestroyed()) return undefined;
        if (!isEnabled) {
            clearEntities();
            setStatus(LIVE_WEBCAM_LAYER, 'idle', { sourceName: 'Curated public live webcams' });
            return undefined;
        }

        markLayerFetchStart(LIVE_WEBCAM_LAYER, { sourceName: 'Curated public live webcams' });
        const feeds = getPublicLiveWebcams();
        const imageUrl = createLiveWebcamIcon();
        clearEntities();
        feeds.forEach((cam) => {
            const entity = viewer.entities.add({
                id: cam.id,
                name: cam.name,
                position: Cesium.Cartesian3.fromDegrees(cam.lng, cam.lat, 160),
                billboard: {
                    image: imageUrl,
                    scale: 0.62,
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                },
                label: {
                    text: cam.name,
                    font: '11px "JetBrains Mono", monospace',
                    fillColor: Cesium.Color.fromCssColorString('#e0f2fe'),
                    outlineColor: Cesium.Color.BLACK,
                    outlineWidth: 3,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    verticalOrigin: Cesium.VerticalOrigin.TOP,
                    pixelOffset: new Cesium.Cartesian2(0, 4),
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2200000),
                },
                properties: {
                    _layerType: LIVE_WEBCAM_LAYER,
                    id: cam.id,
                    city: cam.city,
                    category: cam.category,
                    owner: cam.owner,
                    source: cam.source,
                    provider: cam.provider,
                    latitude: cam.lat.toFixed(4),
                    longitude: cam.lng.toFixed(4),
                    videoUrl: cam.embedUrl,
                    embedUrl: cam.embedUrl,
                    detailsUrl: cam.pageUrl,
                    officialViewerUrl: cam.pageUrl,
                    pageUrl: cam.pageUrl,
                    mediaType: 'embed',
                    mediaEnabled: true,
                    embedBlocked: false,
                    attribution: cam.attribution,
                    status: 'PUBLIC LIVE WEBCAM',
                    feedKind: 'live-webcam',
                    videoId: cam.videoId,
                    channelId: cam.channelId,
                    country: cam.country,
                },
            });
            entitiesRef.current.push(entity);
        });
        updateData(LIVE_WEBCAM_LAYER, feeds, {
            sourceName: 'Curated public YouTube live webcams (keyless)',
            health: 'live',
        });
        setStatus(LIVE_WEBCAM_LAYER, 'active', { sourceName: 'Curated public YouTube live webcams (keyless)' });

        return () => {
            clearEntities();
        };
    }, [viewer, isEnabled, clearEntities, updateData, setStatus, markLayerFetchStart]);

    return null;
}
