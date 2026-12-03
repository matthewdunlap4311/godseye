import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import useStore from '../store/useStore';
import { NASA_GIBS_LAYERS, buildGibsTileUrl } from '../constants/nasaGibs';

function addGibsLayer(viewer, spec) {
    const provider = new Cesium.UrlTemplateImageryProvider({
        url: buildGibsTileUrl(spec),
        tilingScheme: new Cesium.WebMercatorTilingScheme(),
        maximumLevel: spec.maximumLevel,
        credit: spec.credit,
    });
    const layer = viewer.imageryLayers.addImageryProvider(provider);
    layer.alpha = 0.78;
    return layer;
}

function removeLayer(viewer, layer) {
    if (!layer || !viewer || viewer.isDestroyed()) return;
    try {
        viewer.imageryLayers.remove(layer, true);
    } catch {
        // Layer already gone.
    }
}

export default function NasaGibsLayer({ viewer }) {
    const firesEnabled = useStore((s) => s.layers.nasaFires?.enabled);
    const weatherEnabled = useStore((s) => s.layers.nasaWeather?.enabled);
    const setStatus = useStore((s) => s.setLayerStatus);
    const updateData = useStore((s) => s.updateLayerData);
    const markLayerFetchStart = useStore((s) => s.markLayerFetchStart);
    const layersRef = useRef({ fires: null, weather: null });

    useEffect(() => {
        if (!viewer || viewer.isDestroyed()) return undefined;

        removeLayer(viewer, layersRef.current.fires);
        removeLayer(viewer, layersRef.current.weather);
        const nextLayers = { fires: null, weather: null };

        const attach = (key, enabled, spec, layerName) => {
            if (!enabled) {
                updateData(layerName, [], { status: 'idle', sourceName: 'NASA GIBS disabled', health: 'idle' });
                setStatus(layerName, 'idle', { sourceName: 'NASA GIBS disabled', health: 'idle' });
                return;
            }
            markLayerFetchStart(layerName, { sourceName: spec.credit });
            try {
                nextLayers[key] = addGibsLayer(viewer, spec);
                setStatus(layerName, 'active', { sourceName: spec.credit, health: 'live' });
                updateData(layerName, [{ id: spec.layer }], { sourceName: spec.credit, health: 'live' });
            } catch {
                setStatus(layerName, 'error', { sourceName: spec.credit, errorCode: 'gibs_unavailable' });
            }
        };

        attach('fires', Boolean(firesEnabled), NASA_GIBS_LAYERS.fires, 'nasaFires');
        attach('weather', Boolean(weatherEnabled), NASA_GIBS_LAYERS.weather, 'nasaWeather');
        layersRef.current = nextLayers;
        if (!viewer.isDestroyed()) viewer.scene.requestRender();

        return () => {
            removeLayer(viewer, nextLayers.fires);
            removeLayer(viewer, nextLayers.weather);
        };
    }, [viewer, firesEnabled, weatherEnabled, markLayerFetchStart, setStatus, updateData]);

    return null;
}
