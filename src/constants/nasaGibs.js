/**
 * NASA GIBS / Worldview-style WMTS endpoints (EPSG:3857 GoogleMapsCompatible).
 * Keyless, CORS-open, suitable as Cesium imagery overlays.
 *
 * Docs: https://nasa-gibs.github.io/gibs-api-docs/
 */
export const NASA_GIBS_CREDIT = 'NASA EOSDIS GIBS / Worldview';

export const NASA_GIBS_LAYERS = {
    fires: {
        id: 'fires',
        label: 'NASA FIRES',
        layer: 'VIIRS_SNPP_Thermal_Anomalies_375m_All',
        format: 'png',
        tileMatrixSet: 'GoogleMapsCompatible_Level8',
        maximumLevel: 8,
        credit: NASA_GIBS_CREDIT,
        description: 'VIIRS thermal anomaly detections (NASA GIBS).',
    },
    weather: {
        id: 'weather',
        label: 'NASA WX',
        layer: 'IMERG_Precipitation_Rate',
        format: 'png',
        tileMatrixSet: 'GoogleMapsCompatible_Level6',
        maximumLevel: 6,
        credit: NASA_GIBS_CREDIT,
        description: 'IMERG precipitation rate (NASA GIBS).',
    },
};

export function buildGibsTileUrl({ layer, tileMatrixSet, format }) {
    const ext = format === 'jpeg' || format === 'jpg' ? 'jpg' : 'png';
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/default/${tileMatrixSet}/{z}/{y}/{x}.${ext}`;
}
