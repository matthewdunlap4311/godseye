/**
 * Public-camera policy for GodsEye.
 *
 * ONLY cameras intentionally published by their operator for public viewing
 * are allowed (agency traffic cams, municipal 511 feeds, curated worldcams,
 * YouTube live webcams discovered via the official Data API).
 *
 * ABSOLUTELY FORBIDDEN: unsecured / private cameras, Insecam-style open
 * streams, baby monitors, home/business IP cams, or any feed that is not
 * published by its operator for public viewing.
 */
import { readEnvValue } from '../utils/runtimeEnv.js';

export const AGENCY_CAMERA_PROVIDERS = new Set(['transtar', 'txdot', 'houston-transtar']);

export const TXDOT_ATTRIBUTION =
    'Houston TranStar / TxDOT. Terms prohibit hotlinking or framing camera images without written TxDOT consent. GodsEye flies to the published camera location and links the official viewer.';

export const TRANSTAR_OFFICIAL_VIEWER = 'https://traffic.houstontranstar.org/';
export const TXDOT_HOU_OFFICIAL_VIEWER =
    'https://its.txdot.gov/ITS_WEB/FrontEnd/default.html?r=HOU&p=Houston&t=cctv';

export const PUBLIC_CAMERA_PROVIDERS = new Set([
    'houston transtar',
    'txdot',
    'txdot its',
    'caltrans',
    'tfl jamcams',
    'ontario 511',
    'alberta 511',
    'austin transportation & public works',
    'worldcams',
    'youtube live',
    'public webcam',
    'earthcam',
    'usgs',
    'nasa',
    'monterey bay aquarium',
    'explore.org',
]);

export function isAgencyImageEmbedEnabled() {
    const value = readEnvValue(['VITE_TXDOT_EMBED_IMAGES', 'TXDOT_EMBED_IMAGES']);
    if (/^(1|true|yes|on)$/i.test(value)) return true;
    if (typeof process !== 'undefined' && process.env) {
        const envValue = process.env.TXDOT_EMBED_IMAGES || process.env.VITE_TXDOT_EMBED_IMAGES || '';
        return /^(1|true|yes|on)$/i.test(String(envValue).trim());
    }
    return false;
}

export function isAgencyCameraProvider(provider = '') {
    const key = String(provider || '').trim().toLowerCase();
    if (!key) return false;
    if (AGENCY_CAMERA_PROVIDERS.has(key)) return true;
    return key.includes('transtar') || key.includes('txdot');
}

export function shouldEmbedCameraImage(feed) {
    if (!feed) return false;
    if (!isAgencyCameraProvider(feed.provider || feed.agency)) return true;
    return isAgencyImageEmbedEnabled();
}

export function isForbiddenCameraSource(feed) {
    const haystack = [
        feed?.provider,
        feed?.source,
        feed?.url,
        feed?.videoUrl,
        feed?.detailsUrl,
        feed?.name,
    ]
        .map((part) => String(part || '').toLowerCase())
        .join(' ');
    return /insecam|shodan|webcamxp|unsecured cam|private cam|baby\s*cam|ip cam dump/.test(haystack);
}
