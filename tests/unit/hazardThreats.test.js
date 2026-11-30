import { describe, expect, it } from 'vitest';
import {
    collectThreats,
    dangerRadiusM,
    findNearestThreat,
    normalizeFires,
    normalizeQuakes,
    normalizeWeatherAlerts,
} from '../../src/services/hazardThreats';

const USER = { lat: 29.7604, lng: -95.3698 };

describe('hazardThreats', () => {
    it('normalizes NOAA weather alerts with a location and severity', () => {
        const threats = normalizeWeatherAlerts([
            {
                id: 'nws-1',
                name: 'Tornado Warning',
                event: 'Tornado Warning',
                lat: 29.78,
                lng: -95.38,
                severity: 'Extreme',
                headline: 'Tornado Warning for Harris County',
            },
        ]);
        expect(threats).toHaveLength(1);
        expect(threats[0].kind).toBe('weather');
        expect(threats[0].severity).toBe('extreme');
        expect(threats[0].lat).toBeCloseTo(29.78);
    });

    it('normalizes NASA FIRMS hotspots and USGS quakes', () => {
        const fires = normalizeFires([
            { id: 'fire-1', lat: 30.1, lon: -95.5, confidence: '90%', name: 'Active Fire Hotspot' },
        ]);
        const quakes = normalizeQuakes([
            {
                id: 'eq-1',
                geometry: { coordinates: [-95.4, 29.8, 10] },
                properties: { mag: 5.4, place: 'Houston area', title: 'M 5.4 - Houston area', time: Date.now() },
            },
        ]);
        expect(fires[0].kind).toBe('fire');
        expect(quakes[0].kind).toBe('quake');
        expect(quakes[0].magnitude).toBe(5.4);
    });

    it('picks the nearest high-severity threat to the user', () => {
        const threats = collectThreats({
            weatherAlerts: [
                { id: 'far', name: 'Winter Storm', lat: 47.6, lng: -122.3, severity: 'Severe' },
                { id: 'near', name: 'Tornado Warning', lat: 29.77, lng: -95.37, severity: 'Extreme' },
            ],
            fires: [{ id: 'far-fire', lat: 34.05, lon: -118.25, confidence: '95%' }],
            quakes: [],
        });
        const nearest = findNearestThreat(USER, threats);
        expect(nearest.threat.id).toBe('near');
        expect(nearest.distanceM).toBeLessThan(5000);
    });

    it('uses a larger danger radius for extreme weather than for a small quake', () => {
        const tornado = dangerRadiusM({ kind: 'weather', severity: 'extreme' });
        const smallQuake = dangerRadiusM({ kind: 'quake', magnitude: 2.6 });
        expect(tornado).toBeGreaterThan(smallQuake);
        expect(tornado).toBeGreaterThan(5000);
    });
});
