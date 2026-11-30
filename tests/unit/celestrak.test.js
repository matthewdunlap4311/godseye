import { describe, expect, it } from 'vitest';
import { normalizeOmmRecord, parseOmmCsv, rankOmmMatches } from '../../src/services/celestrak';
import { resolveSatelliteAlias, isNoradCatalogNumber } from '../../src/constants/satelliteAliases';

const SAMPLE_CSV = `OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,NORAD_CAT_ID,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT
ISS (ZARYA),1998-067A,2026-03-08T07:38:35.000000,15.49883492,0.0005705,51.6406,9.2062,72.1866,33.9189,25544,0.00031416,0.00017169,0
HST,1990-037B,2026-03-08T06:31:56.000000,15.09000000,0.0002448,28.4694,207.2185,91.1354,30.8351,20580,0.00016259,0.00003290,0
ISS DEB,1998-067AZ,2026-03-08T01:00:00.000000,15.49000000,0.001,51.64,10,70,30,12345,0,0,0
`;

describe('CelesTrak OMM helpers', () => {
    it('maps ISS alias to NORAD 25544', () => {
        expect(resolveSatelliteAlias('ISS')).toBe('25544');
        expect(resolveSatelliteAlias('hubble')).toBe('20580');
        expect(isNoradCatalogNumber('25544')).toBe(true);
        expect(isNoradCatalogNumber('ISS')).toBe(false);
    });

    it('parses OMM CSV and keeps full catalog numbers', () => {
        const rows = parseOmmCsv(SAMPLE_CSV);
        expect(rows).toHaveLength(3);
        expect(rows[0].NORAD_CAT_ID).toBe('25544');
        expect(rows[0].OBJECT_NAME).toContain('ISS');
        expect(rows[0].MEAN_MOTION).toBeCloseTo(15.49883492);
    });

    it('ranks exact name matches first', () => {
        const rows = parseOmmCsv(SAMPLE_CSV);
        const ranked = rankOmmMatches(rows, 'ISS');
        expect(ranked[0].OBJECT_NAME).toBe('ISS (ZARYA)');
        expect(ranked[0].NORAD_CAT_ID).toBe('25544');
    });

    it('normalizes mixed-case OMM objects', () => {
        const record = normalizeOmmRecord({
            OBJECT_NAME: 'NOAA 19',
            EPOCH: '2026-03-08T00:00:00',
            MEAN_MOTION: '14.12',
            ECCENTRICITY: '0.001',
            INCLINATION: '99.1',
            RA_OF_ASC_NODE: '10',
            ARG_OF_PERICENTER: '20',
            MEAN_ANOMALY: '30',
            NORAD_CAT_ID: 33591,
            BSTAR: 0,
            MEAN_MOTION_DOT: 0,
            MEAN_MOTION_DDOT: 0,
        });
        expect(record.NORAD_CAT_ID).toBe('33591');
        expect(record.INCLINATION).toBeCloseTo(99.1);
    });
});
