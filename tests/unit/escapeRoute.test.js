import { describe, expect, it } from 'vitest';
import {
    awayHeading,
    blendHeadings,
    destinationPoint,
    planEscape,
    upwindHeading,
} from '../../src/services/escapeRoute';

describe('escapeRoute', () => {
    it('points away from the hazard', () => {
        const heading = awayHeading(
            { lat: 29.76, lng: -95.37 },
            { lat: 29.76, lng: -95.40 }
        );
        expect(heading).toBeGreaterThan(70);
        expect(heading).toBeLessThan(110);
    });

    it('treats meteorological wind-from as the upwind heading', () => {
        expect(upwindHeading(180)).toBe(180);
        expect(upwindHeading(0)).toBe(0);
    });

    it('projects a destination along the escape heading', () => {
        const dest = destinationPoint({ lat: 0, lng: 0 }, 90, 1000);
        expect(dest.lng).toBeGreaterThan(0);
        expect(dest.lat).toBeCloseTo(0, 3);
    });

    it('plans a heuristic route away from a fire and biased upwind', () => {
        const plan = planEscape({
            user: { lat: 29.76, lng: -95.37 },
            hazard: { lat: 29.76, lng: -95.40, kind: 'fire' },
            windFromDeg: 90,
            distanceM: 8000,
        });
        expect(plan.method).toBe('heuristic');
        expect(plan.destination.lng).toBeGreaterThan(-95.37);
        expect(plan.heading).toBeGreaterThan(70);
        expect(plan.heading).toBeLessThan(110);
    });

    it('blends headings without wrapping artifacts around north', () => {
        expect(blendHeadings(350, 10, 0.5)).toBeCloseTo(0, 0);
    });
});
