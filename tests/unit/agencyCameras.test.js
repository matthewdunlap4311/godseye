import { describe, expect, it } from 'vitest';
import { parseTranstarCatalog, parseTxdotCatalog, scoreCameraMatch } from '../../src/services/agencyCameras';
import { isForbiddenCameraSource, isAgencyCameraProvider } from '../../src/constants/cameraPolicy';

describe('agency camera catalogs', () => {
    it('parses TranStar snapshot JSON', () => {
        const feeds = parseTranstarCatalog({
            cameras: [
                {
                    location: 'IH-45 North @ SH 105',
                    id: '274',
                    lat: '30.315056',
                    lng: '-95.471222',
                    url: "showWin('/layers/gc.aspx?cam=274&loc=IH-45_North_at_SH_105')",
                },
            ],
        });
        expect(feeds).toHaveLength(1);
        expect(feeds[0].name).toContain('SH 105');
        expect(feeds[0].agency).toBe('transtar');
        expect(feeds[0].detailsUrl).toContain('cam=274');
        expect(feeds[0].embedBlocked).toBe(true);
        expect(feeds[0].url).toBeUndefined();
    });

    it('parses TxDOT ITS roadwayCctvStatuses', () => {
        const feeds = parseTxdotCatalog({
            roadwayCctvStatuses: {
                'I-45 North': [
                    {
                        icd_Id: 'IH-45 North @ SH 105',
                        name: 'IH-45 North @ SH 105',
                        latitude: 30.315,
                        longitude: -95.471,
                        dirDescription: 'North',
                        statusDescription: 'Device Online',
                    },
                ],
            },
        });
        expect(feeds).toHaveLength(1);
        expect(feeds[0].agency).toBe('txdot');
        expect(feeds[0].officialViewerUrl).toContain('its.txdot.gov');
        expect(feeds[0].embedBlocked).toBe(true);
    });

    it('scores 105 and 45 intersection cameras highest', () => {
        const target = { name: 'IH-45 North @ SH 105', lat: 30.315, lng: -95.471, provider: 'Houston TranStar' };
        const other = { name: 'I-10 East @ Downtown', lat: 29.76, lng: -95.36, provider: 'Houston TranStar' };
        const query = { query: 'traffic cam at 105 and 45', highways: ['105', '45'], place: null };
        expect(scoreCameraMatch(target, query)).toBeGreaterThan(scoreCameraMatch(other, query));
    });

    it('rejects Insecam-style sources', () => {
        expect(isForbiddenCameraSource({ provider: 'Insecam', url: 'http://insecam.org/1' })).toBe(true);
        expect(isForbiddenCameraSource({ provider: 'Houston TranStar' })).toBe(false);
        expect(isAgencyCameraProvider('txdot')).toBe(true);
    });
});
