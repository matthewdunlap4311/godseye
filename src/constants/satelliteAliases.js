/**
 * Built-in NORAD catalog aliases for the "show me" command box.
 * Catalog numbers are strings so they survive the post-5-digit CelesTrak era.
 */
export const SATELLITE_ALIASES = {
    ISS: '25544',
    'ISS (ZARYA)': '25544',
    ZARYA: '25544',
    'SPACE STATION': '25544',
    TIANGONG: '48274',
    'CHINA SPACE STATION': '48274',
    CSS: '48274',
    HST: '20580',
    HUBBLE: '20580',
    'HUBBLE SPACE TELESCOPE': '20580',
    'NOAA 19': '33591',
    NOAA19: '33591',
    'NOAA 20': '43013',
    NOAA20: '43013',
    'NOAA 21': '54216',
    NOAA21: '54216',
    'GOES 16': '41866',
    GOES16: '41866',
    'GOES EAST': '41866',
    'GOES 18': '51850',
    GOES18: '51850',
    'GOES WEST': '51850',
    'GOES 19': '60133',
    GOES19: '60133',
    TERRA: '25994',
    AQUA: '27424',
    AURA: '28376',
    LANDSAT8: '39084',
    'LANDSAT 8': '39084',
    LANDSAT9: '49260',
    'LANDSAT 9': '49260',
    SENTINEL1A: '39634',
    'SENTINEL-1A': '39634',
    SENTINEL2A: '40697',
    'SENTINEL-2A': '40697',
};

export function normalizeSatelliteQuery(value = '') {
    return String(value || '')
        .trim()
        .toUpperCase()
        .replace(/['"]/g, '')
        .replace(/\s+/g, ' ');
}

export function resolveSatelliteAlias(query = '') {
    const normalized = normalizeSatelliteQuery(query);
    if (!normalized) return null;
    if (SATELLITE_ALIASES[normalized]) {
        return SATELLITE_ALIASES[normalized];
    }
    const compact = normalized.replace(/[\s-]+/g, '');
    if (SATELLITE_ALIASES[compact]) {
        return SATELLITE_ALIASES[compact];
    }
    return null;
}

export function isNoradCatalogNumber(value = '') {
    return /^\d{3,9}$/.test(String(value || '').trim());
}
